/* Regression: 50 hand-reviewed JMdict common-vocabulary candidates are retained
 * across core/advanced merge, with exact entry IDs, usable readings and POS.
 * This file is deterministic and does not need browser/network access. */
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const admission=JSON.parse(fs.readFileSync('data/reviewed_common_admission_20261017.json','utf8'));
assert.equal(admission.version,'20261017-approved-common-admission-v1');
const expectedIds=admission.items.map(x=>x.entryId);
const expected=new Set(expectedIds);
assert.equal(expected.size,50,'must have exactly 50 unique JMdict entry IDs');
const ctx={window:{ADVANCED_WORDS:[]}};

// Synthetic core identities required by Stage 45-50 alias validators.
// These fixtures are test-only, not runtime vocabulary evidence.
const aliasFixtures = [
  {
    "id": "bundle-13013",
    "word": "突きつける",
    "kanji": "突きつける",
    "displayWord": "突きつける",
    "reading": "つきつける",
    "aliases": []
  },
  {
    "id": "bundle-10212",
    "word": "働きかける",
    "kanji": "働きかける",
    "displayWord": "働きかける",
    "reading": "はたらきかける",
    "aliases": []
  },
  {
    "id": "c-0bfc3198-2ed7-11ef-a183-99ad05e145f0",
    "word": "呼びかける",
    "kanji": "呼びかける",
    "displayWord": "呼びかける",
    "reading": "よびかける",
    "aliases": []
  },
  {
    "id": "c-0cbd72ea-2ed7-11ef-a183-99ad05e145f0",
    "word": "語りかける",
    "kanji": "語りかける",
    "displayWord": "語りかける",
    "reading": "かたりかける",
    "aliases": []
  },
  {
    "id": "bundle-6800",
    "word": "勝ち越す",
    "kanji": "勝ち越す",
    "displayWord": "勝ち越す",
    "reading": "かちこす",
    "aliases": []
  },
  {
    "id": "bundle-3449",
    "word": "受け渡し",
    "kanji": "受け渡し",
    "displayWord": "受け渡し",
    "reading": "うけわたし",
    "aliases": []
  },
  {
    "id": "c-0bfb77bc-2ed7-11ef-a183-99ad05e145f0",
    "word": "見回る",
    "kanji": "見回る",
    "displayWord": "見回る",
    "reading": "みまわる",
    "aliases": []
  },
  {
    "id": "c-890f19c0-4e79-11f1-beee-f9338ab5b368",
    "word": "擦り抜ける",
    "kanji": "擦り抜ける",
    "displayWord": "擦り抜ける",
    "reading": "すりぬける",
    "aliases": []
  },
  {
    "id": "c-0c33485e-2ed7-11ef-a183-99ad05e145f0",
    "word": "勝ち抜く",
    "kanji": "勝ち抜く",
    "displayWord": "勝ち抜く",
    "reading": "かちぬく",
    "aliases": []
  },
  {
    "id": "c-0cc5cbde-2ed7-11ef-a183-99ad05e145f0",
    "word": "思い詰める",
    "kanji": "思い詰める",
    "displayWord": "思い詰める",
    "reading": "おもいつめる",
    "aliases": []
  },
  {
    "id": "c-6cdb66b2-b061-11ef-b775-e7560ea47657",
    "word": "張り詰める",
    "kanji": "張り詰める",
    "displayWord": "張り詰める",
    "reading": "はりつめる",
    "aliases": []
  },
  {
    "id": "bundle-13973",
    "word": "切り詰める",
    "kanji": "切り詰める",
    "displayWord": "切り詰める",
    "reading": "きりつめる",
    "aliases": []
  },
  {
    "id": "bundle-14410",
    "word": "張り合わせる",
    "kanji": "張り合わせる",
    "displayWord": "張り合わせる",
    "reading": "はりあわせる",
    "aliases": []
  },
  {
    "id": "c-f58e4ae8-4b5f-11f1-a630-0ddc817ad47e",
    "word": "締めつける",
    "kanji": "締めつける",
    "displayWord": "締めつける",
    "reading": "しめつける",
    "aliases": []
  },
  {
    "id": "bundle-15962",
    "word": "読みきる",
    "kanji": "読みきる",
    "displayWord": "読みきる",
    "reading": "よみきる",
    "aliases": []
  }
];
function withAliasFixtures(rows) {
  return [...rows, ...aliasFixtures.map(w=>({...w,aliases:[]}))];
}

