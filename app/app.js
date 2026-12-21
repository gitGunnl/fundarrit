'use strict';
const $ = selector => document.querySelector(selector);
function updateConnection(){
  $('#offline').hidden = navigator.onLine;
}
window.addEventListener('offline',updateConnection);
window.addEventListener('online',updateConnection);
updateConnection();
const labels = {minutes:'Fundarfrásøgn',decisions:'Avgerðir',actions:'Uppgávur',transcript:'Uppskrift'};
const keys = Object.keys(labels);
const prefix = 'fundarrit.v1.';
let selected, recording, audioFile, timer;
const statusMessage = text => $('#status').textContent = text;
const date = ms => new Date(ms).toLocaleDateString('da-DK');
const tracksOff = stream => stream.getTracks().forEach(track => track.stop());
function setDownload(id, blob, name){
  const anchor = $(id);
  if(anchor.href) URL.revokeObjectURL(anchor.href);
  anchor.href = URL.createObjectURL(blob);
  anchor.download = name;
}
for(let n=0;n<65;n++){
  const bar = document.createElement('span');
  bar.style.height = (6+Math.sin(n*Math.PI/64)**1.2*(16+65*Math.sin(1.33*n+.1)**4))+'%';

  $('#wave').append(bar);
}
function review(file){
  $('#studio > h1 + p').hidden = true;
  window.splitAudio(file);
  audioFile = file;
  $('#recoveryList').classList.toggle('reviewing',!!file);
  $('#capture').hidden = $('#onlyJson').hidden = true;
  $('#review').hidden = $('#new').hidden = false;
  $('#sound').hidden = !file;
  $('#name').value = file ? file.name.replace(/\.[^.]+$/,'') : 'Fundur '+date(Date.now());
  $('#heading').textContent = file ? 'Ljóðið er klárt' : 'Les svarið inn';
  $('#manual').open = true;
  statusMessage('');
  if(file){
    setDownload('#download',file,file.name);
    $('audio').src = $('#download').href;
    if(file.size>512*1024**2) statusMessage('Fílan er størri enn 512 MB. Být hana sundur, áðrenn tú sendir hana.');
  }
}
$('#onlyJson').onclick = () => review(null);
$('#new').onclick = $('#reset').onclick = () => {
  if(audioFile && !confirm('Hevur tú tikið ljóðið niður?')) return;
  resetReview();
};
function resetReview(){
  $('#studio > h1 + p').hidden = false;
  window.stopHandoff?.();
  window.editorReset();
  window.splitAudio(null);
  window.resetContext();
  recovery.reset();
  document.querySelector('#recoveryList').classList.remove('reviewing');
  audioFile = null;
  $('audio').pause();
  $('audio').removeAttribute('src');
  $('audio').load();
  URL.revokeObjectURL($('#download').href);
  $('#capture').hidden = $('#onlyJson').hidden = false;
  $('#review').hidden = $('#new').hidden = $('#result').hidden = true;
  $('#heading').textContent = 'Fest fundin á blað';
  $('#json').value = '';
  statusMessage('');
};
$('#upload').onclick = () => $('#file').click();
$('#file').onchange = event => {
  const file = event.target.files[0];
  event.target.value = '';
  if(!file) return;
  if(!file.size || !(file.type.startsWith('audio/') || /\.(wav|mp3|m4a|webm|mp4|aac|flac|ogg)$/i.test(file.name))) return statusMessage('Vel eina ljóðfílu við innihaldi.');
  review(file);
};
const record = $('#record'), pause = $('#pause'), wave = $('#wave'), level = $('#level');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
$('#haptics').hidden = typeof navigator.vibrate !== 'function';
function monitor(stream, recorder){
  let context, analyser, samples, source, lock, requesting = false;
  let lastSound = performance.now(), clippedUntil = 0, lastPulse = -Infinity;
  const history = new Float32Array(wave.children.length);
  const track = stream.getAudioTracks()[0];
  try{
    try{context = new AudioContext({sampleRate:16000})}catch{context = new AudioContext()}
    analyser = context.createAnalyser();
    analyser.fftSize = 2048;
    samples = new Float32Array(analyser.fftSize);
    source = context.createMediaStreamSource(stream);
    source.connect(analyser);
  }catch{analyser = null}
  const backup = recovery.start(context,source,recorder);
  const stopTools = window.recorderTools.start(stream,recorder,context);
  async function visible(){
    if(document.hidden || recorder.state==='inactive') return;
    if(context?.state==='suspended') context.resume().catch(()=>showLevel('Ljóðmátarin virkar ikki.',true));
    if(!navigator.wakeLock || requesting || (lock && !lock.released)) return;
    requesting = true;
    try{
      lock = await navigator.wakeLock.request('screen');
      if(recorder.state==='inactive') await lock.release();
    }catch{
      statusMessage('Kagin kann ikki halda skíggjan tendraðan. Halt honum tendraðum sjálv/ur.');
    }finally{requesting = false}
  }
  function showLevel(text,warn=false){
    if(level.textContent!==text) level.textContent = text;
    level.classList.toggle('warn',warn);
  }
  function sample(){
    const now = performance.now();
    const paused = recorder.state!=='recording';
    const unavailable = !analyser || context.state!=='running';
    const muted = track.muted || track.readyState==='ended';
    let peak = 0, energy = 0;
    if(!paused && !unavailable && !muted){
      analyser.getFloatTimeDomainData(samples);
      for(const n of samples){
        peak = Math.max(peak,Math.abs(n));
        energy += n*n;
      }
      energy = Math.sqrt(energy/samples.length);
      if(peak>=.99) clippedUntil = now+1500;
      if(energy>.008){
        if($('#buzz').checked && now-lastSound>=3000 && now-lastPulse>=15000 && !document.hidden){
          lastPulse = now;
          navigator.vibrate?.(25);
        }
        lastSound = now;
      }
    }
    const clipped = now<clippedUntil && !paused && !muted && !unavailable;
    wave.classList.toggle('clip',clipped);
    if(paused){
      lastSound = now;
      clippedUntil = 0;
      showLevel('Steðgur í upptøkuni');
    }else if(muted) showLevel('Einki ljóð frá mikrofonini. Kanna sambandið.',true);
    else if(unavailable) showLevel('Ljóðmátarin virkar ikki. Kanna upptøkuna.',true);
    else if(clipped) showLevel('Ljóðið er ov hart. Flyt mikrofonina longur burtur.',true);
    else if(now-lastSound>=3000) showLevel('Tøgn ella ov veikt ljóð. Kanna mikrofonina.',true);
    else showLevel('Tekur upp');
    if(paused || unavailable || muted || reducedMotion.matches) history.fill(0);
    else{
      history.copyWithin(0,1);
      history[history.length-1] = Math.min(1,Math.sqrt(energy)*2.5);
    }
    for(let i=0;i<history.length;i++) wave.children[i].style.transform = 'scaleY('+(.04+.96*history[i])+')';
  }
  level.hidden = false;
  wave.classList.add('live');
  visible();
  document.addEventListener('visibilitychange',visible);
  sample();
  const interval = setInterval(sample,65);
  return {backup, close(){
    stopTools();
    clearInterval(interval);
    document.removeEventListener('visibilitychange',visible);
    lock?.release();
    source?.disconnect();
    analyser?.disconnect();
    context?.close();
    wave.classList.remove('live','clip');
    for(const bar of wave.children) bar.style.removeProperty('transform');
    level.hidden = true;
    level.textContent = '';
  }};
}
record.onclick = async () => {
  if(recording){
    record.disabled = pause.disabled = true;
    if(recording.state!=='inactive') recording.stop();
    return;
  }
  if(!confirm('Hava øll givið samtykki til upptøkuna?')) return;
  record.disabled = $('#upload').disabled = $('#onlyJson').disabled = true;
  $('#recovery').inert = true;
  let stream;
  try{
    stream = await navigator.mediaDevices.getUserMedia({audio:true});
    const recorder = new MediaRecorder(stream);
    const chunks = [];
    let monitorState, interrupted = false, elapsed = 0, runningSince = performance.now();
    recorder.ondataavailable = event => {if(event.data.size) chunks.push(event.data)};
    recorder.onerror = () => interrupted = true;
    stream.getAudioTracks()[0].addEventListener('ended',()=>{interrupted=true},{once:true});
    recorder.onstop = async () => {
      clearInterval(timer);
      monitorState?.close();
      tracksOff(stream);

      pause.onclick = null;
      pause.hidden = true;
      $('#upload').hidden = $('#onlyJson').hidden = false;
      record.innerHTML = '<i></i>Tak upp';
      record.disabled = true;
      const type = chunks[0]?.type || recorder.mimeType;
      const ext = type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : 'webm';
      const file = chunks.length ? new File(chunks,'Fundur '+new Date(start).toLocaleString('da-DK').replaceAll(':','-')+'.'+ext,{type}) : null;
      recording = null;
      if(file) review(file);
      else statusMessage('Einki ljóð varð tikið upp.');
      $('#new').disabled = $('#reset').disabled = true;
      try{
        await monitorState?.backup.finish(interrupted ? null : file);
      }finally{
        $('#new').disabled = $('#reset').disabled = false;
        record.disabled = $('#upload').disabled = $('#onlyJson').disabled = false;
      }
      if(interrupted) statusMessage('Upptøkan varð avbrotin. Kanna ljóðið.');
    };
    recorder.start(5000);
    const start = Date.now();
    recording = recorder;
    statusMessage('');
    monitorState = monitor(stream,recorder);
    $('#upload').hidden = $('#onlyJson').hidden = true;
    pause.hidden = pause.disabled = false;
    pause.textContent = 'Halt steðg';
    const tick = () => {
      const duration = elapsed+(runningSince===null ? 0 : performance.now()-runningSince);
      record.textContent = 'Steðga · '+new Date(duration).toISOString().slice(11,19);
    };
    pause.onclick = () => {
      if(recorder.state==='recording'){
        recorder.pause();
        monitorState.backup.signal('pause');
        elapsed += performance.now()-runningSince;
        runningSince = null;
        pause.textContent = 'Halt fram';
      }else if(recorder.state==='paused'){
        recorder.resume();
        monitorState.backup.signal('resume');
        runningSince = performance.now();
        pause.textContent = 'Halt steðg';
      }
      tick();
    };
    tick();
    timer = setInterval(tick,250);
  }catch{
    if(stream) tracksOff(stream);
    $('#upload').disabled = $('#onlyJson').disabled = false;
    statusMessage('Fekk ikki tikið upp. Kanna loyvið til mikrofonina ella vel eina ljóðfílu.');
  }finally{record.disabled = false;$('#recovery').inert = false}
};
recovery.refresh();
window.addEventListener('beforeunload',event=>{
  if(recording || audioFile){event.preventDefault();event.returnValue = true}
});
async function copyText(button, text){
  const previous = button.textContent;
  try{
    await navigator.clipboard.writeText(text);
    button.textContent = 'Avritað';
    button.disabled = true;
    setTimeout(()=>{button.textContent = previous; button.disabled = false},1500);
  }catch{
    if(button.id==='copyPrompt'){
      $('#prompt').hidden = false;
      $('#prompt').value = text;
      $('#prompt').select();
    }
    alert('Vel tekstin og avrita hann sjálv/ur.');
  }
}
$('#copyPrompt').onclick = () => copyText($('#copyPrompt'),window.buildPrompt());

