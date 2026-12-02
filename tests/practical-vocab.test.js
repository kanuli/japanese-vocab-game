'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const catalog=JSON.parse(fs.readFileSync('data/practical_vocab_catalog.json','utf8'));
const ctx={window:{ADVANCED_WORDS:[]}};
vm.runInNewContext(fs.readFileSync('data/vocab_common_fixups.js','utf8'),ctx);
const POS=require('../wordlist-pos.js');
const Conj=require('../wordlist-conjugation.js');
const words=ctx.window.VOCAB_COMMON_FIXUPS.filter(w=>/^reviewed-practical-20261203-/.test(w.id));
assert.equal(words.length,catalog.approvedBatch.length);assert.equal(new Set(words.map(w=>w.reading+'|'+w.displayWord)).size,catalog.approvedBatch.length);
for(const item of catalog.approvedBatch){const w=words.find(x=>x.id===item.id);assert.ok(w);assert.equal(w.reading,item.reading);assert.equal(w.displayWord,item.display);assert.equal(w.estimated,true);assert.match(w.reading,/^[ぁ-ゖァ-ヺー・]+$/u);assert.match(w.level,/^N[1-5]$/);assert.ok(w.meaning);assert.equal(POS.source(w),'manual');assert.deepEqual(POS.labels(w),Array.from(w.reviewedPOS));if(w.reviewedPOS.includes('動詞（第3類）')){assert.equal(Conj.classify(w).type,'suru');assert.equal(Conj.classify(w).written,w.displayWord+'する');}}
const merged=ctx.window.applyVocabCommonFixups(ctx.window.applyVocabCommonFixups([]));assert.equal(merged.filter(w=>/^reviewed-practical-20261203-/.test(w.id)).length,catalog.approvedBatch.length);
console.log('Practical vocabulary: approved batch schema, POS, conjugation and merge regressions PASS');
