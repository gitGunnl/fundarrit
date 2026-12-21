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
$('#copyPrompt').onclick = () => window.meetingPrompt ? copyText($('#copyPrompt'),window.meetingPrompt) : statusMessage('Boðini mangla. Kanna adapter.js.');
$('#copy').onclick = () => copyText($('#copy'),$('article').textContent);
function show(item){
  selected = item;
  $('#result').hidden = false;
  $('#title').textContent = item.name;
  $('nav').replaceChildren();
  for(const key of keys){
    const tab = document.createElement('button');
    tab.textContent = labels[key];
    tab.onclick = () => {
      for(const child of $('nav').children){
        child.classList.toggle('primary',child===tab);
        child.setAttribute('aria-pressed',String(child===tab));
      }
      $('article').textContent = item.data[key];
    };
    $('nav').append(tab);
  }
  $('nav button').click();
  const text = [item.name,...keys.map(k=>labels[k]+'\n'+item.data[k])].join('\n\n');
  setDownload('#save',new Blob([text],{type:'text/plain;charset=utf-8'}),item.name+'.txt');
  $('#result').scrollIntoView();
}
function list(){
  const query = $('input[type=search]').value.toLowerCase();
  const container = $('#list');
  container.replaceChildren();
  try{
    const ids = Object.keys(localStorage).filter(k=>k.startsWith(prefix)).sort().reverse();
    $('#count').textContent = 'Mínir fundir · '+ids.length;
    for(const id of ids){
      const item = JSON.parse(localStorage.getItem(id));
      if(![item.name,...Object.values(item.data)].some(s=>s.toLowerCase().includes(query))) continue;
      const button = document.createElement('button');
      button.textContent = item.name;
      const time = document.createElement('time');
      time.textContent = date(item.created);
      button.append(time);
      button.onclick = () => show(item);
      container.append(button);
    }
    if(!container.childElementCount) container.textContent = query ? 'Eingin fundur funnin.' : 'Enn er eingin fundur goymdur.';
  }catch{container.textContent = 'Fekk ikki lisið goymdar fundir.'}
}
$('input[type=search]').oninput = list;
window.addEventListener('storage',list);
list();
function accept(data){
  if(!keys.every(k=>typeof data?.[k]==='string' && data[k].trim())) return statusMessage('Svarið skal hava tekst í øllum fýra teigunum: '+keys.join(', ')+'.');
  const created = Date.now();
  const item = {created,id:prefix+created,name:$('#name').value.trim()||'Fundur '+date(created),data:Object.fromEntries(keys.map(k=>[k,data[k]]))};
  try{
    localStorage.setItem(item.id,JSON.stringify(item));
    statusMessage('Fundurin er goymdur í hesum kaganum.');
    list();
  }catch{alert('Fundurin varð ikki goymdur. Tak tekstin niður nú.')}
  show(item);
}
$('#import').onclick = () => {
  let data;
  try{data = JSON.parse($('#json').value.trim().replace(/^\x60{3}(json)?\s*|\s*\x60{3}$/gi,''))}
  catch{return statusMessage('Fekk ikki lisið JSON-svarið. Avrita alt svarið uttan annan tekst.')}
  accept(data);
};
$('#choose').onclick = () => $('#jsonFile').click();
$('#jsonFile').onchange = async event => {
  const file = event.target.files[0];
  event.target.value = '';
  if(!file) return;
  try{$('#json').value = await file.text()}
  catch{return statusMessage('Fekk ikki lisið fíluna.')}
  $('#import').click();
};
$('#remove').onclick = () => {
  if(!confirm('Strika fundin úr hesum kaganum? Hetta strikar ikki samrøðuna í ChatGPT.')) return;
  try{localStorage.removeItem(selected.id)}
  catch{return alert('Fekk ikki strikað fundin.')}
  $('#result').hidden = true;
  statusMessage('');
  list();
};