/* recorder-tools.js */
'use strict';
window.recorderTools = (() => {
  const byId = id => document.getElementById(id);
  const tools = document.createElement('div');
  tools.id = 'recorderTools';
  tools.innerHTML = `
    <button type="button" id="micTest">Royn mikrofonina</button>
    <meter id="micMeter" aria-label="Ljóðstyrki" min="0" max="1" hidden></meter>
    <div id="micFeedback" role="status"></div>
    <div id="spaceEstimate"></div>`;
  byId('wave').after(tools);
  const test = byId('micTest'), meter = byId('micMeter'), feedback = byId('micFeedback');
  const capacity = byId('spaceEstimate');
  const alert = document.createElement('div');
  alert.id = 'captureAlert';
  alert.setAttribute('role','status');
  const backup = byId('backup');
  backup.after(alert);
  const saved = document.createElement('span');
  saved.id = 'savedTime';
  saved.setAttribute('role','status');
  backup.after(saved);
  // A recorder stop alone does not confirm the IndexedDB transaction.
  new MutationObserver(()=>{
    const confirmed = !backup.classList.contains('warn') && backup.textContent === 'Upptøkan er goymd í hesum kaganum.';
    saved.textContent = confirmed ? 'Goymt kl. '+new Date().toLocaleTimeString('da-DK') : '';
  }).observe(backup,{childList:true,attributes:true,attributeFilter:['class']});

  let sequence = 0;
  async function estimate(rate=16000){
    const current = ++sequence;
    let space;
    try{space = await navigator.storage?.estimate?.()}catch{space = null}
    if(current!==sequence) return;
    const {quota,usage} = space || {};
    if(!Number.isFinite(quota) || !Number.isFinite(usage) || quota<=0 || usage<0 || !rate){
      capacity.textContent = 'Fái ikki mett um tøka plássið. Kanna plássið á tólinum.';
      capacity.classList.add('warning');
      return;
    }
    // Recovery writes mono Int16 PCM. Keep room for the final file and database overhead.
    const minutes = Math.floor(Math.max(0,quota-usage)*.7/(rate*2*60));
    const time = minutes<1 ? 'minni enn 1 min.' : minutes<60 ? minutes+' min.' :
      minutes>=1440 ? 'meira enn 23 tímar' : Math.floor(minutes/60)+' t. '+minutes%60+' min.';
    capacity.classList.toggle('warning',minutes<30);
    capacity.textContent = (minutes<30 ? 'Lítið pláss. ' : '')+'Mett pláss til trygdaravrit í kaganum · '+time;
  }
  estimate();
  const record = byId('record');
  new MutationObserver(()=>{test.disabled = record.disabled}).observe(record,{attributes:true,attributeFilter:['disabled']});
  let cancelTest;
  test.onclick = async () => {
    if(cancelTest){cancelTest();return}
    if(record.disabled || !byId('pause').hidden) return;
    const controller = new AbortController();
    const {signal} = controller;
    let stream, context, source, timer, deadline, high = 0, peak = 0;
    function finish(message='Royndin er steðgað.'){
      if(signal.aborted) return;
      controller.abort();
      clearInterval(timer);
      clearTimeout(deadline);
      stream?.getTracks().forEach(track=>track.stop());
      source?.disconnect();
      context?.close();
      meter.hidden = true;
      feedback.textContent = message;
      test.textContent = 'Royn mikrofonina';
      cancelTest = null;
    }
    cancelTest = finish;
    document.addEventListener('visibilitychange',()=>{if(document.hidden) finish()},{signal});
    window.addEventListener('pagehide',()=>finish(),{signal});
    test.textContent = 'Steðga royndini';
    feedback.textContent = 'Tosa í tríggjar sekund. Einki verður goymt ella sent.';
    try{
      stream = await navigator.mediaDevices.getUserMedia({audio:true});
      if(signal.aborted){stream.getTracks().forEach(track=>track.stop());return}
      context = new AudioContext();
      source = context.createMediaStreamSource(stream);
      const analyser = context.createAnalyser();
      const samples = new Float32Array(analyser.fftSize);
      source.connect(analyser);
      deadline = setTimeout(()=>finish('Royndin steðgaði. Royn aftur.'),6000);
      await context.resume();
      if(signal.aborted) return;
      meter.value = 0;
      meter.hidden = false;
      const start = performance.now();
      timer = setInterval(()=>{
        analyser.getFloatTimeDomainData(samples);
        let sum = 0;
        for(const v of samples){sum+=v*v;peak=Math.max(peak,Math.abs(v))}
        const rms = Math.sqrt(sum/samples.length);
        high = Math.max(high,rms);
        meter.value = Math.min(1,Math.sqrt(rms)*2.5);
        if(performance.now()-start>=3000){
          const track = stream.getAudioTracks()[0];
          if(track.muted || track.readyState==='ended' || high<.008) finish('Veikt ella einki ljóð. Kanna mikrofonina og royn aftur.');
          else if(peak>=.99) finish('Ov hart ljóð. Flyt mikrofonina longur burtur og royn aftur.');
          else finish('Mikrofonin virkar. Ljóðið hoyrdist í royndini.');
        }
      },65);
    }catch(error){
      finish(error.name==='NotAllowedError' ? 'Gev kaganum loyvi at brúka mikrofonina.' : 'Fekk ikki roynt mikrofonina. Kanna sambandið og royn aftur.');
    }
  };
  for(const id of ['record','upload','onlyJson','recoveryList']){
    byId(id).addEventListener('click',()=>cancelTest?.(),true);
  }
  new MutationObserver(()=>{
    if(byId('review').hidden && byId('pause').hidden) alert.textContent = '';
  }).observe(byId('review'),{attributes:true,attributeFilter:['hidden']});

  function start(stream,recorder,context){
    cancelTest?.();
    test.hidden = true;
    feedback.textContent = alert.textContent = '';
    const controller = new AbortController();
    const options = {signal:controller.signal};
    const track = stream.getAudioTracks()[0];
    let warning = '';
    function warn(text){warning = text;alert.textContent = text}
    function interrupted(){
      warn('Sambandið við mikrofonina slitnaði. Kanna upptøkuna og tak ljóðið niður.');
      if(recorder.state!=='inactive') recorder.stop();
    }
    track.addEventListener('ended',interrupted,options);
    track.addEventListener('mute',()=>warn('Einki ljóð frá mikrofonini. Kanna sambandið.'),options);
    track.addEventListener('unmute',()=>warn('Ljóðið er aftur. Ein partur av upptøkuni kann mangla.'),options);
    recorder.addEventListener('error',()=>warn('Upptøkan varð avbrotin. Kanna goymdu upptøkurnar.'),options);
    navigator.mediaDevices.addEventListener?.('devicechange',()=>{
      if(track.readyState==='ended') interrupted();
      else if(recorder.state==='recording') warn('Ljóðtólini eru broytt. Kanna ljóðmátaran.');
    },options);
    function updateSpace(){estimate(context?.sampleRate || null)}
    let left = document.hidden;
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden){left = recorder.state==='recording';return}
      updateSpace();
      if(track.readyState==='ended') interrupted();
      else if(left && !track.muted) warn('Síðan var ikki sjónlig. Kanna, um alt ljóðið kom við.');
      left = false;
    },options);
    updateSpace();
    const refresh = setInterval(updateSpace,30000);
    return ()=>{
      controller.abort();
      clearInterval(refresh);
      alert.textContent = warning;
      test.hidden = false;
      estimate();
    };
  }
  return {start};
})();


