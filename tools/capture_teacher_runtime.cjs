#!/usr/bin/env node
'use strict';
const fs=require('node:fs');
const {chromium}=require(process.cwd()+'/node_modules/playwright');
(async()=>{
 const browser=await chromium.launch({headless:true});
 try {
  const page=await browser.newPage({serviceWorkers:'block'});
  const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  const response=await page.goto('http://127.0.0.1:4173/wordlist.html?ledger='+Date.now(),{waitUntil:'domcontentloaded',timeout:30000});
  if(!response||!response.ok())throw Error('wordlist HTTP '+response?.status());
  await page.waitForFunction(()=>Array.isArray(window.WA?.words)&&window.WA.words.length>=32000,null,{timeout:45000});
  await page.waitForTimeout(1000);
  const snapshot=await page.evaluate(()=>{
   const key=w=>String(w.reading)+'|'+String(w.kanji||w.displayWord||w.reading);
   const pack=w=>({key:key(w),id:w.id,reading:w.reading,display:w.kanji||w.displayWord||w.reading,meaning:w.meaning,level:w.level,estimated:w.estimated===true,levelSource:w.levelSource||'',teacherGrade:w.teacherGrade||'',teacherBasis:w.teacherBasis||''});
   return {words:window.WA.words.map(pack),fixups:(window.VOCAB_COMMON_FIXUPS||[]).map(pack),coreCount:window.WA.coreCount,overlay:window.VOCAB_TEACHER_RUNTIME_OVERLAY_META};
  });
  // Audit every approved batch-8 lexical row and every reviewed spelling alias in the real wordlist UI.
  const reviewed=JSON.parse(fs.readFileSync('data/practical_vocab_review_batch8.json','utf8')).items;
  if(reviewed.length!==138||new Set(reviewed.map(x=>x.reading+'|'+x.display)).size!==138)throw Error('unexpected batch 8 review key count');
  const lexical=await page.evaluate(items=>{
   const rows=new Map(window.WA.words.map(w=>[w.reading+'|'+(w.kanji||w.displayWord||w.reading),w]));
   return items.filter(x=>{const w=rows.get(x.reading+'|'+x.display);return !w||w.meaning!==x.meaning||w.level!==x.level||!w.estimated||JSON.stringify(window.WordlistPOS.labels(w))!==JSON.stringify(x.pos);}).map(x=>x.display);
  },reviewed);
  if(lexical.length)throw Error('batch 8 lexical mismatches '+JSON.stringify(lexical));
  await page.evaluate(()=>{document.querySelectorAll('.level input').forEach(x=>x.checked=true);window.WA.available();});
  const aliasRows=reviewed.filter(x=>x.variants.length);
  if(aliasRows.length!==13)throw Error('unexpected batch 8 alias count');
  let aliasCount=0;
  for(const item of aliasRows)for(const alias of item.variants){
   await page.locator('#search').fill(alias);
   const matched=await page.evaluate(x=>(window.WA.listView||[]).filter(w=>w.reading===x.reading&&(w.kanji||w.displayWord||w.reading)===x.display).length,item);
   if(matched!==1)throw Error('alias search failed '+alias+' -> '+item.display+' matches='+matched);
   aliasCount++;
  }
  await page.locator('#search').fill('');
  console.log('BATCH 8 BROWSER LEXICAL PASS',reviewed.length,'ALIAS GROUPS PASS',aliasRows.length,'ALIASES PASS',aliasCount);
  // Batch 9: verify approved exact lexical rows and real browser searches.
  const batch9=JSON.parse(fs.readFileSync('data/practical_vocab_review_batch9.json','utf8')).items;
  const admitted=batch9.filter(x=>x.decision==='approved'), phrases=batch9.filter(x=>x.decision==='phrase_only');
  if(batch9.length!==77||admitted.length!==70||phrases.length!==7||snapshot.words.length<33557)throw Error('batch 9 count or runtime underfill '+snapshot.words.length);
  const problems=await page.evaluate(({admitted,phrases})=>{
   const rows=new Map(window.WA.words.map(w=>[w.reading+'|'+(w.kanji||w.displayWord||w.reading),w]));
   const bad=admitted.filter(x=>{const w=rows.get(x.reading+'|'+x.display);return !w||w.meaning!==x.meaning||w.level!==x.level||!w.estimated||JSON.stringify(window.WordlistPOS.labels(w))!==JSON.stringify(x.pos);}).map(x=>x.display);
   return bad.concat(phrases.filter(x=>rows.has(x.reading+'|'+x.display)).map(x=>'unexpected phrase '+x.display));
  },{admitted,phrases});
  if(problems.length)throw Error('batch 9 lexical problems '+JSON.stringify(problems));
  let alias9=0;
  for(const item of admitted)for(const alias of [...item.variants,...item.otherReadings]){
   await page.locator('#search').fill(alias);
   const n=await page.evaluate(x=>(window.WA.listView||[]).filter(w=>w.reading===x.reading&&(w.kanji||w.displayWord||w.reading)===x.display).length,item);
   if(n!==1)throw Error('batch 9 alias search failed '+alias+' -> '+item.display);
   alias9++;
  }
  await page.locator('#search').fill('');
  console.log('BATCH 9 BROWSER LEXICAL PASS',admitted.length,'PHRASE EXCLUSIONS PASS',phrases.length,'ALIASES PASS',alias9);
  if(errors.length)throw Error('browser errors '+errors.join(' | '));
  if(snapshot.coreCount<10000)throw Error('upstream core underfilled '+snapshot.coreCount);
  const keys=new Set(snapshot.words.map(w=>w.key));
  if(keys.size!==snapshot.words.length)throw Error('duplicate runtime keys');
  if(snapshot.words.some(w=>!w.reading||!w.display||!w.meaning||!/^[N][1-5]$/.test(w.level)||/[\[\]<>]/.test(w.reading+w.display)))throw Error('invalid runtime rows');
  if(snapshot.words.some(w=>w.level==='N1'&&(w.estimated||w.levelSource.includes('estimate'))))throw Error('estimated N1 forbidden');
  fs.writeFileSync(process.argv[2],JSON.stringify(snapshot));
  console.log('CAPTURED ACTUAL RUNTIME',snapshot.words.length,'fixups',snapshot.fixups.length,'core',snapshot.coreCount);
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
