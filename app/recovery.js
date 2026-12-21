'use strict';
// Keep complete PCM blocks independently playable even when the container
// never receives its final MediaRecorder event.
const recovery = (() => {
  const notice = document.querySelector('#backup');
  const panel = document.querySelector('#recovery');
  const list = document.querySelector('#recoveryList');
  let opened, reviewing, busy = false;
  function report(text, warning=false){
    notice.textContent = text;
    notice.classList.toggle('warn',warning);
  }
  function open(){
    if(!opened) opened = new Promise((resolve,reject)=>{
      const request = indexedDB.open('stutt-sagt-audio',1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore('sessions',{keyPath:'id'});
        request.result.createObjectStore('blocks');
      };
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => { db.close(); opened = null };
        resolve(db);
      };
    });
    return opened;
  }
  const range = id => IDBKeyRange.bound([id,0],[id,Infinity]);
  async function transaction(mode,run){
    const db = await open();
    return new Promise((resolve,reject)=>{
      const tx = db.transaction(['sessions','blocks'],mode,{durability:'strict'});
      tx.onabort = () => reject(tx.error);
      try{
        const result = run(tx.objectStore('sessions'),tx.objectStore('blocks'));
        tx.oncomplete = () => resolve(result?.result);
      }catch(error){ tx.abort(); reject(error) }
    });
  }
  function wav(blocks,meta){
    const header = new DataView(new ArrayBuffer(44));
    for(const [offset,tag] of [[0,'RIFF'],[8,'WAVEfmt '],[36,'data']]){
      for(let i=0;i<tag.length;i++) header.setUint8(offset+i,tag.charCodeAt(i));
    }
    for(const [i,n] of [[4,36+meta.size],[16,16],[24,meta.rate],[28,meta.rate*2],[40,meta.size]]) header.setUint32(i,n,true);
    for(const [i,n] of [[20,1],[22,1],[32,2],[34,16]]) header.setUint16(i,n,true);
    return new File([header,...blocks],meta.name+'.wav',{type:'audio/wav'});
  }
  async function refresh(){
    try{
      const items = await transaction('readonly',s=>s.getAll());
      list.replaceChildren();
      for(const item of items.sort((a,b)=>b.start-a.start)){
        const row = document.createElement('div');
        row.className = 'savedAudio';
        const label = document.createElement('span');
        label.textContent = item.name+' · '+(item.complete?'Liðug upptøka':'Partur av upptøku')+' · '+(item.size/1048576).toFixed(1)+' MB';
        const play = document.createElement('button'), remove = document.createElement('button');
        play.dataset.recover = item.id;
        play.textContent = 'Lat upp';
        play.onclick = async () => {
          if(busy || recording || audioFile) return;
          busy = true;
          document.querySelector('#capture').inert = true;
          try{
            const parts = await transaction('readonly',(_,b)=>b.getAll(range(item.id)));
            if(parts.length!==item.count || parts.reduce((n,b)=>n+b.size,0)!==item.size) throw Error('Incomplete copy');
            const file = item.complete ? new File(parts,item.name,{type:item.type}) : wav(parts,item);
            reviewing = item.id;
            review(file);
            report(item.complete?'Goymd upptøka.':'Hetta er tann parturin, sum varð goymdur. Endin kann mangla.',!item.complete);
            document.querySelector('#review').scrollIntoView();
          }catch{report('Fekk ikki lisið upptøkuna. Opna síðuna av nýggjum og royn aftur.',true)}
          finally{busy=false;document.querySelector('#capture').inert=false}
        };
        remove.dataset.delete = item.id;
        remove.textContent = 'Strika';
        remove.onclick = async () => {
          if(busy || recording || !confirm('Strika lokalu upptøkuna '+item.name+'? Hetta kann ikki angrast.')) return;
          try{
            await transaction('readwrite',(s,b)=>{s.delete(item.id);b.delete(range(item.id))});
            if(reviewing===item.id) resetReview();
            report('Upptøkan er strikað úr kaganum.');
            await refresh();
          }catch{report('Fekk ikki strikað upptøkuna. Royn aftur.',true)}
        };
        row.append(label,play,remove);
        list.append(row);
      }
      panel.hidden = !items.length || !!recording;
    }catch{report('Kagin kann ikki goyma ljóð. Tak ljóðið niður, áðrenn tú fert av síðuni.',true)}
  }
  // Load the worklet from the already loaded page, including when offline.
  const processor = `
    class Checkpoint extends AudioWorkletProcessor {
      constructor(){
        super();
        this.samples = new Int16Array(sampleRate*2);
        this.used = 0;
        this.port.onmessage = ({data})=>{
          this.paused = data !== 'resume';
          if(this.paused) this.flush();
        };
      }
      flush(){
        if(!this.used) return;
        const block = this.samples.slice(0,this.used);
        this.port.postMessage(block.buffer,[block.buffer]);
        this.used = 0;
      }
      process([input]){
        if(!this.paused && input[0]){
          for(const sample of input[0]){
            this.samples[this.used++] = Math.max(-32768,Math.min(32767,sample*32768));
            if(this.used===this.samples.length) this.flush();
          }
        }
        return true;
      }
    }
    registerProcessor('stutt-sagt-backup',Checkpoint);
  `;
  function start(context,source,recorder){
    const start = Date.now();
    const meta = {id:crypto.randomUUID(),start,name:'Fundur '+new Date(start).toLocaleString('da-DK').replaceAll(':','-'),size:0,count:0,rate:context?.sampleRate};
    panel.hidden = true;
    report('Bíðar eftir fyrsta trygdaravritinum …');
    let pending = Promise.resolve(), node, failed = false, stopped = false;
    function fail(){
      failed = true;
      node?.port.close();
      node?.disconnect();
      report('Trygdaravritið verður ikki dagført. Tak ljóðið niður beint eftir upptøkuna.',true);
    }
    // A copy deleted in another tab must not reappear on the next write.
    function commit(write){
      return transaction('readwrite',(sessions,blocks)=>{
        if(!meta.count) return write(sessions,blocks);
        const previous = sessions.get(meta.id);
        previous.onsuccess = () => {
          if(previous.result?.count!==meta.count) sessions.transaction.abort();
          else write(sessions,blocks);
        };
      });
    }
    async function activate(){
      const url = URL.createObjectURL(new Blob([processor],{type:'text/javascript'}));
      try{await context.audioWorklet.addModule(url)}finally{URL.revokeObjectURL(url)}
      if(stopped) return;
      node = new AudioWorkletNode(context,'stutt-sagt-backup',{channelCount:1,channelCountMode:'explicit',numberOfOutputs:0});
      node.onprocessorerror = fail;
      node.port.onmessage = ({data}) => {
        if(stopped || failed) return;
        const blob = new Blob([data]);
        pending = pending.then(async()=>{
          if(failed) return;
          const next = {...meta,count:meta.count+1,size:meta.size+blob.size};
          await commit((s,b)=>{b.add(blob,[meta.id,meta.count]);s.put(next)});
          Object.assign(meta,next);
          lastCommit = performance.now();
          if(!stopped && !failed) report('Goymt í kaganum · '+Math.floor(meta.size/(2*meta.rate))+' sek.');
        }).catch(fail);
      };
      if(recorder.state==='paused') node.port.postMessage('pause');
      source.connect(node);
    }
    let lastCommit = performance.now();
    const watchdog = setInterval(()=>{
      if(recorder.state==='paused') lastCommit = performance.now();
      else if(!failed && performance.now()-lastCommit>6500) report('Einki nýtt trygdaravrit. Tak ljóðið niður eftir upptøkuna.',true);
    },2000);
    activate().catch(()=>{if(!stopped) fail()});
    return {
      signal: action => node?.port.postMessage(action),
      async finish(file){
        stopped = true;
        clearInterval(watchdog);
        node?.port.close();
        node?.disconnect();
        await pending;
        if(file){
          try{
            // Replacing the checkpoints in one transaction preserves them on quota failure.
            await commit((s,b)=>{
              b.delete(range(meta.id));
              b.add(file,[meta.id,0]);
              s.put({...meta,complete:true,count:1,size:file.size,name:file.name,type:file.type});
            });
            reviewing = meta.id;
            report('Upptøkan er goymd í hesum kaganum.');
          }catch{fail()}
        }else report('Upptøkan varð avbrotin. Kanna, hvat er goymt.',true);
        await refresh();
      }
    };
  }
  return {start,refresh,reset(){reviewing=null;report('')}};
})();