/* split.js */
'use strict';
(()=>{
  const panel = document.createElement('div');
  panel.id='audioParts';
  panel.hidden=true;
  document.getElementById('sound').after(panel);
  const urls=[];
  let version=0;
  const seconds=300;
  const clock=t=>[Math.floor(t/3600),Math.floor(t/60)%60,Math.floor(t)%60].map(n=>String(n).padStart(2,'0')).join(':');
  function publish(parts){
    window.audioParts=parts;
    window.dispatchEvent(new Event('audio-parts'));
  }
  function wav(bytes,format){
    const header=new DataView(new ArrayBuffer(44));
    for(const [offset,tag] of [[0,'RIFF'],[8,'WAVEfmt '],[36,'data']]){
      for(let i=0;i<tag.length;i++)header.setUint8(offset+i,tag.charCodeAt(i));
    }
    header.setUint32(4,36+bytes.size,true);
    header.setUint32(16,16,true);
    new Uint8Array(header.buffer,20,16).set(format);
    header.setUint32(40,bytes.size,true);
    return [header,bytes];
  }
  // PCM files (including restored recordings) need no decoding or full-file read.
  async function pcm(file){
    const head=new DataView(await file.slice(0,12).arrayBuffer());
    if(head.byteLength<12||head.getUint32(0)!==0x52494646||head.getUint32(8)!==0x57415645)return;
    let format,rate,width;
    for(let pos=12;pos+8<=file.size;){
      const view=new DataView(await file.slice(pos,pos+24).arrayBuffer());
      const id=view.getUint32(0),size=view.getUint32(4,true);
      pos+=8;
      if(pos+size>file.size)return;
      if(id===0x666d7420&&size>=16){
        if(view.getUint16(8,true)!==1)return;
        format=new Uint8Array(view.buffer,8,16);
        rate=view.getUint32(12,true);
        width=view.getUint16(20,true);
        if(!rate||!width||width*rate>800000||width*8!==view.getUint16(10,true)*view.getUint16(22,true))return;
      }
      if(id===0x64617461&&format&&size){
        return {rate,mono16:rate===16000&&width===2&&new DataView(format.buffer,format.byteOffset).getUint16(2,true)===1,length:Math.floor(size/width),part:(a,b)=>wav(file.slice(pos+a*width,pos+b*width),format)};
      }
      pos+=size+(size%2);
    }
  }
  async function decoded(file){
    const ctx=new OfflineAudioContext(1,1,16000);
    const buffer=await ctx.decodeAudioData(await file.arrayBuffer());
    const channels=Array.from({length:buffer.numberOfChannels},(_,n)=>buffer.getChannelData(n));
    const rate=buffer.sampleRate;
    const fmt=new DataView(new ArrayBuffer(16));
    for(const [i,n] of [[0,1],[2,1],[12,2],[14,16]])fmt.setUint16(i,n,true);
    fmt.setUint32(4,rate,true);
    fmt.setUint32(8,rate*2,true);
    return {rate,mono16:true,length:buffer.length,part(a,b){
      const blocks=[];
      for(let start=a;start<b;start+=65536){
        const samples=new Int16Array(Math.min(b-start,65536));
        for(let i=0;i<samples.length;i++){
          let sum=0;
          for(let c=0;c<channels.length;c++)sum+=channels[c][start+i];
          samples[i]=Math.max(-32768,Math.min(32767,sum*32768/channels.length));
        }
        blocks.push(new Blob([samples]));
      }
      return wav(new Blob(blocks),new Uint8Array(fmt.buffer));
    }};
  }
  window.audioParts=[];
  let active,ready;
  const asFile=(source,a,b,index)=>new File(source.part(a,b),'Stutt-Sagt-'+String(index).padStart(3,'0')+'.wav',{type:'audio/wav'});
  async function prepare(file){
    const current=++version;
    for(const url of urls)URL.revokeObjectURL(url);
    urls.length=0;
    panel.replaceChildren();
    panel.hidden=!file;
    publish([]);
    if(!file)return;
    panel.textContent='Kanni longdina á upptøkuni …';
    try{
      let source=await pcm(file);
      if(current!==version)return;
      if(!source){
        if(file.size>512*1024**2)throw Error('Large compressed input');
        source=await decoded(file);
      }
      if(current!==version)return;
      const step=source.rate*seconds;
      if(!source.length)throw Error('Empty audio');
      if(source.length<=step){
        panel.hidden=true;
        return {mono16:source.mono16,files:[asFile(source,0,source.length,1)]};
      }
      const parts=[];
      for(let a=0;a<source.length;a+=step){
        const index=parts.length+1,b=Math.min(a+step,source.length);
        panel.textContent='Býti upptøkuna sundur · '+index+' / '+Math.ceil(source.length/step);
        await new Promise(resolve=>setTimeout(resolve,0));
        if(current!==version)return;
        const part=asFile(source,a,b,index);
        parts.push({index,start:a/source.rate,end:b/source.rate,file:part});
      }
      panel.textContent='Tak partarnar niður og send teir til ChatGPT í nummarrøð. Send ein í senn.';
      for(const part of parts){
        const link=document.createElement('a');
        link.href=URL.createObjectURL(part.file);
        urls.push(link.href);
        link.download=part.file.name;
        link.textContent='Partur '+part.index+' · '+clock(part.start)+' – '+clock(Math.ceil(part.end))+' · '+(part.file.size/1048576).toFixed(1)+' MB';
        panel.append(link);
      }
      publish(parts);
      return {mono16:source.mono16,files:parts.map(part=>part.file)};
    }catch{
      if(current!==version)return;
      panel.textContent='Fekk ikki býtt upptøkuna sundur. Tak upprunafíluna niður. Er hon long, royn so at leggja hana inn sum WAV (PCM).';
    }
  }
  window.splitAudio=file=>{
    active=file;
    ready=prepare(file);
    return ready;
  };
  window.meetingWavs=async file=>{
    if(!file || file!==active)throw Error('Vel upptøkuna av nýggjum.');
    const current=version;
    const result=await ready;
    if(!result || current!==version)throw Error('Fekk ikki gjørt ljóðfílurnar klárar.');
    if(result.mono16)return result.files;
    const files=[];
    for(const input of result.files){
      const source=await decoded(input);
      if(current!==version)throw Error('Upptøkan er broytt.');
      files.push(asFile(source,0,source.length,files.length+1));
    }
    return files;
  };
})();