vm.runInNewContext(fs.readFileSync('data/vocab_common_fixups.js','utf8'),ctx);
const words=ctx.window.VOCAB_COMMON_FIXUPS;
const reviewed=words.filter(w=>String(w.id).startsWith('reviewed-common-20261017-'));
assert.equal(reviewed.length,50,'all 50 reviewed terms must be published');
assert.equal(new Set(reviewed.map(w=>w.entryId)).size,50);
assert.deepEqual(new Set(reviewed.map(w=>w.entryId)),expected,'only the approved 50 candidate entry IDs may be published');
assert.equal(new Set(reviewed.map(w=>w.reading+'|'+w.displayWord)).size,50,'new entries cannot duplicate exact word forms');
for(const w of reviewed){
  assert.match(w.reading,/^[ぁ-ゖァ-ヺー]+$/);
  assert.match(w.level,/^N[2-4]$/,'learning level should be an N2-N4 estimate');
  assert.equal(w.estimated,true,w.displayWord+' not marked estimated');
  assert.equal(w.levelSource,'supplement-estimate-not-official');
  assert.ok(w.meaning&&w.meaning.length>=2);
  assert.ok(w.category);
  assert.ok(Array.isArray(w.reviewedPOS)&&w.reviewedPOS.length>0);
  assert.equal(w.id,'reviewed-common-20261017-'+w.entryId);
}
assert.ok(!reviewed.some(w=>w.meaning.includes('丘位元')||w.displayWord==='刳い'||w.displayWord==='塩っぱい'||w.displayWord==='滅茶'));
const POS=require('../wordlist-pos.js');
for(const w of reviewed){
  assert.deepEqual(POS.labels(w),Array.from(w.reviewedPOS),w.displayWord+' POS mismatch');
  assert.equal(POS.source(w),'manual',w.displayWord+' review origin lost');
}
function find(k){return reviewed.find(w=>w.displayWord===k);}
for(const v of ['やらかす','バグる','ミスる','ビビる'])assert.deepEqual(POS.labels(find(v)),['動詞（第1類）']);
for(const v of ['ダサい','しょっぱい','キモい','えぐい','うざい','むずい'])assert.deepEqual(POS.labels(find(v)),['い形容詞']);
assert.deepEqual(POS.labels(find('めっちゃ')),['副詞']);
assert.deepEqual(POS.labels(find('めちゃ')),['名詞','な形容詞','副詞']);
const baseline=[{reading:'てんじんさま',kanji:'天神様',displayWord:'天神様',meaning:'OLD',level:'N1'},...reviewed.slice(0,2)];
const merged=ctx.window.applyVocabCommonFixups(withAliasFixtures(baseline));
assert.equal(merged.filter(w=>w.reading==='てんじんさま'&&w.kanji==='天神様').length,1);
assert.equal(merged.find(w=>w.reading==='てんじんさま').level,'N3');
assert.equal(new Set(merged.map(w=>w.reading+'|'+(w.kanji||w.displayWord||w.reading))).size,merged.length);
console.log('REVIEWED COMMON VOCAB PASS: 50 exact source IDs, reviewed POS, estimated JLPT, merge dedup');

// 得る dual-reading correction: retain identity/evidence, exact readings and modern conjugation.
const eruRows=ctx.window.applyVocabCommonFixups(withAliasFixtures([{id:'existing-uru',reading:'うる',kanji:'得る',level:'N1',estimated:false,pos:'動1',meaning:'OLD',audio:'preserve'}])).filter(w=>w.kanji==='得る');
assert.equal(eruRows.length,2);
assert.deepEqual(new Set(eruRows.map(w=>w.reading)),new Set(['える','うる']));
const oldUru=eruRows.find(w=>w.reading==='うる');
assert.equal(oldUru.id,'existing-uru');assert.equal(oldUru.level,'N1');assert.equal(oldUru.audio,'preserve');assert.equal(oldUru.estimated,false);
const Conj=require('../wordlist-conjugation.js');
for(const w of eruRows){
  assert.deepEqual(POS.labels(w),['動詞（第2類）']);assert.equal(POS.source(w),'manual');
  const forms=Object.fromEntries(Conj.conjugate({...w,pos:'動1'}).forms.map(f=>[f.id,f.reading]));
  assert.equal(forms.dict,w.reading);assert.equal(forms.masu,'えます');assert.equal(forms.nai,'えない');assert.equal(forms.ta,'えた');assert.equal(forms.te,'えて');assert.equal(forms.ba,'えれば');assert.equal(forms.prohibitive,'えるな');
}
console.log('得る dual-reading regression PASS');

// P3 final review regression: all source IDs decided, unique lexical keys, POS and merged senses.
const p3=JSON.parse(fs.readFileSync('data/reviewed_common_admission_20261203.json','utf8'));
assert.equal(p3.items.length,119);assert.equal(new Set(p3.items.map(x=>x.entryId)).size,119);
const p3rows=words.filter(w=>String(w.id).startsWith('reviewed-common-20261203-'));
assert.equal(p3rows.length,p3.counts.admitted);
for(const item of p3.items){
 if(item.decision==='excluded'){assert.ok(item.reason);continue;}
 const w=words.find(w=>w.reading===item.runtimeReading&&w.displayWord===item.runtimeDisplay);
 assert.ok(w,'missing P3 runtime row: '+item.display);
 assert.ok(w.entryId===item.entryId||Array.from(w.entryIds||[]).includes(item.entryId));
 if(item.decision==='admitted'){assert.equal(w.estimated,true);assert.notEqual(w.level,'N1');assert.deepEqual(POS.labels(w),Array.from(w.reviewedPOS));assert.equal(POS.source(w),'manual');}
}
assert.equal(new Set(words.map(w=>w.reading+'|'+(w.kanji||w.displayWord))).size,words.length);
assert.ok(p3rows.find(w=>w.displayWord==='パー').meaning.includes('標準桿'));
assert.ok(p3rows.find(w=>w.displayWord==='ラム').meaning.includes('蘭姆酒'));
console.log('P3 119 candidate adjudication PASS');


