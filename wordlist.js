(function(){'use strict';
var W=window.WA;if(!W)return;var page=1,selectedKana='',view=[],audioBusy=false;
var VOICES={F1:['🌙 沉穩低柔女聲（F1）','F1：沉穩、略低音、平靜而穩定。適合較成熟、低柔的女聲。'],F2:['🌸 明亮活潑女聲（F2）','F2：明亮、愉快、活潑而年輕。適合可愛、角色感較強的女聲。'],F3:['🎙️ 專業播音女聲（F3）','F3：清晰、專業、播音員風格。適合正式或新聞式發音。'],F4:['✨ 清晰自信女聲（F4）','F4：清脆、自信、表達力強。適合有力而清楚的女聲。'],F5:['💕 溫柔療癒女聲（F5）','F5：親切、溫柔、輕聲而舒緩。適合柔和、陪伴感較強的女聲。'],M1:['⚡ 活力自信男聲（M1）','M1：活潑、正面、自信而清晰。適合一般及有活力的男聲。'],M2:['🌑 低沉穩重男聲（M2）','M2：低沉、厚實、冷靜而嚴肅。適合成熟、穩重的男聲。'],M3:['🧭 權威專業男聲（M3）','M3：精緻、權威、自信可信。適合專業演說或正式旁白。'],M4:['🙂 柔和親切男聲（M4）','M4：柔和、中性、年輕而親切。適合教育及輕鬆內容。'],M5:['📖 溫暖舒緩男聲（M5）','M5：溫暖、輕聲、平靜而舒緩。適合故事及放鬆內容。'],random:['🎲 每個單字隨機聲線','每次試聽隨機使用 F1–F5／M1–M5，避免習慣單一聲線。']};
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function hira(s){return String(s||'').replace(/[ァ-ヶ]/g,function(c){return String.fromCharCode(c.charCodeAt(0)-96);}).replace(/[ぁぃぅぇぉゃゅょっ]/g,function(c){return{'ぁ':'あ','ぃ':'い','ぅ':'う','ぇ':'え','ぉ':'お','ゃ':'や','ゅ':'ゆ','ょ':'よ','っ':'つ'}[c]||c;});}
function firstKana(w){var r=hira(w.reading||'').replace(/^[\s・ー]+/,'');return r.charAt(0)||'';}
function engine(){var e=document.getElementById('audioEngine');return e?e.value:'supertonic3';}
W.levels=function(){return ['N1','N2','N3','N4','N5'].filter(function(l){var x=document.getElementById(l.toLowerCase());return x&&x.checked;});};

/* Search normalization + lightweight Japanese deinflection.
   Search may use a changed/conjugated form, while results keep the stored dictionary form. */
function normSearch(s){
  s=String(s==null?'':s);
  try{s=s.normalize('NFKC');}catch(e){}
  return s.toLowerCase().replace(/[ァ-ヶ]/g,function(c){return String.fromCharCode(c.charCodeAt(0)-96);}).replace(/[\s　]+/g,'').replace(/[。．.!！?？、，,]+$/g,'');
}
var I2U={'い':'う','き':'く','ぎ':'ぐ','し':'す','ち':'つ','に':'ぬ','び':'ぶ','み':'む','り':'る'};
var A2U={'わ':'う','か':'く','が':'ぐ','さ':'す','た':'つ','な':'ぬ','ば':'ぶ','ま':'む','ら':'る'};
var E2U={'え':'う','け':'く','げ':'ぐ','せ':'す','て':'つ','ね':'ぬ','べ':'ぶ','め':'む','れ':'る'};
var O2U={'お':'う','こ':'く','ご':'ぐ','そ':'す','と':'つ','の':'ぬ','ぼ':'ぶ','も':'む','ろ':'る'};
function addCandidate(set,queue,s){s=normSearch(s);if(!s||set.has(s)||set.size>=240)return;set.add(s);queue.push(s);}
function fromMasuStem(stem,set,queue){if(!stem)return;addCandidate(set,queue,stem+'る');var last=stem.slice(-1),u=I2U[last];if(u)addCandidate(set,queue,stem.slice(0,-1)+u);if(last==='し')addCandidate(set,queue,stem.slice(0,-1)+'する');if(stem==='き')addCandidate(set,queue,'くる');}
function fromARowStem(stem,set,queue){if(!stem)return;addCandidate(set,queue,stem+'る');var last=stem.slice(-1),u=A2U[last];if(u)addCandidate(set,queue,stem.slice(0,-1)+u);if(last==='し')addCandidate(set,queue,stem.slice(0,-1)+'する');if(stem==='こ')addCandidate(set,queue,'くる');}
function fromERowStem(stem,set,queue){if(!stem)return;addCandidate(set,queue,stem+'る');var last=stem.slice(-1),u=E2U[last];if(u)addCandidate(set,queue,stem.slice(0,-1)+u);}
function fromORowStem(stem,set,queue){if(!stem)return;var last=stem.slice(-1),u=O2U[last];if(u)addCandidate(set,queue,stem.slice(0,-1)+u);}
function replaceEnding(s,end,rep,set,queue){if(s.length>end.length&&s.endsWith(end))addCandidate(set,queue,s.slice(0,-end.length)+rep);}
function deinflectSearch(raw){
  var root=normSearch(raw),set=new Set(),queue=[];addCandidate(set,queue,root);
  for(var qi=0;qi<queue.length&&qi<240;qi++){
    var s=queue[qi],stem,last,u;
    ['ていなかった','でいなかった','ていました','でいました','ていませんでした','でいませんでした','ていません','でいません','ていない','でいない','ています','でいます','ていた','でいた','ている','でいる','てある','である'].forEach(function(end){if(s.endsWith(end)){var lead=end.charAt(0);addCandidate(set,queue,s.slice(0,-end.length)+lead);}});
    ['てしまわなかった','でしまわなかった','てしまわない','でしまわない','てしまいました','でしまいました','てしまった','でしまった','てしまう','でしまう','てしまって','でしまって','ておかなかった','でおかなかった','ておかない','でおかない','ておいた','でおいた','ておいて','でおいて','ておく','でおく','てみなかった','でみなかった','てみない','でみない','てみた','でみた','てみて','でみて','てみる','でみる','てきた','できた','てくる','でくる','ていく','でいく','てください','でください','てくれた','でくれた','てくれる','でくれる','てもらった','でもらった','てもらう','でもらう','てあげた','であげた','てあげる','であげる'].forEach(function(end){if(s.endsWith(end)){var lead=end.charAt(0);addCandidate(set,queue,s.slice(0,-end.length)+lead);}});
    replaceEnding(s,'ちゃった','て',set,queue);replaceEnding(s,'ちゃう','て',set,queue);replaceEnding(s,'ちゃって','て',set,queue);replaceEnding(s,'じゃった','で',set,queue);replaceEnding(s,'じゃう','で',set,queue);replaceEnding(s,'じゃって','で',set,queue);
    replaceEnding(s,'といた','て',set,queue);replaceEnding(s,'といて','て',set,queue);replaceEnding(s,'とく','て',set,queue);replaceEnding(s,'どいた','で',set,queue);replaceEnding(s,'どいて','で',set,queue);replaceEnding(s,'どく','で',set,queue);
    ['なければならなかった','なければならない','なくてはいけなかった','なくてはいけない','ないといけなかった','ないといけない','なくちゃいけない','なくちゃならない'].forEach(function(end){if(s.length>end.length&&s.endsWith(end))addCandidate(set,queue,s.slice(0,-end.length)+'ない');});
    ['ませんでした','ましょう','ました','ません','ます'].forEach(function(end){if(s.length>end.length&&s.endsWith(end))fromMasuStem(s.slice(0,-end.length),set,queue);});
    ['たくなかった','たくない','たかった','たい'].forEach(function(end){if(s.length>end.length&&s.endsWith(end))fromMasuStem(s.slice(0,-end.length),set,queue);});
    ['ながら','やすかった','やすくない','やすい','にくかった','にくくない','にくい','すぎました','すぎた','すぎない','すぎる'].forEach(function(end){if(s.length>end.length&&s.endsWith(end)){stem=s.slice(0,-end.length);fromMasuStem(stem,set,queue);if(end.indexOf('すぎ')===0)addCandidate(set,queue,stem+'い');}});
    ['くなかった','くない','かった','くて','ければ'].forEach(function(end){if(s.length>end.length&&s.endsWith(end))addCandidate(set,queue,s.slice(0,-end.length)+'い');});
    ['ではありませんでした','じゃありませんでした','ではなかった','じゃなかった','ではありません','じゃありません','ではない','じゃない','でした','だった','です','だ'].forEach(function(end){if(s.length>end.length&&s.endsWith(end))addCandidate(set,queue,s.slice(0,-end.length));});
    ['なければ','なくて','なかった','ない'].forEach(function(end){if(s.length>end.length&&s.endsWith(end))fromARowStem(s.slice(0,-end.length),set,queue);});
    if(s.length>2&&s.endsWith('たら'))addCandidate(set,queue,s.slice(0,-1));
    if(s.length>2&&s.endsWith('だら'))addCandidate(set,queue,s.slice(0,-1));
    if(s.length>2&&s.endsWith('れば')){stem=s.slice(0,-2);addCandidate(set,queue,stem+'る');fromERowStem(stem,set,queue);}
    if(s.length>1&&s.endsWith('ば'))fromERowStem(s.slice(0,-1),set,queue);
    if(s.length>2&&s.endsWith('よう')){stem=s.slice(0,-2);addCandidate(set,queue,stem+'る');if(stem==='し')addCandidate(set,queue,'する');if(stem==='こ')addCandidate(set,queue,'くる');}
    if(s.length>1&&s.endsWith('う'))fromORowStem(s.slice(0,-1),set,queue);
    if(s.length>1&&s.endsWith('な'))addCandidate(set,queue,s.slice(0,-1));
    if(s.length>1&&s.endsWith('ろ'))addCandidate(set,queue,s.slice(0,-1)+'る');
    if(s.length>1&&s.endsWith('よ'))addCandidate(set,queue,s.slice(0,-1)+'る');
    if(s==='しろ'||s==='せよ')addCandidate(set,queue,'する');
    if(s==='こい')addCandidate(set,queue,'くる');
    if(s.length>1&&!s.endsWith('れば'))fromERowStem(s,set,queue);
    if(/(いて|いた)$/.test(s))addCandidate(set,queue,s.slice(0,-2)+'く');
    if(/(いで|いだ)$/.test(s))addCandidate(set,queue,s.slice(0,-2)+'ぐ');
    if(/(して|した)$/.test(s)){stem=s.slice(0,-2);addCandidate(set,queue,stem+'す');addCandidate(set,queue,stem+'する');}
    if(/(んで|んだ)$/.test(s)){stem=s.slice(0,-2);['む','ぶ','ぬ'].forEach(function(x){addCandidate(set,queue,stem+x);});}
    if(/(って|った)$/.test(s)){stem=s.slice(0,-2);['う','つ','る','く'].forEach(function(x){addCandidate(set,queue,stem+x);});}
    if(s.length>1&&(s.endsWith('て')||s.endsWith('た')))addCandidate(set,queue,s.slice(0,-1)+'る');
    ['れなかった','れない','れました','れません','れる','れた','れて'].forEach(function(end){if(s.length>end.length&&s.endsWith(end))fromARowStem(s.slice(0,-end.length),set,queue);});
    ['させられなかった','させられない','させられました','させられません','させられる','させられた','させられて'].forEach(function(end){if(s.length>end.length&&s.endsWith(end)){stem=s.slice(0,-end.length);addCandidate(set,queue,stem+'る');addCandidate(set,queue,stem+'する');if(stem==='こ')addCandidate(set,queue,'くる');}});
    ['せられなかった','せられない','せられました','せられません','せられる','せられた','せられて','されなかった','されない','されました','されません','される','された','されて'].forEach(function(end){if(s.length>end.length&&s.endsWith(end))fromARowStem(s.slice(0,-end.length),set,queue);});
    ['させなかった','させない','させました','させません','させる','させた','させて'].forEach(function(end){if(s.length>end.length&&s.endsWith(end)){stem=s.slice(0,-end.length);addCandidate(set,queue,stem+'る');addCandidate(set,queue,stem+'する');if(stem==='こ')addCandidate(set,queue,'くる');}});
    ['せなかった','せない','せました','せません','せる','せた','せて'].forEach(function(end){if(s.length>end.length&&s.endsWith(end))fromARowStem(s.slice(0,-end.length),set,queue);});
    if(s.endsWith('る')&&s.length>1){stem=s.slice(0,-1);last=stem.slice(-1);u=E2U[last];if(u)addCandidate(set,queue,stem.slice(0,-1)+u);}
    if(s.endsWith('できる')&&s.length>3)addCandidate(set,queue,s.slice(0,-3)+'する');
    ['した','して','しない','しなかった','します','しました','しません','しませんでした','しよう','しろ','せよ','される','された','させる','させられる'].forEach(function(x){if(s===x)addCandidate(set,queue,'する');});
    ['きた','きて','きない','きなかった','きます','きました','きません','きませんでした','こよう','こい','こない','こなかった','こさせる','こさせられる','こられる','こられない'].forEach(function(x){if(s===x)addCandidate(set,queue,'くる');});
    ['来た','来て','来ない','来なかった','来ます','来ました','来ません','来ませんでした','来よう','来い','来させる','来させられる','来られる','来られない'].forEach(function(x){if(s===normSearch(x))addCandidate(set,queue,'来る');});
  }
  return Array.from(set);
}
function hasJapanese(s){return /[ぁ-ゖァ-ヺ一-龯々〆ヵヶ]/.test(s);}
// I-adjective adverbial form (～く): exact dictionary-form matching only.
function adverbialQueryMatch(w,q){
  if(!q||q.length<2||!q.endsWith('く')||!window.WordlistPOS||!window.WordlistPOS.labels(w).includes('い形容詞'))return false;
  var base=q.slice(0,-1)+'い';
  return [w.kanji,w.displayWord,w.reading].map(normSearch).some(function(f){return f===base;});
}
// Reviewed spelling aliases: exact reading + written form only, never extra vocabulary rows.
var reviewedSpellingAliases={"もうしこみけんすう|申込件数":["申込み件数","申し込み件数"],"しはらいがく|支払額":["支払い額"],"とらえかた|捉え方":["とらえ方"],"ほめかた|褒め方":["ほめ方"],"しかりかた|叱り方":["しかり方"],"うけとりかた|受け取り方":["受取り方"],"もうしこみきげん|申込期限":["申込み期限","申し込み期限"],"とどけでしょ|届出書":["届け出書"],"うけつけばんごう|受付番号":["受け付け番号"],"といあわせさき|問い合わせ先":["問合せ先","問合わせ先"],"たいしょくてつづき|退職手続き":["退職手続"],"のりかええき|乗換駅":["乗換え駅","乗り換え駅"],"こしょうかしょ|故障箇所":["故障個所"],"たのまれごと|頼まれ事":["頼まれごと"],"こまりごと|困り事":["困りごと"],"なやみごと|悩み事":["悩みごと"],"たのみごと|頼み事":["頼みごと"],"もうしこみさき|申込先":["申込み先","申し込み先"],"のりぐち|乗り口":["乗口","のりくち"],"げっかいひ|月会費":["つきかいひ"],"うけつけがかり|受付係":["受け付け係"],"にもつおきば|荷物置き場":["荷物置場"],"にゅうかいてつづき|入会手続き":["入会手続"],"かいやくてつづき|解約手続き":["解約手続"],"へんこうてつづき|変更手続き":["変更手続"],"こうしんてつづき|更新手続き":["更新手続"],"きゅうがくとどけ|休学届":["休学届け"],"けっせきとどけ|欠席届":["欠席届け"],"こどもむけ|子供向け":["子ども向け"],"そうりょうこみ|送料込み":["送料込"],"しはらいめいさい|支払明細":["支払い明細"],"ぜいぬき|税抜":["税抜き"],"ふりかえ|振替":["振り替え","振替え"],"みつもりていしゅつ|見積提出":["見積り提出","見積もり提出"],"あいみつもり|相見積もり":["相見積り","相見積"],"みつもりゆうこうきげん|見積有効期限":["見積り有効期限","見積もり有効期限"],"げんばたちあい|現場立会い":["現場立ち会い","現場立会"],"みはらいきん|未払金":["未払い金"],"がいさんみつもり|概算見積":["概算見積り","概算見積もり"],"ひきわたししょ|引渡書":["引き渡し書","引渡し書"],"ひきわたし|引き渡し":["引渡し","引渡"],"ふさぎこむ|塞ぎ込む":["ふさぎ込む"],"しぼりだす|絞り出す":["しぼり出す"],"たたきつける|叩き付ける":["たたき付ける"],"かんれんづける|関連付ける":["関連づける"],"こどもっぽい|子供っぽい":["子どもっぽい"],"よみきる|読みきる":["読み切る"],"いいつける|言いつける":["言い付ける"],"いいすぎる|言過ぎる":["言い過ぎる"],"ひきのばす|引き伸ばす":["引き延ばす"],"まえうりけん|前売り券":["前売券"],"てごわい|手ごわい":["手強い"],"おしつける|押し付ける":["押しつける"],"ちかづける|近づける":["近付ける"],"うえつける|植え付ける":["植えつける"],"きずつける|傷つける":["傷付ける"],"いちづける|位置付ける":["位置づける"],"つりさげる|吊り下げる":["つり下げる"],"ふきおとす|拭き落とす":["ふき落とす"],"つめかえ|詰め替え":["詰替え"],"かいかえ|買い替え":["買替え","買い換え"],"はきかえ|履き替え":["履替え"],"すりあわせ|すり合わせ":["擦り合わせ"],"もりあわせ|盛り合わせ":["盛合せ"],"はらいこみ|払い込み":["払込み","払込"],"ほこりっぽい|ほこりっぽい":["埃っぽい"],"ゆるしがたい|許しがたい":["許し難い"],"しんじがたい|信じがたい":["信じ難い"],"たえがたい|耐えがたい":["耐え難い"],"はたらきすぎ|働き過ぎ":["働きすぎ"],"つかいすぎ|使い過ぎ":["使いすぎ"],"やきたて|焼き立て":["焼きたて"],"いいそこねる|言い損ねる":["言いそこねる"],"ききそこねる|聞き損ねる":["聞きそこねる"],"みそこねる|見損ねる":["見そこねる"],"かいそこねる|買い損ねる":["買いそこねる"],"たべそこねる|食べ損ねる":["食べそこねる"],"のりそこねる|乗り損ねる":["乗りそこねる"],"きなれる|着慣れる":["着なれる"],"はきなれる|履き慣れる":["履きなれる"],"よみなれる|読み慣れる":["読みなれる"],"かぜぎみ|風邪気味":["かぜ気味","風邪ぎみ"],"しごとぶり|仕事振り":["仕事ぶり"],"くらしぶり|暮らし振り":["暮らしぶり"],"はたらきぶり|働き振り":["働きぶり"],"おとこぶり|男振り":["男ぶり"],"たきたて|炊き立て":["炊きたて"],"つくりたて|作り立て":["作りたて"],"あげたて|揚げたて":["揚げ立て"],"いれたて|淹れたて":["いれたて"],"とれたて|採れたて":["とれたて"],"うまれたて|生まれたて":["生まれ立て"],"あけっぱなし|開けっぱなし":["開けっ放し"],"だしっぱなし|出しっぱなし":["出しっ放し"],"つけっぱなし|つけっぱなし":["付けっぱなし","つけっ放し","点けっぱなし"],"おきっぱなし|置きっぱなし":["置きっ放し"],"よみかけ|読みかけ":["読み掛け"],"たべかけ|食べかけ":["食べ掛け"],"かきかけ|書きかけ":["書き掛け"],"のみかけ|飲みかけ":["飲み掛け"],"かたどり|型取り":["型どり"],"たらいまわし|たらい回し":["盥回し"],"きまわし|着回し":["着まわし"],"しいれもと|仕入れ元":["仕入元"],"とりけしりょう|取消料":["取り消し料","取消し料"],"くみたてしき|組立式":["組み立て式","組立て式"],"おりたたみしき|折り畳み式":["折りたたみ式","折畳み式"],"すえおきがた|据置型":["据え置き型","据置き型"],"うめこみがた|埋込型":["埋め込み型","埋込み型"],"かべかけがた|壁掛け型":["壁掛型"],"ひごと|日ごと":["日毎"],"ふたつき|蓋付き":["ふた付き","蓋付"],"かぎつき|鍵付き":["鍵付"],"てつづきふよう|手続き不要":["手続不要"],"しはらいもれ|支払い漏れ":["支払漏れ"],"さびどめ|錆止め":["さび止め","錆どめ"],"まわりどめ|回り止め":["回りどめ"],"せきどめ|咳止め":["せき止め"],"ひよけ|日除け":["日よけ"],"あまよけ|雨除け":["雨よけ"],"かぜよけ|風除け":["風よけ"],"やくよけ|厄除け":["厄よけ"],"まよけ|魔除け":["魔よけ"],"よみかえる|読み換える":["読み替える"],"まくしたてる|まくし立てる":["捲し立てる"],"かきたてる|かき立てる":["掻き立てる"],"とりつくろう|取り繕う":["取りつくろう"],"とりはからう|取り計らう":["取りはからう"],"とりにがす|取り逃がす":["取り逃す"],"もうしわたす|申し渡す":["申渡す"]};
function smartMatch(w,q,variants){
  if(adverbialQueryMatch(w,q))return true;
  var aliasKey=String(w.reading||'')+'|'+String(w.kanji||w.displayWord||w.reading||'');
  var aliases=Object.prototype.hasOwnProperty.call(reviewedSpellingAliases,aliasKey)?reviewedSpellingAliases[aliasKey]:[];
  // Include reviewed aliases carried by the vocabulary row.
  aliases=Array.from(new Set(
      aliases.concat(
          Array.isArray(w.aliases)
              ? w.aliases.filter(function(a){
                    return typeof a==='string' && a.trim();
                })
              : []
      )
  ));

  if(q&&aliases.some(function(a){return normSearch(a)===q;}))return true;
  if(!q)return true;
  var jp=[w.kanji,w.displayWord,w.reading].map(normSearch).filter(Boolean),i,j,f,v;
  for(i=0;i<jp.length;i++){
    f=jp[i];
    if(f.indexOf(q)>=0)return true;
    for(j=0;j<variants.length;j++){
      v=variants[j];
      if(v!==q&&f===v)return true;
    }
  }
  return false;
}
function filtered(){var levels=W.levels(),raw=(document.getElementById('search').value||'').trim(),q=normSearch(raw),translit=window.WordlistJapaneseSearch&&WordlistJapaneseSearch.toHiragana(raw),converted=translit?normSearch(translit):q,variants=q?deinflectSearch(q):[],convertedVariants=converted&&converted!==q?deinflectSearch(converted):[],posWanted=(document.getElementById('posFilter')||{}).value||'';var a=(W.words||[]).filter(function(w){if(levels.indexOf(w.level)<0)return false;if(selectedKana&&firstKana(w)!==selectedKana)return false;if(posWanted){var labs=window.WordlistPOS?WordlistPOS.labels(w):['未分類'];if(posWanted==='noun'&&!labs.includes('名詞'))return false;if(posWanted==='adv'&&!labs.includes('副詞'))return false;if(posWanted==='adj-i'&&!labs.some(function(v){return v.indexOf('い形容詞')===0;}))return false;if(posWanted==='adj-na'&&!labs.some(function(v){return v.indexOf('な形容詞')===0;}))return false;if(/^verb[123]$/.test(posWanted)&&!labs.includes('動詞（第'+posWanted.slice(-1)+'類）'))return false;if(posWanted==='pending'&&!labs.some(function(v){return /待核實|未分類/.test(v);})&&!(window.WordlistPOS&&WordlistPOS.source(w)==='unverified'))return false;}if(!q)return true;if(smartMatch(w,q,variants))return true;return converted!==q&&smartMatch(w,converted,convertedVariants);});a.sort(function(a,b){return hira(a.reading||'').localeCompare(hira(b.reading||''),'ja')||String(a.displayWord||a.kanji||'').localeCompare(String(b.displayWord||b.kanji||''),'ja');});return a;}
function setBusy(v){audioBusy=v;document.querySelectorAll('.play-btn').forEach(function(b){b.disabled=v;});var s=document.getElementById('sampleVoice');if(s)s.disabled=v;var voice=document.getElementById('voice');if(voice)voice.disabled=v;var eng=document.getElementById('audioEngine');if(eng)eng.disabled=v;}
function engineLabel(e){return e==='voicevox'?'VOICEVOX':e==='aivis'?'AivisSpeech / Style-Bert-VITS':e==='device'?'裝置 Japanese voice':'Supertonic 3';}
function actualPlaybackStatus(name,used,requestedEngine,requestedVoice){
  if(!used||used.playbackFailure)return '⚠️ 語音暫時無法播放：'+name;
  var actual=String(used.engine||''),key=String(used.key||'');
  if(!actual||!key)return '⚠️ 播放來源未能確認：'+name;
  var detail=engineLabel(actual)+'｜'+key;
  if(actual!==requestedEngine||(requestedEngine!=='device'&&requestedVoice&&requestedVoice!=='random'&&key!==requestedVoice)){
    return '⚠️ 已改用備援：'+name+'｜'+detail+'（原選：'+engineLabel(requestedEngine)+'｜'+requestedVoice+'）';
  }
  return '✅ 已播放：'+name+'｜'+detail;
}
async function speakWord(w){if(audioBusy)return;setBusy(true);var status=document.getElementById('audioStatus'),name=w.kanji||w.displayWord||w.reading;status.textContent='🔊 正在播放：'+name+'（'+w.reading+'）';try{if(!W.speak){status.textContent='⚠️ 多聲線模組尚未載入。';return;}var requestedEngine=engine(),requestedVoice=String(document.getElementById('voice').value||'');var used=await W.speak(w.reading,w);status.textContent=actualPlaybackStatus(name,used,requestedEngine,requestedVoice);}catch(e){status.textContent='⚠️ 播放失敗：'+(e&&e.message?e.message:String(e));}finally{setBusy(false);}}
function render(){view=filtered();W.listView=view;var size=Number(document.getElementById('pageSize').value)||50,pages=Math.max(1,Math.ceil(view.length/size));page=Math.max(1,Math.min(page,pages));var start=(page-1)*size,items=view.slice(start,start+size),levels=W.levels();var filterText=selectedKana?'｜「'+selectedKana+'」開頭':'';document.getElementById('summary').textContent=(levels.length?levels.join(' + '):'未選擇等級')+filterText+'｜找到 '+view.length.toLocaleString()+' 個單字';document.getElementById('pageInfo').textContent=page+' / '+pages;document.getElementById('prevPage').disabled=page<=1;document.getElementById('nextPage').disabled=page>=pages;var body=document.getElementById('vocabBody');if(!items.length){body.innerHTML='<tr><td colspan="6" class="empty">沒有符合目前等級／五十音／搜尋條件的單字。</td></tr>';return;}body.innerHTML=items.map(function(w,i){var written=w.kanji||w.displayWord||w.reading;var query=normSearch(document.getElementById('search').value),convertedQuery=window.WordlistJapaneseSearch&&normSearch(window.WordlistJapaneseSearch.toHiragana(query));var adverbial=adverbialQueryMatch(w,query)||adverbialQueryMatch(w,convertedQuery);return '<tr><td class="play-cell"><button type="button" class="btn play-btn" data-i="'+(start+i)+'">▶ 聽</button>'+(window.WordlistConjugation&&(!window.WordlistPOS||!WordlistPOS.labels(w).includes('名詞')||WordlistPOS.labels(w).some(function(label){return /^動詞（|^い形容詞|^な形容詞/.test(label);}))&&WordlistConjugation.canConjugate(w)?'<button type="button" class="btn conj-btn" data-i="'+(start+i)+'" aria-haspopup="dialog">活用</button>':'')+'</td><td class="word-cell">'+esc(written)+'</td><td class="reading-cell">'+esc(w.reading)+'</td><td class="pos-cell">'+(window.WordlistPOS?WordlistPOS.labels(w).map(function(label){return '<span class="pos-tag">'+esc(label)+'</span>';}).join('')+(WordlistPOS.source(w)==='unverified'?'<span class="pos-tag pos-pending">詞性待核實</span>':''):'<span class="pos-tag">未分類</span>')+(adverbial?'<span class="pos-tag">～く：副詞用法</span>':'')+'</td><td class="meaning-cell">'+esc(w.meaning)+'</td><td class="level-cell">'+esc(w.level+(w.estimated?' 推定':''))+'</td></tr>';}).join('');body.querySelectorAll('.play-btn').forEach(function(b){b.onclick=function(){var w=view[Number(b.dataset.i)];if(w)speakWord(w);};});body.querySelectorAll('.conj-btn').forEach(function(b){b.onclick=function(ev){ev.preventDefault();ev.stopPropagation();var w=view[Number(b.dataset.i)];if(w&&window.WordlistConjugation)WordlistConjugation.open(w,b);};});}
W.available=function(){page=1;render();};
var voice=document.getElementById('voice');voice.innerHTML=Object.keys(VOICES).map(function(k){return '<option value="'+k+'"'+(k==='F3'?' selected':'')+'>'+VOICES[k][0]+'</option>';}).join('');function voiceDesc(){document.getElementById('voiceDesc').textContent=(VOICES[voice.value]||VOICES.F3)[1];}voice.onchange=voiceDesc;voiceDesc();
document.getElementById('sampleVoice').onclick=async function(){if(audioBusy)return;setBusy(true);var st=document.getElementById('voiceStatus');try{var sample=(W.words||[]).find(function(w){return w.reading==='ありがとう';})||(W.words||[])[0];if(!sample)throw new Error('單字資料尚未載入');st.textContent='正在準備 '+engineLabel(engine())+' 試聽…';var used=await W.speak(sample.reading,sample);st.textContent=used?'✅ 試聽完成：'+engineLabel(engine())+'｜'+sample.reading:'⚠️ 試聽暫時無法播放。';}catch(e){st.textContent='⚠️ 試聽失敗：'+(e&&e.message?e.message:String(e));}finally{setBusy(false);}};
document.querySelectorAll('.level input').forEach(function(x){x.onchange=W.available;});document.querySelectorAll('.preset').forEach(function(b){b.onclick=function(){var a=b.dataset.l.split(',');document.querySelectorAll('.level input').forEach(function(x){x.checked=a.indexOf(x.value)>=0;});W.available();};});document.querySelectorAll('.kana-btn').forEach(function(b){b.onclick=function(){selectedKana=b.dataset.k||'';document.querySelectorAll('.kana-btn').forEach(function(x){x.classList.toggle('active',x===b);});page=1;render();};});document.getElementById('search').oninput=function(){page=1;render();};document.getElementById('posFilter').onchange=function(){page=1;render();};document.getElementById('pageSize').onchange=function(){page=1;render();};document.getElementById('prevPage').onclick=function(){if(page>1&&!audioBusy){page--;render();document.querySelector('.table-wrap').scrollIntoView({behavior:'smooth',block:'start'});}};document.getElementById('nextPage').onclick=function(){var size=Number(document.getElementById('pageSize').value)||50,pages=Math.max(1,Math.ceil(view.length/size));if(page<pages&&!audioBusy){page++;render();document.querySelector('.table-wrap').scrollIntoView({behavior:'smooth',block:'start'});}};render();W.loadData();})();