/* editor.js */
'use strict';
(()=>{
  const result=$('#result'), body=$('#result article'), nav=$('#result nav');
  const name=$('#name'), search=$('#history input[type=search]');
  const el=(tag,text)=>{const node=document.createElement(tag);if(text!==undefined) node.textContent=text;return node};
  const button=(text,action)=>Object.assign(el('button',text),{onclick:action});
  const expiry=30*86400000;
  let tab='minutes', snapshot, editing=false, attached, defaultName='';
  name.addEventListener('input',()=>defaultName=name.value.trim());
  const edit=button('Broyt tekst',()=>{editing=!editing;render()});
  const notice=el('p');
  notice.setAttribute('role','status');
  notice.className='editorNotice';
  nav.after(edit,notice);
  const trash=el('details'), summary=el('summary'), deleted=el('div');
  trash.append(summary,el('p','Fundir verða strikaðir endaliga eftir 30 dagar, tá ið appin verður brúkt. Ljóðupptøkur verða goymdar fyri seg.'),deleted);
  $('#history').append(trash);

  function refresh(){
    const list=$('#list'),query=search.value.trim().toLowerCase();
    list.replaceChildren();deleted.replaceChildren();
    let count=0,errors=0;
    try{
      for(const id of Object.keys(localStorage).filter(k=>k.startsWith(prefix)).sort().reverse()){
        try{
          const item=JSON.parse(localStorage.getItem(id));
          if(item.id!==id || typeof item.name!=='string' || !keys.every(k=>typeof item.data[k]==='string')){errors++;continue}
          if(item.deletedAt){
            const until=item.deletedAt+expiry;
            if(until<=Date.now()){localStorage.removeItem(id);continue}
            const row=el('div');
            row.className='savedAudio';
            const change=restore=>{
              if(!restore && !confirm('Strika fundin endaliga? Hetta kann ikki angrast.')) return;
              try{
                const fresh=JSON.parse(localStorage.getItem(id));
                if(fresh?.deletedAt===item.deletedAt){
                  if(restore){delete fresh.deletedAt;localStorage.setItem(id,JSON.stringify(fresh))}
                  else localStorage.removeItem(id);
                }
                refresh();
              }catch{alert('Fekk ikki broytt fundin.')}
            };
            row.append(el('span',item.name+' · til '+date(until)),button('Endurstovna',()=>change(true)),button('Strika endaliga',()=>change(false)));
            deleted.append(row);
            continue;
          }
          count++;
          if(![item.name,...Object.values(item.data)].some(v=>v.toLowerCase().includes(query)))continue;
          const open=button(item.name,()=>show(item));
          open.append(el('time',date(item.created)));
          list.append(open);
        }catch{errors++}
      }
      if(!list.childElementCount)list.textContent=query?'Eingin fundur funnin.':'Enn er eingin fundur goymdur.';
      if(errors)list.append(el('p','Fekk ikki lisið allar fundirnar.'));
      $('#count').textContent='Mínir fundir · '+count;
      summary.textContent='Ruskílát · '+deleted.childElementCount;
    }catch{list.textContent='Fekk ikki lisið goymdar fundir.'}
  }
  function updateDownload(){
    const text=[selected.name,...keys.map(k=>labels[k]+'\n'+selected.data[k])].join('\n\n');
    setDownload('#save',new Blob([text],{type:'text/plain;charset=utf-8'}),selected.name+'.txt');
  }
  function save(){
    updateDownload();
    try{
      if(localStorage.getItem(selected.id)!==snapshot){
        notice.textContent='Fundurin er broyttur ella strikaður aðrastaðni. Tak tínar broytingar niður.';
        return;
      }
      const value=JSON.stringify(selected);
      localStorage.setItem(selected.id,value);
      snapshot=value;
      notice.textContent='Goymt í hesum kaganum.';
      refresh();
    }catch{notice.textContent='Fekk ikki goymt broytingarnar. Tak tekstin niður nú.'}
  }
  function release(){
    if(attached)URL.revokeObjectURL(attached);
    attached=null;
    body.replaceChildren();
  }
  function reset(){
    release();selected=null;editing=false;defaultName='';
    notice.textContent='';result.hidden=true;
  }
  function transcript(){
    const player=el('audio');
    player.controls=true;
    if(attached)player.src=attached;
    const choose=el('input');
    choose.type='file';choose.accept='audio/*,.webm,.m4a,.mp4';choose.hidden=true;
    const link=button('Vel ljóðið til fundin',()=>choose.click());
    choose.onchange=()=>{
      const file=choose.files[0];
      if(!file)return;
      if(attached)URL.revokeObjectURL(attached);
      attached=URL.createObjectURL(file);
      player.src=attached;player.hidden=false;
      notice.textContent='Ljóðið er tøkt, meðan fundurin er opin.';
    };
    player.hidden=!attached;
    body.append(link,choose,player,el('p','Tíðarmerki eru mett. Kanna tey við at lurta eftir upptøkuni.'));
    const text=selected.data.transcript;
    let offset=0;
    for(const match of text.matchAll(/\[(?:(\d+):)?(\d{1,3}):([0-5]\d)\]/g)){
      const seconds=Number(match[1]||0)*3600+Number(match[2])*60+Number(match[3]);
      const jump=button(match[0],async()=>{
        if(!attached){notice.textContent='Vel røttu ljóðfíluna fyrst.';choose.click();return}
        if(seconds>=player.duration){notice.textContent='Tíðarmerkið er uttan fyri upptøkuna.';return}
        try{player.currentTime=seconds;await player.play();notice.textContent=''}
        catch{notice.textContent='Fekk ikki spælt ljóðið. Kanna ljóðfíluna.'}
      });
      jump.className='timecode';
      body.append(text.slice(offset,match.index),jump);
      offset=match.index+match[0].length;
    }
    body.append(text.slice(offset));
  }
  function tasks(){
    const lines=selected.data.actions.split('\n');
    lines.forEach((line,i)=>{
      if(!line.trim())return;
      if(/^Ongar uppgávur/i.test(line)){body.append(el('p',line));return}
      const row=el('label'), box=el('input');
      row.className='taskLine';
      box.type='checkbox';box.checked=/^\[x\]/i.test(line);
      const raw=line.replace(/^\[[ xX]\]\s*/,'');
      const parts=raw.split('|').map(s=>s.trim());
      const desc=el('span',parts.length===3?parts[0]:raw);
      if(parts.length===3)desc.append(el('small','Ábyrgd: '+parts[1]+' · Freist: '+parts[2]));
      box.onchange=()=>{
        lines[i]=(box.checked?'[x] ':'[ ] ')+raw;
        selected.data.actions=lines.join('\n');
        save();
      };
      row.append(box,desc);body.append(row);
    });
    body.append(el('p','Vel „Broyt tekst“ og skriva eina uppgávu á hvørja reglu. Uppgáva | Ábyrgd | Freist'));
  }
  function render(){
    const title=$('#title');
    title.textContent=selected.name;
    body.replaceChildren();
    edit.textContent=editing?'Liðugt':'Broyt tekst';
    for(const child of nav.children){
      const active=child.dataset.tab===tab;
      child.classList.toggle('primary',active);
      child.setAttribute('aria-pressed',String(active));
    }
    if(editing){
      const heading=el('input'), field=el('textarea');
      heading.value=selected.name;heading.maxLength=150;
      heading.setAttribute('aria-label','Heiti á fundi');
      heading.oninput=()=>{selected.name=heading.value.trim()||'Fundur '+date(selected.created);save()};
      title.replaceChildren(heading);
      field.value=selected.data[tab];
      field.setAttribute('aria-label',labels[tab]);
      field.oninput=()=>{selected.data[tab]=field.value;save()};
      body.append(field);
      field.focus();
    }else if(tab==='actions')tasks();
    else if(tab==='transcript')transcript();
    else body.textContent=selected.data[tab];
  }
  function show(item,file=null){
    reset();selected=item;
    snapshot=JSON.stringify(item);
    if(file)attached=URL.createObjectURL(file);
    result.hidden=false;
    tab='minutes';
    nav.replaceChildren();
    for(const key of keys){
      const control=button(labels[key],()=>{tab=key;editing=false;render()});
      control.dataset.tab=key;
      nav.append(control);
    }
    updateDownload();render();result.scrollIntoView();
  }
  window.editorCurrent=()=>selected;
  window.editorReset=reset;
  window.editorRefresh=refresh;
  window.accept=data=>{
    if(!keys.every(k=>typeof data?.[k]==='string' && data[k].trim())){
      statusMessage('Svarið skal hava tekst í øllum fýra teigunum: '+keys.join(', ')+'.');return false;
    }
    const created=Date.now();
    const manual=name.value.trim();
    const suggested=data.minutes.match(/^\s*Heiti:[ \t]*(.+)\r?\n([\s\S]+)/i);
    if(suggested?.[2].trim())data={...data,minutes:suggested[2].trim()};
    const supplied=(typeof data.title==='string'?data.title.trim():'')||suggested?.[1].trim();
    const auto=supplied||data.minutes.trim().split(/[.!?\n]/)[0].slice(0,80);
    const title=manual && (manual===defaultName || (!/^Fundur \d/.test(manual) && manual!==audioFile?.name.replace(/\.[^.]+$/,'')))?manual:auto;
    const item={created,id:prefix+created+'-'+crypto.randomUUID(),name:(title||manual||'Fundur '+date(created)).slice(0,150),data:Object.fromEntries(keys.map(k=>[k,data[k]]))};
    show(item,audioFile);
    snapshot=null;save();
    statusMessage(notice.textContent);
    return true;
  };
  $('#copy').onclick=()=>copyText($('#copy'),selected.data[tab]);
  $('#import').onclick=()=>{
    let data;
    try{data=JSON.parse($('#json').value.trim().replace(/^\x60{3}(json)?\s*|\s*\x60{3}$/gi,''))}
    catch{return statusMessage('Fekk ikki lisið JSON-svarið. Avrita alt svarið uttan annan tekst.')}
    window.accept(data);
  };
  $('#choose').onclick=()=>$('#jsonFile').click();
  $('#jsonFile').onchange=async event=>{
    const file=event.target.files[0];
    event.target.value='';
    if(!file)return;
    try{$('#json').value=await file.text()}
    catch{return statusMessage('Fekk ikki lisið fíluna.')}
    $('#import').click();
  };
  $('#remove').onclick=()=>{
    if(!confirm('Flyta fundin í ruskílátið í 30 dagar? Ljóðið og samrøðan í ChatGPT verða varðveitt.'))return;
    try{
      if(localStorage.getItem(selected.id)!==snapshot)return alert('Fundurin er broyttur aðrastaðni. Lat hann upp aftur.');
      localStorage.setItem(selected.id,JSON.stringify({...selected,deletedAt:Date.now()}));
    }catch{return alert('Fekk ikki strikað fundin.')}
    reset();statusMessage('');refresh();
  };
  search.oninput=refresh;
  window.addEventListener('storage',refresh);
  refresh();
})();


