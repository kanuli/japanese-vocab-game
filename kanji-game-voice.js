(()=>{
"use strict";

const $=id=>document.getElementById(id);

let runtime=null;
let current=null;
let busy=false;
let generation=0;
let voiceReady=false;
let observer=null;

const sleep=ms=>new Promise(r=>setTimeout(r,ms));

function change(el,value){
 if(!el)return false;

 if(![...el.options].some(o=>o.value===value)){
  return false;
 }

 el.value=value;
 el.dispatchEvent(
  new el.ownerDocument.defaultView.Event(
   "change",{bubbles:true}
  )
 );
 return true;
}

function refreshVoices(){
 if(!runtime)return;

 const source=runtime.document.getElementById("voice");
 const target=$("audioVoice");

 if(!source)return;

 const previous=target.value;
 const options=[...source.options];

 target.replaceChildren();

 for(const item of options){
  const option=document.createElement("option");
  option.value=item.value;
  option.textContent=item.textContent;
  option.disabled=item.disabled;
  target.append(option);
 }

 if([...target.options].some(o=>o.value===previous)){
  target.value=previous;
 }else{
  target.value=source.value;
 }

 target.disabled=!options.length||busy||!voiceReady;
}

async function syncEngine(){
 if(!runtime)return;

 const ticket=++generation;
 const engine=runtime.document.getElementById("audioEngine");
 const voice=runtime.document.getElementById("voice");

 voiceReady=false;
 $("audioVoice").disabled=true;
 $("playAnswer").disabled=true;

 if(!engine||!voice){
  $("voiceStatus").textContent="正式語音控制項未找到";
  return;
 }

 if(!change(engine,$("audioEngine").value)){
  $("voiceStatus").textContent="所選引擎暫不可用";
  return;
 }

 try{
  const api=runtime.WORD_AUDIO_MULTI_VOICE;

  if(typeof api?.loadCatalog==="function"){
   await api.loadCatalog($("audioEngine").value);
  }

  if(ticket!==generation)return;

  if(typeof api?.sync==="function"){
   await api.sync();
  }

  await sleep(300);

  if(ticket!==generation)return;

  voiceReady=!voice.disabled&&
 [...voice.options].some(
  o=>o.value&&o.value!=="random"&&!o.disabled
 );
  refreshVoices();

  $("playAnswer").disabled=!current||!voiceReady||busy;

  $("voiceStatus").textContent=voiceReady
   ?"正式語音介面已連接"
   :"聲線清單暫不可用";

 }catch(e){
  if(ticket===generation){
   $("voiceStatus").textContent=
    "聲線載入失敗："+String(e.message||e);
  }
 }
}

async function play(){
 if(!runtime||!current||busy||!voiceReady)return;

 const ticket=generation;
 const word=current;

 busy=true;
 $("playAnswer").disabled=true;
 $("audioEngine").disabled=true;
 $("audioVoice").disabled=true;
 $("playStatus").textContent="正在播放…";

 try{
  const doc=runtime.document;
  const engine=doc.getElementById("audioEngine");
  const voice=doc.getElementById("voice");
  const speed=doc.getElementById("speed");

  if(!engine||engine.value!==$("audioEngine").value){
   throw new Error("語音引擎未同步");
  }

  if(!voice||!change(voice,$("audioVoice").value)){
   throw new Error("聲線未同步");
  }

  if(speed){
   speed.value=$("audioSpeed").value;
  }

  const wa=runtime.WA;

  if(typeof wa?.speak!=="function"){
   throw new Error("正式語音介面不可用");
  }

  const result=await wa.speak(
   word.word.reading||word.reading,
   word.word
  );

  const state=wa.lastSpeak||runtime.W?.lastSpeak||{};

  if(ticket!==generation)return;

  if(result?.playbackFailure||state.playbackFailure){
   throw new Error("正式語音播放失敗");
  }

  if(result?.engine==="device"||
     state.provider==="device"||
     state.fallbackUsed===true){
   $("playStatus").textContent=
    "已使用裝置語音後備播放";
  }else if(state.playbackSuccess===true){
   $("playStatus").textContent=
    "播放完成："+String(
     result?.key||state.key||$("audioEngine").value
    );
  }else{
   $("playStatus").textContent=
    "播放請求完成，實際播放狀態未確認";
  }

 }catch(e){
  if(ticket===generation){
   $("playStatus").textContent=
    "播放失敗："+String(e.message||e);
  }
 }finally{
  busy=false;
  $("audioEngine").disabled=!runtime;
  refreshVoices();
  $("playAnswer").disabled=!current||!voiceReady;
 }
}

$("audioEngine").onchange=syncEngine;
$("playAnswer").onclick=play;

document.addEventListener("kanji-game-answer",e=>{
 current=e.detail;
 $("playStatus").textContent="";
 $("playAnswer").disabled=!runtime||!voiceReady||busy;

 if($("autoSpeak").checked)play();
});

document.addEventListener("kanji-game-next",()=>{
 current=null;
 generation++;
 $("playAnswer").disabled=true;
 $("playStatus").textContent="";

 try{
  runtime?.WORD_AUDIO_MULTI_VOICE?.stop?.();
 }catch{}
});

async function init(){
 const frame=$("officialVocabRuntime");
 const deadline=Date.now()+120000;

 while(Date.now()<deadline){
  try{
   const win=frame.contentWindow;
   const doc=win?.document;

   if(doc?.readyState==="complete"&&
      typeof win?.WA?.speak==="function"&&
      typeof win?.WORD_AUDIO_MULTI_VOICE?.sync==="function"&&
      typeof win?.WORD_AUDIO_MULTI_VOICE?.loadCatalog==="function"&&
      doc.getElementById("audioEngine")&&
      doc.getElementById("voice")){

    runtime=win;

    $("audioEngine").disabled=false;

    observer=new MutationObserver(refreshVoices);

    observer.observe(
     doc.getElementById("voice"),
     {childList:true,subtree:true}
    );

    await syncEngine();
    return;
   }
  }catch(e){
   $("voiceStatus").textContent=
    "語音介面連接失敗："+String(e.message||e);
   return;
  }

  await sleep(300);
 }

 $("voiceStatus").textContent="正式語音介面載入逾時";
}

init();
})();