// Moonskai Game Engine Suite 0.1 | audio
// Source-derived portable extraction; independent browser qualification pending.
export function createMotorAudio({player={speed:0,boost:1},opponent={speed:0,boost:1},window=globalThis.window,document=globalThis.document}={}){
 const ai=opponent;let started=false,disposed=false;const listeners=[];
let audioCtx=null, master=null, humP=null, humAI=null;
let audioPageInactive=false;

function audioShutdown(){
  const oldContext=audioCtx;
  const oldMaster=master;
  const oldPlayerMotor=humP;
  const oldOpponentMotor=humAI;

  audioCtx=null;
  master=null;
  humP=null;
  humAI=null;

  if(oldMaster){
    try{
      oldMaster.gain.cancelScheduledValues(
        oldContext.currentTime
      );

      oldMaster.gain.setValueAtTime(
        0,oldContext.currentTime
      );
    }catch(e){}

    try{
      oldMaster.disconnect();
    }catch(e){}
  }

  if(oldPlayerMotor){
    try{oldPlayerMotor.stop();}catch(e){}
    try{oldPlayerMotor.disconnect();}catch(e){}
  }

  if(oldOpponentMotor){
    try{oldOpponentMotor.stop();}catch(e){}
    try{oldOpponentMotor.disconnect();}catch(e){}
  }

  if(oldContext && oldContext.state!=='closed'){
    try{
      oldContext.close().catch(()=>{});
    }catch(e){}
  }
}

function audioStart(){
  if(document.hidden || audioPageInactive) return;

  if(audioCtx && audioCtx.state==='closed'){
    audioShutdown();
  }

  if(audioCtx){
    if(audioCtx.state!=='running'){
      try{
        audioCtx.resume().catch(()=>{});
      }catch(e){}
    }

    return;
  }

  try{
    const AudioEngine=
      window.AudioContext || window.webkitAudioContext;

    if(!AudioEngine) return;

    audioCtx=new AudioEngine();

    master=audioCtx.createGain();
    master.gain.value=0.55;
    master.connect(audioCtx.destination);

    humP=audioCtx.createOscillator();
    humP.type='sawtooth';

    humP.frequency.value=
      110+player.speed*player.boost*2.6;

    const hP=audioCtx.createGain();
    hP.gain.value=0.06;

    humP.connect(hP).connect(master);
    humP.start();

    humAI=audioCtx.createOscillator();
    humAI.type='sawtooth';

    humAI.frequency.value=
      100+ai.speed*ai.boost*2.2;

    const hA=audioCtx.createGain();
    hA.gain.value=0.035;

    humAI.connect(hA).connect(master);
    humAI.start();

    if(audioCtx.state!=='running'){
      audioCtx.resume().catch(()=>{});
    }

  }catch(e){
    audioShutdown();
  }
}

function setHumFreq(){
  if(!audioCtx || document.hidden ||
     audioPageInactive || audioCtx.state!=='running'){
    return;
  }

  const fP=110+player.speed*player.boost*2.6;
  const fA=100+ai.speed*ai.boost*2.2;

  if(humP){
    humP.frequency.setTargetAtTime(
      fP,audioCtx.currentTime,0.05
    );
  }

  if(humAI){
    humAI.frequency.setTargetAtTime(
      fA,audioCtx.currentTime,0.05
    );
  }
}

function sfxCollision(){
  if(!audioCtx || !master || document.hidden ||
     audioPageInactive || audioCtx.state!=='running'){
    return;
  }

  const t=audioCtx.currentTime;

  const dur=0.28;

  const buf=audioCtx.createBuffer(
    1,audioCtx.sampleRate*dur,audioCtx.sampleRate
  );

  const d=buf.getChannelData(0);

  for(let i=0;i<d.length;i++){
    d[i]=(Math.random()*2-1)*Math.exp(-4*i/d.length);
  }

  const src=audioCtx.createBufferSource();
  src.buffer=buf;

  const f=audioCtx.createBiquadFilter();
  f.type='lowpass';
  f.frequency.value=1400;

  const g=audioCtx.createGain();
  g.gain.value=0.9;

  src.connect(f).connect(g).connect(master);
  src.start(t);
  src.stop(t+dur);

  const o=audioCtx.createOscillator();
  o.type='square';

  const og=audioCtx.createGain();
  og.gain.value=0.6;

  o.connect(og).connect(master);

  o.frequency.setValueAtTime(800,t);
  o.frequency.exponentialRampToValueAtTime(220,t+0.25);

  og.gain.setValueAtTime(0.7,t);
  og.gain.exponentialRampToValueAtTime(0.001,t+0.26);

  o.start(t);
  o.stop(t+0.28);
}
const on=(t,n,f)=>{t.addEventListener(n,f);listeners.push(()=>t.removeEventListener(n,f));};
 on(document,'visibilitychange',()=>{if(document.hidden)audioShutdown();else if(started&&!audioPageInactive)audioStart();});
 on(window,'pagehide',()=>{audioPageInactive=true;audioShutdown();});on(window,'pageshow',()=>{audioPageInactive=false;if(started&&!document.hidden)audioStart();});
 on(document,'freeze',audioShutdown);on(document,'resume',()=>{if(started&&!document.hidden&&!audioPageInactive)audioStart();});
 const recover=()=>{if(started&&!document.hidden&&!audioPageInactive&&(!audioCtx||audioCtx.state!=='running'))audioStart();};on(window,'pointerdown',recover);on(window,'keydown',recover);
 return {start(){if(disposed)throw new Error('Audio disposed');started=true;audioStart();},update:setHumFreq,impact:sfxCollision,stop(){started=false;audioShutdown();},dispose(){disposed=true;started=false;audioShutdown();listeners.splice(0).forEach(f=>f());}};
}
