'use strict';
/* Stage 8C gated STAGING regression. Production vocabulary must remain unchanged.
 * Run: node tests/stage8-compound-review.test.js */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const ROOT=path.join(__dirname,'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(ROOT,p),'utf8'));
const POS=require('../wordlist-pos.js');
const audit=read('data/compound_stage8_coverage_audit_20261210.json');
const review=read('data/compound_stage8_lexical_review_20261210.json');
const previous=read('data/practical_vocab_catalog.json');
const existingCtx={window:{ADVANCED_WORDS:[]}};
vm.runInNewContext(fs.readFileSync(path.join(ROOT,'data/vocab_common_fixups.js'),'utf8'),existingCtx,{filename:'vocab_common_fixups.js'});
const existing=existingCtx.window.VOCAB_COMMON_FIXUPS;
assert(Array.isArray(existing));
const existingKeys=new Set(existing.map(x=>x.reading+'|'+x.displayWord));
const existingIds=new Set(existing.map(x=>x.id));

assert.equal(audit.phase,'STAGE_8A_INDEPENDENT_SOURCE_INVENTORY');
assert.deepEqual(audit.totals,{total:80,exact:23,reading_review:0,missing:57});
assert.equal(audit.groups.length,10);
assert.equal(audit.uniqueInventoryKeys,33547);
assert.equal(review.version,'20261210-stage8c-compound-pos-variants-reviewed-v3');
assert.equal(review.status,'POS_AND_VARIANTS_REVIEWED_STAGING_WITH_EXISTING_ALIAS_REDIRECT');
assert.equal(review.admissionStatus,'DEFERRED_NOT_IN_FIXUPS_NOT_IN_NAS_NOT_IN_LIVE_RUNTIME');
assert.equal(review.items.length,57);
const missing=new Map(audit.groups.flatMap(g=>g.items.filter(x=>x.status==='missing').map(x=>[x.reading+'|'+x.display,{...x,group:g.id}])));
assert.equal(missing.size,57);
const seenKeys=new Set(),seenStageIds=new Set();
const approved=[],phrases=[],existingAliasRows=[];
for(const x of review.items){
  const key=x.reading+'|'+x.display;
  assert(missing.has(key),'not a verified source-inventory gap: '+key);
  assert.equal(x.group,missing.get(key).group);
  assert(!seenKeys.has(key),'duplicate exact lexical key: '+key);seenKeys.add(key);
  assert(!seenStageIds.has(x.id),'duplicate staging id: '+x.id);seenStageIds.add(x.id);
  assert.match(x.reading,/^[ぁ-ゖー]+$/u);
  assert.match(x.level,/^N[2-5]$/);
  assert.equal(x.levelEstimated,true);
  assert(x.meaning&&x.meaning.length>=2);
  assert(Array.isArray(x.verifiedVariants));
  assert(!existingKeys.has(key),'unexpected prior runtime admission: '+key);
  if(x.decision==='approved')approved.push(x);
  else if(x.decision==='phrase_only')phrases.push(x);
  else {assert.equal(x.decision,'alias_existing');existingAliasRows.push(x);}
}
assert.equal(approved.length,48);
assert.equal(existingAliasRows.length,1);
assert.equal(phrases.length,8);
assert.equal(review.posReview.reviewed,57);
assert.equal(review.posReview.newNounCandidates,48);
assert.equal(review.posReview.existingNounAliasRedirects,1);
assert.equal(review.posReview.phraseOnly,8);
console.log('STAGE8_LEXICAL_SCOPE=PASS 57/57 (48 new nouns + 1 old-headword alias + 8 phrases)');

const historicalApproved=new Set(previous.approvedBatch.map(x=>x.id));
assert.equal(previous.approvedBatch.length,887);
assert.equal(existing.filter(x=>/^reviewed-practical-20261203-/.test(x.id)).length,887);
let next=888;
for(const x of approved){
  const expected='reviewed-practical-20261203-'+String(next++).padStart(3,'0');
  assert.equal(x.runtimeProposedId,expected,'future runtime id must be stable');
  assert(!existingIds.has(x.runtimeProposedId),'future id is already taken');
  assert(!historicalApproved.has(x.runtimeProposedId));
  assert.deepEqual(x.pos,['名詞']);
  assert.deepEqual(x.reviewedPOS,['名詞']);
  assert.equal(x.posEvidenceType,'morphology-and-attested-nominal-usage');
  assert(x.usageNote);
  const runtimeFixture={
    id:x.runtimeProposedId,reading:x.reading,kanji:x.display,
    displayWord:x.display,meaning:x.meaning,level:x.level,
    reviewedPOS:x.reviewedPOS,pos:'名詞',estimated:true
  };
  assert.deepEqual(POS.labels(runtimeFixture),['名詞'],'actual wordlist-pos.js POS: '+x.display);
  assert.equal(POS.source(runtimeFixture),'manual','actual POS trust gate: '+x.display);
  assert(!POS.labels(runtimeFixture).some(z=>z.startsWith('動詞')),'do not infer verbs from nominalized constructions');
}
assert.equal(next,936);
assert.deepEqual(review.reviewedRuntimeIdRange,['reviewed-practical-20261203-888','reviewed-practical-20261203-935']);
console.log('STAGE8_REVIEWED_POS=PASS 48/48 via real wordlist-pos.js');
console.log('STAGE8_PROPOSED_ID_GATE=PASS 888-935; 887 historical approvals retained');

for(const x of phrases){
  assert.deepEqual(x.pos,[]);
  assert.deepEqual(x.reviewedPOS,[]);
  assert.equal(x.runtimeProposedId,undefined,'phrase must not be admitted: '+x.display);
  assert.equal(x.verifiedVariants.length,0);
}
assert(phrases.some(x=>x.display==='予約不要'));
assert(phrases.some(x=>x.display==='予約済み'));
console.log('STAGE8_PHRASE_EXCLUSION=PASS 8/8 (not assigned noun/verb POS)');

const expectedAliases=new Map([
  ['子供向け','子ども向け'],
  ['送料込み','送料込'],
  ['支払明細','支払い明細']
]);
const prohibited=new Map([
  ['子供向け','子供用'],
  ['送料込み','送料無料'],
  ['支払明細','支払明細書']
]);
const aliasIndex=new Map();
let aliasCount=0;
for(const x of approved){
  const expected=expectedAliases.get(x.display);
  assert.deepEqual(x.verifiedVariants,expected?[expected]:[],'variant audit: '+x.display);
  assert.deepEqual(x.variantCandidatesForSeparateCheck,expected?[expected]:[]);
  for(const alias of x.verifiedVariants){
    assert(Array.isArray(x.verifiedVariantEvidence)&&x.verifiedVariantEvidence.length>=1);
    assert(x.verifiedVariantEvidence.every(u=>/^https:\/\//.test(u)));
    const key=x.reading+'|'+alias.normalize('NFKC');
    assert(!aliasIndex.has(key),'alias collision: '+key);
    assert(!existingKeys.has(key),'alias conflicts with an existing reviewed-fixup entry: '+key);
    aliasIndex.set(key,x.runtimeProposedId);
    assert.notEqual(alias,x.display);
    aliasCount++;
  }
}
assert.equal(aliasCount,3);
for(const x of approved){
  const candidateKey=x.reading+'|'+x.display;
  assert(!aliasIndex.has(candidateKey),'canonical cannot be a second alias');
  const bad=prohibited.get(x.display);
  if(bad)assert(!aliasIndex.has(x.reading+'|'+bad),'semantic neighbor must not become spelling alias');
}
assert.equal(review.variantReview.verified,4);
assert.equal(review.variantReview.spellingPairsReviewed,4);
assert.equal(review.variantReview.newHeadwordAliases,3);
assert.equal(review.variantReview.existingCanonicalRedirects,1);
assert.equal(review.variantReview.deferred,0);
const tax=existingAliasRows[0];
assert.equal(tax.display,'税抜き');
assert.equal(tax.reading,'ぜいぬき');
assert.deepEqual(tax.pos,['名詞']);
assert.equal(tax.runtimeProposedId,undefined);
assert.deepEqual(tax.aliasOfExisting,{
  display:'税抜',reading:'ぜいぬき',
  runtimeId:'reviewed-practical-20261203-029',pos:['名詞']
});
const realTax=existing.find(x=>x.id===tax.aliasOfExisting.runtimeId);
assert(realTax,'existing tax-headword must be present');
assert.equal(realTax.displayWord,tax.aliasOfExisting.display);
assert.equal(realTax.reading,tax.aliasOfExisting.reading);
assert.deepEqual(POS.labels(realTax),['名詞']);
assert(!approved.some(x=>x.display==='税抜き'));
assert(!aliasIndex.has('ぜいぬき|税抜'),'existing canonical key must never redirect');
assert(!aliasIndex.has('ぜいぬき|税込み'),'semantic opposite must never redirect');
console.log('STAGE8_SPELLING_ALIAS_GATE=PASS 4/4 (3 new-headword aliases + 1 existing 税抜 redirect)');

const currentApprovalIds=new Set(existing.map(x=>x.id));
assert(approved.every(x=>!currentApprovalIds.has(x.runtimeProposedId)));
assert(approved.every(x=>!existingKeys.has(x.reading+'|'+x.display)));
console.log('STAGE8_BASELINE_PRESERVATION=PASS (no Stage 8 additions in production fixups)');
console.log('STAGE8_REGRESSION=PASS (staging only; does not assert NAS/browser deployment)');