// Verify alias updates and strict identity rejection.
const expectedAliasUpdates = [
  {
    "id": "bundle-13013",
    "word": "突きつける",
    "reading": "つきつける",
    "aliases": [
      "突き付ける"
    ]
  },
  {
    "id": "bundle-10212",
    "word": "働きかける",
    "reading": "はたらきかける",
    "aliases": [
      "働き掛ける"
    ]
  },
  {
    "id": "c-0bfc3198-2ed7-11ef-a183-99ad05e145f0",
    "word": "呼びかける",
    "reading": "よびかける",
    "aliases": [
      "呼び掛ける"
    ]
  },
  {
    "id": "c-0cbd72ea-2ed7-11ef-a183-99ad05e145f0",
    "word": "語りかける",
    "reading": "かたりかける",
    "aliases": [
      "語り掛ける"
    ]
  },
  {
    "id": "bundle-6800",
    "word": "勝ち越す",
    "reading": "かちこす",
    "aliases": [
      "勝越す"
    ]
  },
  {
    "id": "bundle-3449",
    "word": "受け渡し",
    "reading": "うけわたし",
    "aliases": [
      "受渡し",
      "受渡"
    ]
  },
  {
    "id": "c-0bfb77bc-2ed7-11ef-a183-99ad05e145f0",
    "word": "見回る",
    "reading": "みまわる",
    "aliases": [
      "見廻る"
    ]
  },
  {
    "id": "c-890f19c0-4e79-11f1-beee-f9338ab5b368",
    "word": "擦り抜ける",
    "reading": "すりぬける",
    "aliases": [
      "すり抜ける",
      "摺り抜ける"
    ]
  },
  {
    "id": "c-0c33485e-2ed7-11ef-a183-99ad05e145f0",
    "word": "勝ち抜く",
    "reading": "かちぬく",
    "aliases": [
      "勝抜く"
    ]
  },
  {
    "id": "c-0cc5cbde-2ed7-11ef-a183-99ad05e145f0",
    "word": "思い詰める",
    "reading": "おもいつめる",
    "aliases": [
      "思いつめる"
    ]
  },
  {
    "id": "c-6cdb66b2-b061-11ef-b775-e7560ea47657",
    "word": "張り詰める",
    "reading": "はりつめる",
    "aliases": [
      "張りつめる"
    ]
  },
  {
    "id": "bundle-13973",
    "word": "切り詰める",
    "reading": "きりつめる",
    "aliases": [
      "切りつめる",
      "切詰める"
    ]
  },
  {
    "id": "bundle-14410",
    "word": "張り合わせる",
    "reading": "はりあわせる",
    "aliases": [
      "貼り合わせる"
    ]
  },
  {
    "id": "c-f58e4ae8-4b5f-11f1-a630-0ddc817ad47e",
    "word": "締めつける",
    "reading": "しめつける",
    "aliases": [
      "締め付ける",
      "締付ける"
    ]
  },
  {
    "id": "bundle-15962",
    "word": "読みきる",
    "reading": "よみきる",
    "aliases": [
      "読み切る"
    ]
  }
];

const aliasResult = ctx.window.applyVocabCommonFixups(
  withAliasFixtures([])
);

for (const patch of expectedAliasUpdates) {
  const matches = aliasResult.filter(w =>
    w.id === patch.id &&
    w.reading === patch.reading &&
    (w.kanji || w.displayWord || w.word) === patch.word
  );
  assert.equal(matches.length, 1, patch.id);
  for (const alias of patch.aliases) {
    assert.ok(matches[0].aliases.includes(alias), patch.id);
  }
}
console.log('ALIAS_FIXTURE_POSITIVE=PASS');

for (const fixture of aliasFixtures) {
  const missing = withAliasFixtures([]).filter(
    w => w.id !== fixture.id
  );
  assert.throws(
    () => ctx.window.applyVocabCommonFixups(missing),
    /ALIAS_IDENTITY/
  );
}
console.log('ALIAS_MISSING_ID_REJECTED=15/15 PASS');

const wrongIdentity = withAliasFixtures([]);
wrongIdentity[0].id = 'invalid-test-identity';
assert.throws(
  () => ctx.window.applyVocabCommonFixups(wrongIdentity),
  /ALIAS_IDENTITY/
);
console.log('ALIAS_WRONG_ID_REJECTED=PASS');

const duplicateIdentity = withAliasFixtures([]);
duplicateIdentity.push({...duplicateIdentity[0]});
assert.throws(
  () => ctx.window.applyVocabCommonFixups(duplicateIdentity),
  /ALIAS_IDENTITY/
);
console.log('ALIAS_DUPLICATE_ID_REJECTED=PASS');