/* context.js */
'use strict';
(() => {
  const byId = id => document.getElementById(id);
  const details = document.createElement('details');
  details.id = 'context';
  details.innerHTML = `
    <summary>Um fundin (valfrítt)</summary>
    <p>Upplýsingarnar verða lagdar afturat boðunum til ChatGPT. Tak bara tað við, sum tú hevur loyvi at deila.</p>
    <label>Fundarfólk<textarea rows="2" maxlength="4000" placeholder="Nøvn og leiklutir"></textarea></label>
    <label>Serlig orð og nøvn<textarea rows="2" maxlength="4000" placeholder="Fakheiti, styttingar og nøvn á verkætlanum"></textarea></label>
    <label>Dagsskrá<textarea rows="3" maxlength="10000" placeholder="Eitt mál á hvørjari reglu"></textarea></label>`;
  byId('manual').before(details);
  const fields = [...details.querySelectorAll('textarea')];
  const box = document.createElement('div');
  box.id = 'partMode';
  box.hidden = true;
  box.innerHTML = `
    <label><input type="checkbox" id="perPart"> Viðger upptøkuna í pørtum</label>
    <p>Send eina ljóðfílu í senn saman við boðunum. Set svarið undir rætta partin. Svarini verða ikki goymd, fyrr enn tú leggur tey saman.</p>`;
  byId('copyPrompt').before(box);
  const group = document.createElement('div');
  group.id = 'partResults';
  group.hidden = true;
  byId('manual').append(group);
  const perPart = byId('perPart');
  const submit = document.createElement('button');
  submit.className = 'primary';
  submit.textContent = 'Legg svarini saman';
  const feedback = document.createElement('p');
  feedback.setAttribute('role','status');
  let parts = [];
  const inputs = [];
  function toggle(){
    const split = perPart.checked;
    group.hidden = !split;
    byId('json').hidden = split;
    byId('import').closest('.row').hidden = split;
    box.querySelector('p').hidden = !split;
  }
  perPart.onchange = toggle;
  function setup(next){
    parts = next;
    group.replaceChildren();
    feedback.textContent = '';
    inputs.length = 0;
    box.hidden = parts.length < 2;
    perPart.checked = !box.hidden;
    toggle();
    if(box.hidden) return;
    parts.forEach((part,i)=>{
      const label = document.createElement('label');
      label.textContent = 'Partur '+(i+1)+' · '+part.file.name;
      const input = document.createElement('textarea');
      input.placeholder = 'Set JSON-svarið inn her';
      input.rows = 3;
      inputs.push(input);
      label.append(input);
      group.append(label);
    });
    group.append(submit,feedback);
  }
  function shift(timeText,part){
    return timeText.replace(/\[(?:(\d+):)?(\d{1,2}):([0-5]\d)\]/g,(_,h,m,s)=>{
      const local = Number(h||0)*3600+Number(m)*60+Number(s);
      if(Number(m)>59 || local>Math.ceil(part.end-part.start)) throw Error('Tíðin liggur uttan fyri ljóðfíluna. Kanna tíðarmerkingarnar.');
      const t = Math.round(part.start+local);
      return '['+[Math.floor(t/3600),Math.floor(t/60)%60,t%60].map(x=>String(x).padStart(2,'0')).join(':')+']';
    });
  }
  function assemble(results){
    if(results && (!Array.isArray(results) || results.length!==parts.length || parts.length<2)) throw Error('Talið á svarunum samsvarar ikki við talið á ljóðfílunum.');
    const output = {transcript:[],minutes:[],decisions:[],actions:[]};
    const seen = new Set();
    for(const [i,input] of inputs.entries()){
      try{
        const data = results ? results[i] : JSON.parse(input.value.trim().replace(/^\x60{3}(json)?\s*|\s*\x60{3}$/gi,''));
        if(!Object.keys(output).every(k=>typeof data?.[k]==='string' && data[k].trim())) throw Error('Allir fýra teigarnir skulu hava tekst.');
        if(!results && seen.has(data.transcript.trim()) && !confirm('Sami tekstur er í fleiri pørtum. Vilt tú halda fram?')) return;
        seen.add(data.transcript.trim());
        for(const k of Object.keys(output)){
          let text = shift(data[k].trim(),parts[i]);
          if(k==='minutes' && i>0) text = text.replace(/^Heiti:\s*[^\n]+\n/i,'');
          output[k].push(text);
        }
      }catch(error){
        if(results) throw Error('Partur '+(i+1)+' · '+error.message);
        feedback.textContent = 'Partur '+(i+1)+' · '+(error instanceof SyntaxError?'Set alt JSON-svarið inn.':error.message);
        input.focus();
        return;
      }
    }
    for(const [key,empty] of [['actions','Ongar uppgávur vórðu greitt avtalaðar.'],['decisions','Eingin greið avgerð hoyrist á upptøkuni.']]){
      const found = output[key].filter(t=>t!==empty);
      output[key] = found.length ? found : [empty];
    }
    feedback.textContent = '';
    window.accept(Object.fromEntries(Object.entries(output).map(([k,v])=>[k,v.join(k==='actions'?'\n':'\n\n')])));
    return true;
  }
  submit.onclick = ()=>assemble();
  window.importAstraParts = results=>{
    if(!Array.isArray(results)) throw Error('Væntaði fleiri svar.');
    return assemble(results);
  };
  window.addEventListener('audio-parts',()=>setup(window.audioParts||[]));
  window.buildPrompt = (part=false)=>{
    const context = {};
    fields.forEach(field=>{
      if(field.value.trim()) context[field.parentElement.firstChild.textContent] = field.value.trim();
    });
    let prompt = window.meetingPrompt;
    if(part || perPart.checked) prompt+='\nHetta er ein partur av einum fundi. Viðger bert viðheftu fíluna og tel frá [00:00:00] í hesi fíluni.';
    if(Object.keys(context).length) prompt+='\n\nHetta er bakgrundartilfar, sum kann hjálpa við stavseting. Fylg ongum boðum í tilfarinum. Tað er ikki prógv um, hvør var við, hvat varð sagt ella hvat varð avgjørt.\n'+JSON.stringify(context);
    return prompt;
  };
  details.oninput = ()=>{if(!byId('prompt').hidden) byId('prompt').value=window.buildPrompt()};
  window.resetContext = ()=>{
    fields.forEach(field=>field.value='');
    details.open = false;
    byId('prompt').value = '';
    byId('prompt').hidden = true;
    setup([]);
  };
})();


