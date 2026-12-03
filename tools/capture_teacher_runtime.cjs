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
