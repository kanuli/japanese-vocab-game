(function(root){
"use strict";

const clean=s=>String(s??"").normalize("NFKC").trim();
const hira=s=>clean(s).replace(/[\u30a1-\u30f6]/g,
 c=>String.fromCharCode(c.charCodeAt(0)-96));
const hasKanji=s=>/[\u3400-\u4dbf\u4e00-\u9fff々]/u.test(s);
const validKana=s=>/^[ぁ-ゖー・ゝゞ]+$/u.test(s);

function shuffle(a){
 a=[...a];
 for(let i=a.length-1;i>0;i--){
  const j=Math.floor(Math.random()*(i+1));
  [a[i],a[j]]=[a[j],a[i]];
 }
 return a;
}

function prepare(rows,reviewedAliases=root.KANJI_GAME_REVIEWED_ALIASES||{}){
 const seen=new Set(),words=[],relations=[];
 for(const raw of rows){
  const written=clean(raw.kanji||raw.displayWord||raw.reading);
  const reading=hira(raw.reading);
  if(!written||!validKana(reading))continue;

  const aliases=Array.isArray(raw.aliases)
   ?raw.aliases.filter(a=>typeof a==="string").map(clean):[];

  const extra=reviewedAliases[
 String(raw.reading||"")+"|"+written
]||reviewedAliases[reading+"|"+written]||[];

const forms=new Set([
 written,
 clean(raw.displayWord),
 ...aliases,
 ...extra.filter(a=>typeof a==="string").map(clean)
]);
  const readings=new Set([reading]);

  for(const a of forms){
   if(validKana(hira(a)))readings.add(hira(a));
  }

  relations.push({forms,readings});

  if(!hasKanji(written)||!raw.meaning||
     !/^N[1-5]$/.test(raw.level))continue;

  const key=reading+"|"+written;
  if(seen.has(key))continue;
  seen.add(key);

  words.push({
   key,written,reading,
   meaning:clean(raw.meaning),
   level:raw.level,
   estimated:!!raw.estimated,
   raw
  });
 }

 const byReading=new Map(),byWritten=new Map();

 function add(map,key,value){
  if(!map.has(key))map.set(key,new Set());
  map.get(key).add(value);
 }

 for(const item of relations){
  for(const f of item.forms){
   if(!hasKanji(f))continue;
   for(const r of item.readings){
    add(byReading,r,f);
    add(byWritten,f,r);
   }
  }
 }

 return {words,byReading,byWritten};
}

function eligible(w,mode,db){
 const set=mode==="rk"
  ?db.byReading.get(w.reading)
  :db.byWritten.get(w.written);
 return !!set&&set.size>=1;
}

function makeChoices(w,mode,pool,db){
 const answer=mode==="rk"?w.written:w.reading;
 const blocked=mode==="rk"
  ?db.byReading.get(w.reading)
  :db.byWritten.get(w.written);

 const candidates=shuffle(pool).filter(x=>{
  const value=mode==="rk"?x.written:x.reading;
  return value!==answer&&!blocked?.has(value);
 });

 candidates.sort((a,b)=>{
  const rank=x=>
   (x.level===w.level?10:0)+
   (x.raw.pos&&x.raw.pos===w.raw.pos?5:0)-
   Math.abs(x.reading.length-w.reading.length);
  return rank(b)-rank(a);
 });

 const choices=new Set([answer]);
 for(const x of candidates){
  choices.add(mode==="rk"?x.written:x.reading);
  if(choices.size===4)break;
 }

 return choices.size===4?shuffle([...choices]):[];
}

const API={prepare,eligible,makeChoices,hira,shuffle};

if(typeof module!=="undefined"&&module.exports){
 module.exports=API;
 return;
}

const $=id=>document.getElementById(id);
let db=null,game=null;
let wrong=new Set();

try{
 wrong=new Set(JSON.parse(
  localStorage.getItem("jpkanji_wrong_v1")||"[]"
 ));
}catch{}

function saveWrong(){
 try{
  localStorage.setItem("jpkanji_wrong_v1",
   JSON.stringify([...wrong]));
 }catch{}
}

function selectedPool(){
 if(!db)return [];
 const levels=new Set(
  [...document.querySelectorAll(".levels input:checked")]
  .map(x=>x.value)
 );
 return db.words.filter(w=>levels.has(w.level));
}

function questionPool(pool){
 const direction=$("direction").value;
 const wrongOnly=$("practice").value==="wrong";

 return pool.filter(w=>{
  if(wrongOnly&&!wrong.has(w.key))return false;
  if(direction==="mixed"){
   return eligible(w,"rk",db)||eligible(w,"kr",db);
  }
  return eligible(w,direction,db);
 });
}

function update(){
 if(!db)return;
 const pool=selectedPool(),questions=questionPool(pool);
 const enough=
  new Set(pool.map(w=>w.written)).size>=4&&
  new Set(pool.map(w=>w.reading)).size>=4;

 $("availability").textContent=
  "可用題目："+questions.length.toLocaleString()+
  "；歷史錯題："+wrong.size;

 $("start").disabled=!enough||!questions.length;
}

function show(id){
 for(const name of ["setup","quiz","summary"]){
  $(name).hidden=name!==id;
 }
}

function start(retry){
 const pool=selectedPool();
 const questions=retry||questionPool(pool);
 if(!questions.length)return;

 const limit=retry?questions.length:Number($("count").value);

 game={
  pool,questions,order:shuffle(questions),
  limit,history:[],score:0,streak:0,
  historyId:"kanji-"+Date.now()+"-"+Math.random().toString(36).slice(2,10),
   historyCreatedAt:new Date().toISOString(),
   historyStartedAt:Date.now(),
   historyLevels:[...document.querySelectorAll(".levels input:checked")].map(x=>x.value),
   historyPractice:retry?"wrong":$("practice").value,
   historyPublished:false,
   direction:$("direction").value,
  current:null,answered:false
 };
 show("quiz");
 next();
}

function next(){
 if(!game)return;
 if(game.limit&&game.history.length>=game.limit){
  finish();return;
 }

 let current=null;
 for(let i=0;i<game.questions.length;i++){
  if(!game.order.length)game.order=shuffle(game.questions);
  const w=game.order.pop();

  let modes=game.direction==="mixed"
   ?shuffle(["rk","kr"]):[game.direction];

  modes=modes.filter(m=>eligible(w,m,db));

  for(const mode of modes){
   const choices=makeChoices(w,mode,game.pool,db);
   if(choices.length===4){
    current={w,mode,choices,
     answer:mode==="rk"?w.written:w.reading};
    break;
   }
  }
  if(current)break;
 }

 if(!current){
  $("status").textContent="可用的四選一題目不足。";
  finish();return;
 }

 game.current=current;
 game.answered=false;
 $("feedback").hidden=true;

document.dispatchEvent(
 new Event("kanji-game-next")
);
 $("progress").textContent=
  "第 "+(game.history.length+1)+" 題"+
  (game.limit?" / "+game.limit:"");
 $("score").textContent="正確："+game.score;
 $("streak").textContent="連續："+game.streak;

 $("prompt").textContent=current.mode==="rk"
  ?"選擇正確漢字":"選擇正確平假名";

 $("question").textContent=current.mode==="rk"
  ?current.w.reading:current.w.written;

 const alternatives=current.mode==="rk"
  ?db.byReading.get(current.w.reading)
  :db.byWritten.get(current.w.written);

 $("hint").textContent=alternatives?.size>1
  ?"詞義："+current.w.meaning
  :"";
 $("choices").replaceChildren();

 current.choices.forEach((value,i)=>{
  const b=document.createElement("button");
  b.className="choice";
  b.lang="ja";
  b.textContent=String.fromCharCode(65+i)+". "+value;
  b.dataset.answer=value;
  b.onclick=()=>answer(value);
  $("choices").append(b);
 });
}

function answer(value){
 if(!game||game.answered)return;
 game.answered=true;

 const {w,mode,answer:correct}=game.current;
 const ok=value===correct;

 if(ok){
  game.score++;
  game.streak++;
  wrong.delete(w.key);
 }else{
  game.streak=0;
  wrong.add(w.key);
 }

 saveWrong();
 game.history.push({w,mode,value,correct,ok});

 for(const b of $("choices").children){
  b.disabled=true;
  if(b.dataset.answer===correct)b.classList.add("correct");
  else if(b.dataset.answer===value)b.classList.add("wrong");
 }

 $("score").textContent="正確："+game.score;
 $("streak").textContent="連續："+game.streak;
 $("result").textContent=ok?"正確！":"不正確";
 $("answerWord").textContent=w.written;
 $("answerReading").textContent=w.reading;
 $("answerMeaning").textContent=w.meaning;
 $("answerLevel").textContent=w.level+(w.estimated?"（推定）":"");
 $("feedback").hidden=false;

document.dispatchEvent(
 new CustomEvent("kanji-game-answer",{
  detail:{word:w.raw,reading:w.reading}
 })
);
}

function publishHistory(){
 if(!game||game.historyPublished||!game.history.length)return;

 const details=game.history.map(h=>({
  question:h.mode==="rk"?h.w.reading:h.w.written,
  selected:h.value,
  correct:h.correct,
  ok:h.ok,
  level:h.w.level,
  written:h.w.written,
  reading:h.w.reading,
  meaning:h.w.meaning,
  direction:h.mode
 }));

 const result={
  id:game.historyId,
  createdAt:game.historyCreatedAt,
  levels:[...game.historyLevels],
  direction:game.direction,
  practice:game.historyPractice,
  incomplete:game.limit===0||details.length<game.limit,
  durationSec:Math.max(0,Math.round(
   (Date.now()-game.historyStartedAt)/1000
  )),
  details
 };

 game.historyPublished=true;

 document.dispatchEvent(
  new CustomEvent("kanji-game-history",{detail:result})
 );
}
function finish(){
 if(!game)return;
 show("summary");

 const total=game.history.length;
 const rate=total?Math.round(game.score/total*100):0;

 $("finalScore").textContent=
  game.score+" / "+total+"（"+rate+"%）";

 $("review").replaceChildren();

 for(const h of game.history){
  const item=document.createElement("div");
  item.className="review-item";
  item.textContent=
   (h.ok?"✓ ":"✗ ")+h.w.written+
   "（"+h.w.reading+"）｜"+h.w.meaning+
   (h.ok?"":"｜你的答案："+h.value+
    "｜正確答案："+h.correct);
  $("review").append(item);
 }

 $("retry").disabled=!game.history.some(h=>!h.ok);
 publishHistory();
}

$("start").onclick=()=>start();
$("next").onclick=()=>{if(game?.answered)next()};
$("quit").onclick=finish;
$("again").onclick=()=>{game=null;show("setup");update()};

$("retry").onclick=()=>{
 const unique=new Map();
 for(const h of game.history){
  if(!h.ok)unique.set(h.w.key,h.w);
 }
 start([...unique.values()]);
};

$("setup").addEventListener("change",update);

document.addEventListener("keydown",e=>{
 if($("quiz").hidden||!game)return;
 if(e.target.matches("button,input,select"))return;
 if(!game.answered&&/^[1-4]$/.test(e.key)){
  $("choices").children[Number(e.key)-1]?.click();
 }else if(game.answered&&e.key==="Enter"){
  next();
 }
});

async function init(){
 const frame=$("officialVocabRuntime");
 const deadline=Date.now()+120000;

 while(Date.now()<deadline){
  try{
   const win=frame.contentWindow;
   const wa=win?.WA;

   if(win?.document.readyState==="complete"&&
      typeof wa?.buildWords==="function"){

    const remaining=Math.max(1,deadline-Date.now());
    let timer;
    let rows;

    try{
     rows=await Promise.race([
      wa.buildWords(),
      new Promise((_,reject)=>{
       timer=setTimeout(
        ()=>reject(new Error("詞庫載入逾時")),remaining);
      })
     ]);
    }finally{clearTimeout(timer)}

    if(!Array.isArray(rows)||rows.length<1000){
     throw new Error("正式詞庫資料不足");
    }

    db=prepare(rows);

    if(db.words.length<4){
     throw new Error("可用漢字詞不足");
    }

    $("status").textContent=
     "正式詞庫："+rows.length.toLocaleString()+
     " 詞｜漢字詞："+db.words.length.toLocaleString();

    if(!wa.coreCount){
     $("status").textContent+="（核心詞未載入）";
    }

    update();
    return;
   }
  }catch(e){
   $("status").textContent="詞庫載入失敗："+e.message;
   return;
  }

  await new Promise(r=>setTimeout(r,300));
 }

 $("status").textContent="正式詞庫載入逾時，請重新整理。";
}

init();
})(typeof globalThis!=="undefined"?globalThis:this);