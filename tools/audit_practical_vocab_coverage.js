#!/usr/bin/env node
'use strict';
// Deterministic source-inventory audit. No network and no automatic vocabulary publication.
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const sources=["data/vocab_core_verified.js","data/advanced_vocab.js","advanced_words_curated.js","data/coverage_deferred_manual.js","data/coverage_sourcecheck_manual.js","data/coverage_postreview_manual.js","data/vocab_common_fixups.js"];
function arrayAfter(s, marker){
 const start=s.indexOf(marker);if(start<0)throw Error("missing array marker "+marker);let i=s.indexOf("[",start+marker.length),begin=i,depth=0,quoted=false,escaped=false;if(i<0)throw Error("array missing "+marker);
 for(;i<s.length;i++){const ch=s[i];if(quoted){if(escaped)escaped=false;else if(ch==="\\")escaped=true;else if(ch==='"')quoted=false;}else if(ch==='"')quoted=true;else if(ch==="[")depth++;else if(ch==="]"&&--depth===0)return JSON.parse(s.slice(begin,i+1));}throw Error("unterminated array "+marker);
}
function normReading(s){return String(s||"").normalize("NFKC").replace(/\s+/gu,"").replace(/[\u30a1-\u30f6]/gu,c=>String.fromCharCode(c.charCodeAt(0)-0x60));}
function normDisplay(s){return String(s||"").normalize("NFKC").replace(/([\u3400-\u9fff々〆ヵヶ])\[[ぁ-ゖァ-ヺー・]+\]/gu,"$1").replace(/\s+/gu,"");}
function buildAudit(files,catalog){
 const index=new Map(), forms=new Map(), counts={};
 function add(path,rd,display){const r=normReading(rd),d=normDisplay(display||rd);if(!r||!d)return;const k=r+"|"+d;if(!index.has(k))index.set(k,new Set());index.get(k).add(path);if(!forms.has(d))forms.set(d,new Set());forms.get(d).add(r);counts[path]=(counts[path]||0)+1;}
 const core="data/vocab_core_verified.js",adv="data/advanced_vocab.js",cur="advanced_words_curated.js",fix="data/vocab_common_fixups.js";
 for(const x of arrayAfter(files[core],",T="))add(core,x[0],x[1]);
 for(const x of arrayAfter(files[adv],",T="))add(adv,x[1],x[2]||x[1]);
 for(const x of arrayAfter(files[cur],"window.ADVANCED_WORDS =")){const swapped=/[\u3400-\u9fff々〆ヵヶ]/u.test(x[1])&&/^[ぁ-ゖァ-ヺー・]+$/u.test(x[2]);add(cur,swapped?x[2]:x[1],swapped?x[1]:x[2]||x[1]);}
 for(const p of ["data/coverage_deferred_manual.js","data/coverage_sourcecheck_manual.js","data/coverage_postreview_manual.js"]){for(const x of arrayAfter(files[p],"const R="))add(p,x[1],x[2]);}
 const fixes=[];for(const line of files[fix].split("\n")){const t=line.trim().replace(/,$/,"");if(!/^\{(?:"id"|id:)/.test(t))continue;let x; if(t.startsWith('{"id"'))x=JSON.parse(t);else{const get=k=>t.match(new RegExp("\\b"+k+":'([^']*)'"))?.[1];x={id:get("id"),reading:get("reading"),displayWord:get("displayWord"),kanji:get("kanji")};}if(!x.reading||!x.displayWord)throw Error("unparsed fixup "+(x.id||t.slice(0,50)));fixes.push(x);add(fix,x.reading,x.kanji||x.displayWord);}
 if(counts[core]<10000||counts[adv]<22000)throw Error("source bundle unexpectedly incomplete");
 function classify(x){if(x.disposition==="phrase_only")return {...x,status:"phrase_only"};const r=normReading(x.reading),d=normDisplay(x.display),key=r+"|"+d;if(index.has(key))return {...x,status:"exact",sources:[...index.get(key)]};for(const v of x.variants||[]){const k=r+"|"+normDisplay(v);if(index.has(k))return {...x,status:"variant",matchedVariant:v,sources:[...index.get(k)]};}const other=[...(forms.get(d)||[])];return {...x,status:other.length?"reading_review":"missing",...(other.length?{existingReadings:other}:{})};}
 const groups=catalog.groups.map(g=>{const items=g.items.map(classify);const counts={total:items.length,exact:0,variant:0,reading_review:0,missing:0,phrase_only:0};for(const x of items)counts[x.status]++;return {id:g.id,label:g.label,counts,items};});
 const totals={total:0,exact:0,variant:0,reading_review:0,missing:0,phrase_only:0};for(const g of groups)for(const k of Object.keys(totals))totals[k]+=g.counts[k];
 const unique=new Set(catalog.groups.flatMap(g=>g.items.map(x=>normReading(x.reading)+"|"+normDisplay(x.display))));
 const approved=catalog.approvedBatch.map(x=>{const item=fixes.find(y=>y.id===x.id);const good=item&&item.reading===x.reading&&item.displayWord===x.display&&item.meaning&&/^N[1-5]$/.test(item.level)&&item.estimated===true&&item.levelSource==="supplement-estimate-not-official"&&Array.isArray(item.reviewedPOS)&&item.reviewedPOS.length&&item.reviewedPOS.every(p=>["名詞","副詞","い形容詞","な形容詞","動詞（第1類）","動詞（第2類）","動詞（第3類）"].includes(p));return {id:x.id,display:x.display,pass:!!good};});
 return {version:catalog.version,scope:"Repository source inventory (not live browser, upstream CSV or NAS). Core verified keys plus additive vocabulary source files. NFKC and kana reading normalization; no automatic synonyms; explicit variants only. Audio independent; no auto-publish.",sourceRows:counts,uniqueInventoryKeys:index.size,totals,uniqueCandidateKeys:unique.size,approvedBatch:{expected:catalog.approvedBatch.length,passed:approved.filter(x=>x.pass).length,failed:approved.filter(x=>!x.pass)},groups};
}
const catalog=JSON.parse(fs.readFileSync(path.join(root,'data/practical_vocab_catalog.json'),'utf8'));
const files=Object.fromEntries(sources.map(p=>[p,fs.readFileSync(path.join(root,p),'utf8')]));
const report=buildAudit(files,catalog);
if(report.approvedBatch.passed!==report.approvedBatch.expected)throw Error('Approved practical vocabulary regression: '+JSON.stringify(report.approvedBatch));
if(process.argv.includes('--write'))fs.writeFileSync(path.join(root,'data/practical_vocab_coverage_audit.json'),JSON.stringify(report,null,2)+'\n');
else if(process.argv.includes('--check')){const saved=JSON.parse(fs.readFileSync(path.join(root,'data/practical_vocab_coverage_audit.json'),'utf8'));if(JSON.stringify(report)!==JSON.stringify(saved))throw Error('Coverage report stale; run node tools/audit_practical_vocab_coverage.js --write');}
console.log(JSON.stringify({totals:report.totals,uniqueCandidateKeys:report.uniqueCandidateKeys,approvedBatch:report.approvedBatch,groups:report.groups.map(g=>({id:g.id,...g.counts}))},null,2));
