/* Word-list part-of-speech display (evidence-first).
 * Preserve combined dictionary POS; do not assume coarse 'adj' is always な形容詞
 * or that every い／え+る verb is 一段. */
(function(root){
'use strict';
var OVERRIDES={
  'すべて|全て':['名詞','副詞'],
  'すべて|すべて':['名詞','副詞'],
  'たぶん|多分':['副詞'],
  'たぶん|たぶん':['副詞'],
  'もともと|元々':['副詞'],
  'もともと|もともと':['副詞'],
  'すぐ|直ぐ':['副詞'],
  'すぐ|すぐ':['副詞'],
  'いろいろ|色々':['名詞','な形容詞','副詞'],
  'いろいろ|いろいろ':['名詞','な形容詞','副詞'],
  'たくさん|沢山':['名詞','副詞'],
  'たくさん|たくさん':['名詞','副詞'],
  'まっすぐ|真っ直ぐ':['な形容詞','副詞'],
  'まっすぐ|まっすぐ':['な形容詞','副詞'],
  'いっぱい|一杯':['名詞','副詞'],
  'いっぱい|いっぱい':['名詞','副詞'],
  'たいした|大した':['連體詞'],
  'べんきょう|勉強':['名詞','動詞（第3類）'],
  'うんどう|運動':['名詞','動詞（第3類）'],
  'そうじ|掃除':['名詞','動詞（第3類）'],
  'けんきゅう|研究':['名詞','動詞（第3類）'],
  'きれい|綺麗':['な形容詞'],
  'きれい|きれい':['な形容詞'],
  'しずか|静か':['な形容詞'],
  'げんき|元気':['名詞','な形容詞'],
  'べんり|便利':['名詞','な形容詞'],
  'しんせつ|親切':['名詞','な形容詞'],
  'ゆうめい|有名':['な形容詞'],
  'かんたん|簡単':['名詞','な形容詞'],
  'じょうず|上手':['名詞','な形容詞'],
  'へた|下手':['名詞','な形容詞'],
  'すき|好き':['名詞','な形容詞'],
  'きらい|嫌い':['名詞','な形容詞'],
  'だいすき|大好き':['名詞','な形容詞'],
  'だいきらい|大嫌い':['名詞','な形容詞'],
  'あんぜん|安全':['名詞','な形容詞'],
  'きけん|危険':['名詞','な形容詞'],
  'ひつよう|必要':['名詞','な形容詞'],
  'たいせつ|大切':['名詞','な形容詞'],
  'じゆう|自由':['名詞','な形容詞'],
  'じょうぶ|丈夫':['な形容詞'],
  'まじめ|真面目':['名詞','な形容詞'],
  'ていねい|丁寧':['名詞','な形容詞'],
  'ひま|暇':['名詞','な形容詞'],
  'ふしぎ|不思議':['名詞','な形容詞'],
  'にぎやか|賑やか':['な形容詞'],
  'おだやか|穏やか':['な形容詞'],
  'てんじんさま|天神様':['名詞']
};
var VERIFIED_CODES={n:'名詞',pn:'代名詞',v1:'動詞（第1類）',v2:'動詞（第2類）',v3:'動詞（第3類）',i:'い形容詞',na:'な形容詞',adv:'副詞',adnom:'連體詞',conj:'接續詞',prt:'助詞',aux:'助動詞',int:'感動詞',ctr:'助數詞',pref:'接頭詞',suf:'接尾詞',exp:'慣用表現',num:'數詞'};
function authoritative(w){
  var data=root.VOCAB_POS_VERIFIED, key=reading(w)+'|'+written(w);
  if(!data||typeof data.get!=='function'||!data.has(key))return null;
  var codes=data.get(key);
  var result=(Array.isArray(codes)?codes:[]).map(function(c){return VERIFIED_CODES[c];}).filter(Boolean);
  return result.length?result:null;
}
function rawPos(w){return String(w&&(w.pos||w.PoS||w.vocabPoS)||'').trim();}
function written(w){return String(w&&(w.kanji||w.displayWord||w.reading)||'').trim();}
function reading(w){return String(w&&w.reading||'').trim();}
function reviewed(w){
  // Explicitly reviewed supplementary rows preserve multiple grammatical classes.
  // Only trust this field on the versioned in-repository reviewed vocabulary.
  if(!w||!/^(?:reviewed-common-(?:20261017|20261203|20261211|20261212)-[0-9]+|reviewed-practical-20261203-[0-9]{3}|reviewed-stage17-20261213-[0-9]{3}|reviewed-stage18-20261213-[0-9]{3}|reviewed-stage19-20261214-[0-9]{3}|reviewed-stage20-20261214-[0-9]{3}|reviewed-stage22-20261215-[0-9]{3}|reviewed-stage23-20261215-[0-9]{3}|reviewed-stage24-20261215-[0-9]{3}|reviewed-stage25-20261215-[0-9]{3}|reviewed-stage26-20261215-[0-9]{3}|reviewed-stage27-20261215-[0-9]{3}|reviewed-stage28-20261215-[0-9]{3}|reviewed-stage29-20261215-[0-9]{3}|reviewed-stage42-20261218-[0-9]{3})$/.test(String(w.id||''))||!Array.isArray(w.reviewedPOS))return null;
  var allowed=new Set(['名詞','副詞','い形容詞','な形容詞','動詞（第1類）','動詞（第2類）','動詞（第3類）','助數詞','敬語表現']);
  var labels=w.reviewedPOS.filter(function(x){return allowed.has(x);});
  return labels.length&&labels.length===w.reviewedPOS.length?Array.from(new Set(labels)):null;
}
function conjugationGroup(w,p){
  var m=p.match(/動([123])/);
  if(m)return m[1];
  var api=root.WordlistConjugation;
  if(!api||typeof api.classify!=='function')return null;
  var cls=api.classify(w);
  if(!cls)return null;
  if(cls.type==='godan'||cls.type==='iku'||cls.type==='aru'||cls.type==='honorific')return '1';
  if(cls.type==='ichidan')return '2';
  if(cls.type==='suru'||cls.type==='kuru')return '3';
  return null;
}
function adjectiveLabel(w,p){
  if(/(?:adj-i|i-adj|イ形|い形容詞)/i.test(p))return 'い形容詞';
  if(/(?:adj-na|na-adj|ナ形|な形容詞|形容動詞|形動)/i.test(p))return 'な形容詞';
  if(/(?:adj|形容詞|^形$)/i.test(p))return '形容詞（類型待核實）';
  return null;
}
function labels(w){
  if(!w)return ['未分類'];
  // Modern 下一段 with alternate dictionary reading うる; do not accept a coarse upstream 五段 tag.
  if(written(w)==='得る'&&/^(える|うる)$/.test(reading(w)))return ['動詞（第2類）'];
  var fromReviewed=reviewed(w);
  if(fromReviewed)return fromReviewed;
  var fromJMdict=authoritative(w);
  if(fromJMdict)return fromJMdict;
  var r=reading(w),s=written(w),override=OVERRIDES[r+'|'+s];
  if(override)return override.slice();
  var p=rawPos(w),out=[];
  function add(v){if(v&&out.indexOf(v)<0)out.push(v);}
  var tokens=p.replace(/\//g,'／').split(/[・／,;、+＆&\s]+/).filter(Boolean);
  tokens.forEach(function(t){
    if(/^(?:名|名詞|noun|n)$/i.test(t))add('名詞');
    else if(/^(?:副|副詞|adv|adverb)$/i.test(t))add('副詞');
    else if(/^(?:動[123]|動詞|verb|v[123]?)$/i.test(t))add('動詞');
    else if(/^(?:形|形容詞|形動|形容動詞|adj|adjective|adj-i|adj-na|i-adj|na-adj|イ形|ナ形|い形容詞|な形容詞)$/i.test(t))add('形容詞');
    else if(/^(?:conj|接|接續詞|接続詞)$/i.test(t))add('接續詞');
    else if(/^(?:particle|助|助詞)$/i.test(t))add('助詞');
    else if(/^(?:連體詞|連体詞|連體)$/i.test(t))add('連體詞');
    else if(/^(?:感動詞|interjection)$/i.test(t))add('感動詞');
  });
  // Mixed tags (e.g. 名・副・動3) have to survive, never first-match only.
  if(/(?:^|[・／,;、+＆&\s])動[123](?:$|[・／,;、+＆&\s])/.test(p)&&out.indexOf('動詞')<0)add('動詞');
  if(!out.length)return ['未分類'];
  return out.map(function(t){
    if(t==='形容詞')return adjectiveLabel(w,p)||'形容詞（類型待核實）';
    if(t==='動詞'){var g=conjugationGroup(w,p);return g?'動詞（第'+g+'類）':'動詞（組別待核實）';}
    return t;
  }).filter(function(t,i,a){return a.indexOf(t)===i;});
}
var api={labels:labels,rawPos:rawPos,source:function(w){return (written(w)==='得る'&&/^(える|うる)$/.test(reading(w)))?'manual':reviewed(w)?'manual':(authoritative(w)?'JMdict/Tomoshi':(OVERRIDES[reading(w)+'|'+written(w)]?'manual':'unverified'));}};
root.WordlistPOS=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:typeof global!=='undefined'?global:this);