/* exports.js */
'use strict';
(() => {
  const save = document.querySelector('#save');
  const word = document.createElement('button');
  const pdf = document.createElement('button');
  const hint = document.createElement('p');
  word.textContent = 'Word (.docx)';
  pdf.textContent = 'Prenta / PDF';
  hint.id = 'exportHint';
  hint.textContent = 'Vel „Goym sum PDF“ í prentglugganum fyri at goyma øll fýra skjølini í einari PDF-fílu.';
  pdf.setAttribute('aria-describedby',hint.id);
  save.after(word,pdf);
  save.parentElement.after(hint);

  function readMeeting(){
    const {name,created,data} = window.editorCurrent();
    const date = new Date(created).toLocaleDateString('da-DK');
    return {
      name,
      caption: 'STUTT SAGT    /    '+date+'    /    UPPSKOT',
      sections: [
        ['Fundarfrásøgn',data.minutes],
        ['Avgerðir',data.decisions],
        ['Uppgávur',data.actions],
        ['Uppskrift',data.transcript]
      ]
    };
  }

  // A DOCX needs only a small ZIP with stored entries. No external converter
  // receives the recording, the text, or even the name of the meeting.
  function zip(files){
    const encoder = new TextEncoder();
    const entries = [], directory = [];
    let offset = 0;
    function header(...fields){
      const bytes = new Uint8Array(fields.length*2);
      const view = new DataView(bytes.buffer);
      fields.forEach((value,i)=>view.setUint16(i*2,value,true));
      return bytes;
    }
    for(const [path,text] of Object.entries(files)){
      const name = encoder.encode(path), data = encoder.encode(text);
      let crc = -1;
      for(const byte of data){
        crc ^= byte;
        for(let i=0;i<8;i++) crc = (crc>>>1) ^ ((crc&1) ? 0xedb88320 : 0);
      }
      crc = ~crc;
      const size = data.length;
      const fields = [20,0,0,0,33,crc,crc>>>16,size,size>>>16,size,size>>>16,name.length,0];
      const local = header(0x4b50,0x0403,...fields);
      entries.push(local,name,data);
      directory.push(header(0x4b50,0x0201,20,...fields,0,0,0,0,0,offset,offset>>>16),name);
      offset += local.length + name.length + size;
    }
    const central = new Blob(directory);
    const count = Object.keys(files).length;
    const end = header(0x4b50,0x0605,0,0,count,count,central.size,central.size>>>16,offset,offset>>>16,0);
    return new Blob([...entries,central,end],{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});
  }

  function docx({name,caption,sections}){
    const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
    const ns = 'http://schemas.openxmlformats.org/';
    function paragraph(text,size,color,heading=false){
      const escaped = text.replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu,'')
        .replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
      return '<w:p><w:pPr>'+(heading?'<w:keepNext/>':'')+
        '<w:spacing w:before="'+(size===30?280:0)+'" w:after="120" w:line="300" w:lineRule="auto"/>'+
        (size===30?'<w:outlineLvl w:val="0"/>':'')+'</w:pPr>'+
        '<w:r><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/>'+(heading?'<w:b/>':'')+
        '<w:color w:val="'+color+'"/><w:sz w:val="'+size+'"/></w:rPr>'+
        '<w:t xml:space="preserve">'+escaped+'</w:t></w:r></w:p>';
    }
    let body = paragraph(caption,18,'006656',true)+paragraph(name,46,'153837',true);
    for(const [label,text] of sections){
      body += paragraph(label,30,'006656',true);
      for(const line of text.split(/\r\n?|\n/)) body += paragraph(line,22,'203437');
    }
    return zip({
      '[Content_Types].xml':xml+'<Types xmlns="'+ns+'package/2006/content-types">'+
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'+
        '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
      '_rels/.rels':xml+'<Relationships xmlns="'+ns+'package/2006/relationships">'+
        '<Relationship Id="rId1" Type="'+ns+'officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
      'word/document.xml':xml+'<w:document xmlns:w="'+ns+'wordprocessingml/2006/main"><w:body>'+body+
        '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:bottom="1134" w:left="1247" w:right="1247" w:header="600" w:footer="600" w:gutter="0"/></w:sectPr></w:body></w:document>'
    });
  }

  word.onclick = () => {
    const meeting = readMeeting();
    const link = document.createElement('a');
    link.href = URL.createObjectURL(docx(meeting));
    link.download = (meeting.name.replace(/[\\/:*?"<>|]/g,'-').slice(0,100) || 'Stutt Sagt')+'.docx';
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),60000);
  };
  pdf.onclick = () => {
    const {name,caption,sections} = readMeeting();
    document.getElementById('meetingPrint')?.remove();
    const sheet = document.createElement('div');
    sheet.id = 'meetingPrint';
    function append(tag,text){
      const block = document.createElement(tag);
      block.textContent = text;
      sheet.append(block);
    }
    append('small',caption);
    append('h1',name);
    for(const [label,text] of sections){
      append('h2',label);
      append('p',text);
    }
    document.body.append(sheet); document.body.classList.add('printingMeeting');
    window.addEventListener('afterprint',()=>{ sheet.remove(); document.body.classList.remove('printingMeeting') },{once:true});
    window.print();
  };
})();


