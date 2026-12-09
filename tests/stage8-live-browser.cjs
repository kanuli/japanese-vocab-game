'use strict';
/* Stage 8 production GitHub Pages browser acceptance. Read-only public endpoints. */
const {chromium}=require(process.cwd()+'/node_modules/playwright');
const SITE='https://kanuli.github.io/japanese-vocab-game/';
const path='wordlist.html';
async function getText(url){
 const ctl=new AbortController();const tm=setTimeout(()=>ctl.abort(),30000);
 try{const r=await fetch(url,{cache:'no-store',signal:ctl.signal});if(!r.ok)throw Error('HTTP '+r.status+' '+url);return r.text();}finally{clearTimeout(tm)}
}
async function verify(){
 let latest=null;
 for(let attempt=1;attempt<=12;attempt++){
   try{
     const nonce=Date.now()+'-'+attempt;
     const [html,adv,wordlist,fixup]=await Promise.all([
       getText(SITE+'wordlist.html?stage8='+nonce),
       getText(SITE+'advanced_words.js?stage8='+nonce),
       getText(SITE+'wordlist.js?stage8='+nonce),
       getText(SITE+'data/vocab_common_fixups.js?stage8='+nonce)
     ]);
     for(const s of ['advanced_words.js?v=20261210stage8d1','wordlist.js?v=20261210stage8aliases1'])if(!html.includes(s))throw Error('stale HTML token '+s);
     if(!adv.includes('vocab_common_fixups.js?v=20261210stage8d1'))throw Error('stale advanced_words.js');
     if(!wordlist.includes('"ぜいぬき|税抜":["税抜き"]'))throw Error('stale published spelling aliases');
     if(!fixup.includes('reviewed-practical-20261203-935'))throw Error('stale published fixup');
     console.log('STAGE8_PUBLIC_STATIC=PASS attempt='+attempt);
     latest={html,adv,wordlist,fixup};break;
   }catch(e){console.error('PUBLIC_STATIC_RETRY',attempt,String(e));if(attempt===12)throw e;await new Promise(r=>setTimeout(r,12000));}
 }
 if(!latest)throw Error('no public static files');
 const browser=await chromium.launch({headless:true});
 try{
  const context=await browser.newContext({serviceWorkers:'block'});
  const page=await context.newPage();
  const r=await page.goto(SITE+path+'?stage8='+Date.now(),{waitUntil:'domcontentloaded',timeout:45000});
  if(!r||r.status()>=400)throw Error('browser HTTP '+r?.status());
  await page.waitForFunction(()=>window.WA&&Array.isArray(window.WA.words)&&window.WA.words.length>=33605,null,{timeout:90000});
  const out=await page.evaluate(()=>{
   const words=window.WA.words,form=w=>String(w.kanji||w.displayWord||w.reading);
   const latest=words.filter(w=>/^reviewed-practical-20261203-(?:8(?:8[8-9]|9[0-9])|9(?:[0-2][0-9]|3[0-5]))$/.test(w.id||''));
   const ids=new Set(latest.map(x=>x.id)),keys=new Set(latest.map(w=>w.reading+'|'+form(w)));
   const sample=latest.find(w=>w.reading==='へんしんまち'&&form(w)==='返信待ち');
   return{runtimeCount:words.length,stage8Rows:latest.length,uniqueIds:ids.size,uniqueKeys:keys.size,sample:sample?{reading:sample.reading,display:form(sample),pos:window.WordlistPOS.labels(sample),level:sample.level,meaning:sample.meaning}:null,
     taxCanonical:words.filter(w=>w.reading==='ぜいぬき'&&form(w)==='税抜').length,taxDuplicate:words.filter(w=>w.reading==='ぜいぬき'&&form(w)==='税抜き').length};
  });
  if(out.stage8Rows!==48||out.uniqueIds!==48||out.uniqueKeys!==48||out.taxCanonical!==1||out.taxDuplicate!==0||!out.sample||out.sample.pos.join()!=='名詞')throw Error('runtime gate '+JSON.stringify(out));
  await page.evaluate(()=>{for(const id of ['n1','n2','n3','n4','n5']){const el=document.getElementById(id);if(el&&!el.checked){el.checked=true;el.dispatchEvent(new Event('change',{bubbles:true}));}}});
  const alias=[['子ども向け','子供向け'],['送料込','送料込み'],['支払い明細','支払明細'],['税抜き','税抜'],['返信待ち','返信待ち']];
  for(const [q,canonical] of alias){
    await page.locator('#search').fill(q);
    try{
      await page.waitForFunction(([query,canonical])=>{
        if(document.getElementById('search')?.value!==query)return false;
        const rows=[...document.querySelectorAll('#vocabBody tr')];
        return rows.some(row=>row.querySelector('td.word-cell')?.textContent?.trim()===canonical);
      },[q,canonical],{timeout:12000});
    }catch(e){
      const debug=await page.evaluate(()=>({
        query:document.getElementById('search')?.value,
        summary:document.getElementById('summary')?.textContent,
        viewLength:window.WA?.listView?.length,
        firstViews:(window.WA?.listView||[]).slice(0,5).map(w=>({reading:w.reading,display:w.kanji||w.displayWord})),
        tbody:document.getElementById('vocabBody')?.innerHTML?.slice(0,1200)
      }));
      throw Error('search DOM missing '+canonical+' for '+q+'; '+JSON.stringify(debug)+'; '+String(e));
    }
    console.log('STAGE8_PUBLIC_SEARCH=PASS '+q+' -> '+canonical);
  }
  console.log('STAGE8_PUBLIC_BROWSER=PASS '+JSON.stringify(out));
  console.log('STAGE8_LIVE_RESULT=PASS_TEXT_ONLY_NAS_AUDIO_UNVERIFIED');
 }finally{await browser.close()}
}
verify().catch(e=>{console.error('STAGE8_LIVE_RESULT=BLOCKED',e.stack||String(e));process.exit(1)});
