'use strict';
/* Stage 8D production-source regression; no NAS or audio write. */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const POS=require('../wordlist-pos.js');
const r=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const review=r('data/compound_stage8_lexical_review_20261210.json');
const catalog=r('data/practical_vocab_catalog.json');
const audit=r('data/practical_vocab_coverage_audit.json');
const history=r('data/compound_stage8_coverage_audit_20261210.json');
assert.equal(review.version,'20261210-stage8d-source-admission-v1');
assert.equal(review.admissionStatus,'GITHUB_TEXT_SOURCE_ADMITTED_NAS_NOT_SYNCED');
assert.equal(review.releasePolicy.expectedRuntimeAfterTextAdmission,33605);
assert.equal(review.releasePolicy.expectedNewAudioPairsWhenGenerated,2544);
assert.equal(catalog.approvedBatch.length,935);
assert.equal(catalog.groups.length,66);
assert.equal(audit.approvedBatch.passed,935);
assert.equal(audit.approvedBatch.failed.length,0);
assert.equal(audit.totals.missing,0);
assert.equal(audit.totals.total,1151);
assert.equal(history.totals.missing,57);
const state={window:{ADVANCED_WORDS:[]}};
vm.runInNewContext(fs.readFileSync('data/vocab_common_fixups.js','utf8'),state);
const all=state.window.VOCAB_COMMON_FIXUPS;
const approved=review.items.filter(x=>x.decision==='approved').sort((a,b)=>a.runtimeProposedId.localeCompare(b.runtimeProposedId));
const phrases=review.items.filter(x=>x.decision==='phrase_only');
const existingAlias=review.items.filter(x=>x.decision==='alias_existing');
assert.equal(approved.length,48);
assert.equal(phrases.length,8);
assert.equal(existingAlias.length,1);
assert.equal(all.filter(x=>/^reviewed-practical-20261203-/.test(x.id)).length,935);
const key=x=>x.reading+'|'+(x.kanji||x.displayWord);
const once=state.window.applyVocabCommonFixups([]);
const twice=state.window.applyVocabCommonFixups(once);
assert.equal(once.length,twice.length,'merge idempotence');
assert.equal(new Set(twice.map(key)).size,twice.length,'no exact duplicates in fixups merge');
let next=888;
for(const x of approved){
 const id='reviewed-practical-20261203-'+String(next++).padStart(3,'0');
 assert.equal(x.runtimeProposedId,id);
 const rows=twice.filter(w=>w.id===id);
 assert.equal(rows.length,1,'new id uniqueness: '+id);
 const w=rows[0];
 assert.equal(w.reading,x.reading);assert.equal(w.displayWord,x.display);assert.equal(w.meaning,x.meaning);assert.equal(w.level,x.level);
 assert.equal(w.estimated,true);assert.equal(w.audioStatus,'pending_new_vocab');
 assert.deepEqual(POS.labels(w),['名詞']);assert.equal(POS.source(w),'manual');
 assert(catalog.approvedBatch.some(y=>y.id===id&&y.display===x.display&&y.reading===x.reading));
}
assert.equal(next,936);
assert.equal(all.filter(x=>/^reviewed-practical-20261203-/.test(x.id)&&Number(x.id.slice(-3))<=887).length,887);
for(const x of phrases){assert.equal(twice.filter(w=>key(w)===x.reading+'|'+x.display).length,0,'phrase accidentally admitted: '+x.display);}
assert.equal(all.filter(w=>w.reading==='ぜいぬき'&&w.displayWord==='税抜').length,1);
assert.equal(all.filter(w=>w.reading==='ぜいぬき'&&w.displayWord==='税抜き').length,0);
const wordlist=fs.readFileSync('wordlist.js','utf8');
const start=wordlist.indexOf('function normSearch('),end=wordlist.indexOf('function filtered()',start);
assert(start>=0&&end>start);
const ctx={window:{WordlistPOS:POS}};
vm.runInNewContext(wordlist.slice(start,end),ctx);
const spellings=[
 ['子供向け','こどもむけ','子ども向け'],
 ['送料込み','そうりょうこみ','送料込'],
 ['支払明細','しはらいめいさい','支払い明細'],
 ['税抜','ぜいぬき','税抜き']
];
for(const [display,reading,alias] of spellings){
 const w=twice.find(z=>z.reading===reading&&z.displayWord===display);
 assert(w,'canonical not found: '+display);
 const query=ctx.normSearch(alias);
 assert.equal(ctx.smartMatch(w,query,ctx.deinflectSearch(query)),true,'alias not searchable: '+alias);
 assert(ctx.reviewedSpellingAliases[reading+'|'+display].includes(alias));
 assert.equal(all.filter(z=>z.reading===reading&&z.displayWord===alias).length,0,'alias duplicated as headword: '+alias);
}
for(const [display,reading,bad] of [
 ['送料込み','そうりょうこみ','送料無料'],
 ['税抜','ぜいぬき','税込み'],
 ['子供向け','こどもむけ','子供用']
]){
 const w=twice.find(z=>z.reading===reading&&z.displayWord===display);
 const query=ctx.normSearch(bad);
 assert.equal(ctx.smartMatch(w,query,ctx.deinflectSearch(query)),false,'semantic neighbor must not match: '+bad);
}
const html=fs.readFileSync('wordlist.html','utf8'),adv=fs.readFileSync('advanced_words.js','utf8');
assert(html.includes('advanced_words.js?v=20261210stage8d1'));
assert(html.includes('wordlist.js?v=20261210stage8aliases1'));
assert(adv.includes('vocab_common_fixups.js?v=20261210stage8d1'));
console.log('STAGE8_TEXT_ADMISSION=PASS 48/48');
console.log('STAGE8_POS=PASS 48/48');
console.log('STAGE8_ALIAS_MATCH=PASS 4/4');
console.log('STAGE8_PHRASE_EXCLUSION=PASS 8/8');
console.log('STAGE8_PRIOR_887=PASS');
console.log('STAGE8_INTEGRATION_TEST=PASS_GITHUB_SOURCE (NAS_AUDIO_PENDING)');