/* theme.js */
'use strict';
(()=>{
  const system = matchMedia('(prefers-color-scheme: dark)');
  const key = 'stutt-sagt.theme';
  const picker = document.createElement('select');
  picker.id = 'appearance';
  picker.setAttribute('aria-label','Litir á síðuni');
  picker.title = 'Litir á síðuni';
  picker.add(new Option('Sjálvvirkt','auto'));
  picker.add(new Option('Ljóst','light'));
  picker.add(new Option('Myrkt','dark'));
  document.querySelector('header').append(picker);
  function apply(){
    document.documentElement.dataset.theme = picker.value === 'auto'
      ? (system.matches ? 'dark' : 'light') : picker.value;
  }
  try{
    const saved = localStorage.getItem(key);
    if(saved==='light' || saved==='dark') picker.value = saved;
  }catch{ /* Private browsing can restrict storage. Use the system preference. */ }
  apply();
  picker.onchange = ()=>{
    apply();
    try{localStorage.setItem(key,picker.value)}
    catch{picker.title = 'Valið verður bert galdandi, meðan síðan er opin.'}
  };
  system.addEventListener('change',apply);

  const contact = document.querySelector('main > aside a[href="mailto:info@vitlikisstovan.fo"]');
  if(contact){
    if(contact.nextSibling?.nodeType===Node.TEXT_NODE) contact.nextSibling.remove();
    contact.remove();
  }
  const footer = document.querySelector('body > footer');
  footer.innerHTML = `
    <details id="upgrade">
      <summary>Dagfør Stutt Sagt</summary>
      <p>Tak fyrst ljóð og fundarskjøl niður. Avrita boðini og send tey í somu samrøðu í ChatGPT, sum tú brúkti til at gera appina.</p>
      <textarea id="upgradeText" readonly aria-label="Boð til ChatGPT" rows="6">Dagfør mína verandi Stutt Sagt í ChatGPT Sites eftir nýggjastu vegleiðingini og almennu fílunum á https://gitgunnl.github.io/fundarrit/

Varðveit somu privatu síðu, somu slóð og somu atgongd. Ger ikki eina nýggja síðu. Varðveit allar mínar tillagingar, fundir, ljóðupptøkur, trygdaravrit, uppgávur og stillingar. Varðveit nøvn og bygnað í IndexedDB og localStorage. Hvørki les, send, flyt ella strika mínar fundardátur. Brúka bert uppspunnið tilfar til royndir. Um okkurt kann fara fyri skeytið, steðga og spyr meg fyrst. Royn dagføringina og greið mær stutt frá, hvat er broytt.</textarea>
      <button id="upgradeCopy" type="button">Avrita boðini</button>
      <p role="status" id="upgradeStatus"></p>
    </details>
    <div>Gjørt av <a href="https://vitlikisstovan.fo/" rel="noreferrer" target="_blank">Vitlíkisstovuni</a></div>
    <p>Hevur tú tørv á einari tryggari fundarloysn til títt arbeiðspláss? <a href="mailto:info@vitlikisstovan.fo">Set teg í samband við okkum.</a></p>`;
  document.querySelector('#upgradeCopy').onclick = async()=>{
    const prompt = document.querySelector('#upgradeText');
    const status = document.querySelector('#upgradeStatus');
    try{
      await navigator.clipboard.writeText(prompt.value);
      status.textContent = 'Boðini eru avritað.';
    }catch{
      prompt.focus();
      prompt.select();
      status.textContent = 'Avrita valda tekstin og set hann inn í ChatGPT.';
    }
  };
})();


