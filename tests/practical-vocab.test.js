'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const catalog=JSON.parse(fs.readFileSync('data/practical_vocab_catalog.json','utf8'));
const ctx={window:{ADVANCED_WORDS:[]}};
vm.runInNewContext(fs.readFileSync('data/vocab_common_fixups.js','utf8'),ctx);
const POS=require('../wordlist-pos.js');
const Conj=require('../wordlist-conjugation.js');
const words=ctx.window.VOCAB_COMMON_FIXUPS.filter(w=>/^reviewed-practical-20261203-/.test(w.id));
assert.equal(words.length,catalog.approvedBatch.length);assert.equal(new Set(words.map(w=>w.reading+'|'+w.displayWord)).size,catalog.approvedBatch.length);
for(const item of catalog.approvedBatch){const w=words.find(x=>x.id===item.id);assert.ok(w);assert.equal(w.reading,item.reading);assert.equal(w.displayWord,item.display);assert.equal(w.estimated,true);assert.match(w.reading,/^[ぁ-ゖァ-ヺー・]+$/u);assert.match(w.level,/^N[2-5]$/);assert.ok(w.meaning);assert.equal(POS.source(w),'manual');assert.deepEqual(POS.labels(w),Array.from(w.reviewedPOS));if(w.reviewedPOS.includes('動詞（第3類）')){assert.equal(Conj.classify(w).type,'suru');assert.equal(Conj.classify(w).written,w.displayWord+'する');}}
const merged=ctx.window.applyVocabCommonFixups(ctx.window.applyVocabCommonFixups([]));assert.equal(merged.filter(w=>/^reviewed-practical-20261203-/.test(w.id)).length,catalog.approvedBatch.length);
console.log('Practical vocabulary: approved batch schema, POS, conjugation and merge regressions PASS');

/* 2026-12-08: approved additions and adjective adverbial search. */
for(const [key,meaning] of [['おうぼしゃすう|応募者数','報名人數'],['せっしかた|接し方','待人方式']]){
 const w=words.find(x=>x.reading+'|'+x.displayWord===key);
 assert.ok(w&&w.meaning.includes(meaning));assert.deepEqual(POS.labels(w),['名詞']);
}
const searchSource=fs.readFileSync('wordlist.js','utf8');
const searchStart=searchSource.indexOf('function normSearch('),searchEnd=searchSource.indexOf('function filtered()',searchStart);
assert.ok(searchStart>=0&&searchEnd>searchStart);
const searchCtx={window:{WordlistPOS:{labels:w=>w.labels||[]}}};
vm.runInNewContext(searchSource.slice(searchStart,searchEnd),searchCtx);
for(const [display,reading,form,kana] of [
 ['深い','ふかい','深く','ふかく'],['早い','はやい','早く','はやく'],
 ['高い','たかい','高く','たかく'],['強い','つよい','強く','つよく'],
 ['詳しい','くわしい','詳しく','くわしく'],['美しい','うつくしい','美しく','うつくしく']]){
 const w={kanji:display,reading,labels:['い形容詞']};
 for(const q of [form,kana]){assert.equal(searchCtx.adverbialQueryMatch(w,q),true);assert.equal(searchCtx.smartMatch(w,q,searchCtx.deinflectSearch(q)),true);}
 assert.equal(searchCtx.adverbialQueryMatch({...w,labels:['名詞']},form),false);
 assert.equal(searchCtx.adverbialQueryMatch(w,'別'+form),false);
}
assert.equal(searchCtx.adverbialQueryMatch({kanji:'書く',reading:'かく',labels:['動詞（第1類）']},'書く'),false);
assert.equal(searchCtx.smartMatch({kanji:'書く',reading:'かく',labels:['動詞（第1類）']},'書く',[]),true);
assert.equal(searchCtx.adverbialQueryMatch({kanji:'深い',reading:'ふかい',labels:['い形容詞']},'深くて'),false);
assert.ok(!words.some(w=>w.displayWord==='深く'),'adverbial form must not duplicate a lemma');
console.log('December 8 gap additions and exact POS-gated adverbial search regressions PASS');

// 2026-12-08: twelve additional exact practical compounds.
for(const x of [{"id":"reviewed-practical-20261203-668","display":"採用人数","reading":"さいようにんずう","level":"N2","meaning":"錄用人數；聘用人數"},{"id":"reviewed-practical-20261203-669","display":"募集人数","reading":"ぼしゅうにんずう","level":"N2","meaning":"招募名額；募集人數"},{"id":"reviewed-practical-20261203-670","display":"参加者数","reading":"さんかしゃすう","level":"N3","meaning":"參加者人數"},{"id":"reviewed-practical-20261203-671","display":"受験者数","reading":"じゅけんしゃすう","level":"N2","meaning":"應考人數；考生人數"},{"id":"reviewed-practical-20261203-672","display":"合格者数","reading":"ごうかくしゃすう","level":"N3","meaning":"合格人數；通過考試的人數"},{"id":"reviewed-practical-20261203-673","display":"利用者数","reading":"りようしゃすう","level":"N3","meaning":"使用者人數；服務使用人數"},{"id":"reviewed-practical-20261203-674","display":"来場者数","reading":"らいじょうしゃすう","level":"N2","meaning":"到場人數；入場人數"},{"id":"reviewed-practical-20261203-675","display":"聞き方","reading":"ききかた","level":"N4","meaning":"聆聽方式；詢問方法"},{"id":"reviewed-practical-20261203-676","display":"伝え方","reading":"つたえかた","level":"N3","meaning":"傳達方法；表達方式"},{"id":"reviewed-practical-20261203-677","display":"教え方","reading":"おしえかた","level":"N4","meaning":"教導方法；教學方式"},{"id":"reviewed-practical-20261203-678","display":"断り方","reading":"ことわりかた","level":"N3","meaning":"拒絕的方法；婉拒方式"},{"id":"reviewed-practical-20261203-679","display":"付き合い方","reading":"つきあいかた","level":"N3","meaning":"交往方式；相處方法；與事物打交道的方式"}]){
 const w=words.find(y=>y.id===x.id);
 assert.ok(w);assert.equal(w.displayWord,x.display);assert.equal(w.reading,x.reading);assert.equal(w.level,x.level);assert.equal(w.meaning,x.meaning);assert.deepEqual(POS.labels(w),['名詞']);
 assert.equal(merged.filter(y=>y.reading===x.reading&&y.displayWord===x.display).length,1);
}
console.log('December 8 twelve compound admission regression PASS');