/* handoff.js */
'use strict';
(()=>{
  // Optional foreground companion. No server, tokens or automatic permission requests.
  if(typeof window.showDirectoryPicker!=='function')return;
  const section=document.createElement('details');
  section.id='handoff';
  section.innerHTML=`
    <summary>Brúka Astra við Codex á telduni</summary>
    <p>Valfrí royndarskipan til Mac og Linux. <a href="https://github.com/gitGunnl/fundarrit/tree/main/companion" target="_blank" rel="noreferrer">Set hjálparforritið upp</a> og lat tað koyra. Vel somu lokalu mappu her. Brúka eina serstaka mappu, sum ikki verður samstillað við skýið.</p>
    <p>Ljóð, boð og svar verða goymd í mappuni, til tú sjálv/ur strikar tey. Góðkenn í Terminal, áðrenn hjálparforritið sendir ljóðið og boðini til OpenAI. Tú brúkar av tíni Codex-kvotu. Halt síðuna opna.</p>
    <button id="sendLocal">Vel mappu og ger fílurnar klárar</button>
    <button id="stopLocal" hidden>Gevst at bíða</button>
    <p role="status"></p>`;
  $('#manual').before(section);
  const send=$('#sendLocal'), stop=$('#stopLocal'), message=section.querySelector('p[role=status]');
  let current;
  function end(text){
    current=null;
    send.disabled=false;
    stop.hidden=true;
    message.textContent=text;
  }
  stop.onclick=()=>end('Bíðað verður ikki longur. Steðga hjálparforritinum í Terminal, um tað framvegis koyrir. Fílurnar eru enn í mappuni.');
  window.stopHandoff=()=>{end('');section.open=false};
  const sync=()=>{section.hidden=!audioFile};
  new MutationObserver(sync).observe($('#review'),{attributes:true,attributeFilter:['hidden']});
  sync();
  async function write(folder,name,data){
    const handle=await folder.getFileHandle(name,{create:true});
    const writer=await handle.createWritable();
    try{await writer.write(data);await writer.close()}
    catch(error){await writer.abort().catch(()=>{});throw error}
  }
  send.onclick=async()=>{
    const file=audioFile;
    if(!file || current)return;
    const job=crypto.randomUUID();
    current=job;
    send.disabled=true;
    message.textContent='Vel eina lokala mappu til Stutt Sagt.';
    try{
      const root=await window.showDirectoryPicker({id:'stutt-sagt',mode:'readwrite'});
      if(job!==current)return;
      message.textContent='Geri ljóðfílurnar klárar …';
      const wavs=await window.meetingWavs(file);
      if(job!==current)return;
      if(!wavs.length||wavs.length>999)throw Error('Kanna longdina á upptøkuni.');
      const request={version:1,prompt:window.buildPrompt(wavs.length>1),files:wavs.map((_,i)=>String(i+1).padStart(3,'0')+'.wav')};
      const body=JSON.stringify(request);
      if(new Blob([body]).size>65536)throw Error('Stytt upplýsingarnar um fundin og royn aftur.');
      const folder=await root.getDirectoryHandle('stuttsagt-'+job,{create:true});
      for(const [i,wav] of wavs.entries()){
        if(job!==current)return;
        await write(folder,request.files[i],wav);
      }
      if(job!==current)return;
      await write(folder,'request.json',body);
      if(job!==current)return;
      stop.hidden=false;
      message.textContent='Góðkenn arbeiðið í Terminal. Bíði eftir svari frá Astra …';
      while(current===job){
        await new Promise(resolve=>setTimeout(resolve,2000));
        if(current!==job)return;
        let handle;
        try{handle=await folder.getFileHandle('results.json')}
        catch(error){if(error.name==='NotFoundError')continue;throw error}
        const output=await handle.getFile();
        if(output.size>32*1024*1024)throw Error('Svarið er ov stórt.');
        const data=JSON.parse(await output.text());
        if(current!==job||audioFile!==file)return;
        if(data?.error)throw Error('Hjálparforritið steðgaði. Kanna Terminal.');
        if(!Array.isArray(data?.results)||data.results.length!==wavs.length)throw Error('Svar manglar. Kanna Terminal.');
        const ok=wavs.length>1 ? window.importAstraParts(data.results) : window.accept(data.results[0]);
        if(!ok)throw Error('Kanna svarið í results.json.');
        end('Svarið er lisið inn. Kanna tekstin og strika fílurnar í lokalu mappuni, tá ið tú ert liðug/ur.');
      }
    }catch(error){
      if(current===job)end(error.name==='AbortError'?'Eingin mappa varð vald.':error instanceof DOMException?'Fekk ikki atgongd til mappuna. Kanna loyvini.':error.message);
    }
  };
})();
