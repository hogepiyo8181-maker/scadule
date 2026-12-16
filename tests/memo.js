// メモアプリ（memo/）のテスト： node tests/memo.js
// 単体・E2E・回帰・境界値・異常系・スマホ表示（320〜430px）・暗い画面・アクセシビリティ・コントラスト比・ランダム操作
const http=require("http"), fs=require("fs"), path=require("path");
const {chromium}=require("playwright");
const ROOT=path.join(__dirname,"..");
const TYPES={".html":"text/html; charset=utf-8",".js":"text/javascript",".svg":"image/svg+xml",".png":"image/png",".webmanifest":"application/manifest+json",".json":"application/json"};
const SHOTS=process.env.SHOTS||"";
let pass=0, fail=0; const fails=[];
function ok(c,name,info){ if(c) pass++; else { fail++; fails.push(name+(info!==undefined?"  → "+JSON.stringify(info).slice(0,400):"")); } }
function eq(a,b,name){ ok(JSON.stringify(a)===JSON.stringify(b),name,{got:a,want:b}); }
function serve(){ return new Promise(res=>{ const s=http.createServer((q,r)=>{ let p=decodeURIComponent(q.url.split("?")[0]); if(p.endsWith("/")) p+="index.html";
  const f=path.join(ROOT,p); if(!f.startsWith(ROOT)||!fs.existsSync(f)){ r.writeHead(404); r.end(); return; }
  r.writeHead(200,{"content-type":TYPES[path.extname(f)]||"application/octet-stream"}); r.end(fs.readFileSync(f)); }).listen(0,()=>res({s,url:`http://127.0.0.1:${s.address().port}/memo/`})); }); }
async function page(browser,url,{seed,raw,width=390,height=844,scheme="light",reduced,now}={}){
  const ctx=await browser.newContext({viewport:{width,height},hasTouch:true,isMobile:true,locale:"ja-JP",timezoneId:"Asia/Tokyo",colorScheme:scheme,reducedMotion:reduced||"no-preference",acceptDownloads:true});
  if(now) await ctx.addInitScript(`{const T=${+new Date(now)};const D=Date;let off=0;class F extends D{constructor(...a){super(...(a.length?a:[T+off]))}static now(){return T+off}};globalThis.Date=F;globalThis.__adv=ms=>{off+=ms};}`);
  const val=raw!==undefined?raw:seed!==undefined?JSON.stringify(seed):undefined;
  if(val!==undefined) await ctx.addInitScript(`if(!sessionStorage.seeded){sessionStorage.seeded=1;localStorage.setItem("memo-v1",${JSON.stringify(val)});}`);
  const p=await ctx.newPage(); const errs=[];
  p.on("pageerror",e=>errs.push(String(e))); p.on("console",m=>{ if(m.type()==="error") errs.push(m.text()); });
  p.on("dialog",d=>d.accept());
  await p.goto(url); await p.waitForFunction(()=>window.__T); await p.waitForTimeout(120); p.errs=errs; return p;
}
const stored=p=>p.evaluate(()=>JSON.parse(localStorage.getItem("memo-v1")||"null"));
const shot=async(p,name)=>{ if(SHOTS) await p.screenshot({path:path.join(SHOTS,name+".png")}); };

// 見えている文字のコントラスト比（WCAG）
const audit=()=>{
  const parse=s=>{const m=s.match(/rgba?\(([^)]+)\)/); if(!m) return null; const v=m[1].split(/[ ,\/]+/).filter(Boolean).map(Number); return [v[0],v[1],v[2],v[3]===undefined?1:v[3]];};
  const lum=c=>{const a=c.slice(0,3).map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return .2126*a[0]+.7152*a[1]+.0722*a[2];};
  const over=(t,b)=>[0,1,2].map(i=>t[i]*t[3]+b[i]*(1-t[3])).concat(1);
  const bgOf=el=>{const st=[];for(let e=el;e;e=e.parentElement){const c=parse(getComputedStyle(e).backgroundColor);if(c&&c[3]>0){st.push(c);if(c[3]>=1)break;}} let b=[255,255,255,1]; for(let i=st.length-1;i>=0;i--) b=over(st[i],b); return b;};
  const out=[];
  document.querySelectorAll("body *").forEach(el=>{
    if(![...el.childNodes].some(n=>n.nodeType===3&&n.textContent.trim())&&!(el.matches("input,textarea")&&el.value)) return;
    const r=el.getBoundingClientRect(); if(!r.width||!r.height||r.bottom<0||r.top>innerHeight) return;
    if(el.closest("[hidden],.done,[aria-hidden=true]")) return;
    const cs=getComputedStyle(el); let fg=parse(cs.color); const bg=bgOf(el); fg=over(fg,bg);
    const ratio=(Math.max(lum(fg),lum(bg))+.05)/(Math.min(lum(fg),lum(bg))+.05);
    const px=parseFloat(cs.fontSize), large=px>=24||(px>=18.66&&+cs.fontWeight>=700);
    if(ratio<(large?3:4.5)) out.push({t:(el.textContent||el.value).trim().slice(0,12),ratio:+ratio.toFixed(2)});
  });
  // 入力欄の薄い文字（placeholder）も調べる
  return out;
};
const names=()=>{ const bad=[]; document.querySelectorAll("button,input,textarea,a[href]").forEach(el=>{
  if(el.closest("[hidden]")||el.type==="hidden"||el.type==="file") return;
  const lab=el.getAttribute("aria-label")||(el.closest("label"))||(el.tagName==="BUTTON"&&el.textContent.trim());
  if(!lab) bad.push(el.outerHTML.slice(0,90)); }); return bad; };
const small=()=>[...document.querySelectorAll("button,input:not([type=file]),textarea")].filter(el=>{
  if(el.closest("[hidden]")) return false; const r=el.getBoundingClientRect(); return r.width&&r.height&&(r.width<24||r.height<24);})
  .map(el=>(el.getAttribute("aria-label")||el.textContent.trim()||el.id).slice(0,15));
const overflowX=()=>[...document.querySelectorAll("body *")].filter(el=>{ if(el.closest("[hidden],.filters,svg")) return false; const r=el.getBoundingClientRect(); return r.width&&r.right>innerWidth+1; }).map(el=>el.id||el.className||el.tagName).slice(0,5);

const NOW="2026-12-16T17:20:00+09:00";
function sample(){ const t=+new Date(NOW);
  return {notes:[
    {id:"a",title:"来週の打ち合わせ",body:"・見積もりを金曜までに送る\n・日程を聞く\n・会議室を取る",folder:"f1",pinned:true,check:false,items:[],created:t-5*864e5,updated:t-2*864e5,deleted:0},
    {id:"b",title:"買い物",body:"",folder:"f2",pinned:false,check:true,items:[{t:"牛乳",done:false},{t:"パン",done:true},{t:"バナナ",done:false}],created:t-3600e3,updated:t-3600e3,deleted:0},
    {id:"c",title:"",body:"プレゼントの候補\nマフラー\n本",folder:"",pinned:false,check:false,items:[],created:t-864e5,updated:t-864e5,deleted:0},
    {id:"d",title:"消したメモ",body:"ゴミ箱の中",folder:"",pinned:false,check:false,items:[],created:t-10*864e5,updated:t-10*864e5,deleted:t-3*864e5},
    {id:"e",title:"古すぎるゴミ",body:"x",folder:"",pinned:false,check:false,items:[],created:t-90*864e5,updated:t-90*864e5,deleted:t-40*864e5}],
    folders:[{id:"f1",name:"仕事"},{id:"f2",name:"買い物"},{id:"f3",name:"アイデア"}],size:"",last:"c"}; }

(async()=>{
  const {s,url}=await serve(); const B=await chromium.launch();

  /* ---------- 単体テスト ---------- */
  { const p=await page(B,url);
    const r=await p.evaluate(()=>{const T=__T;return {
      items:T.toItems("・牛乳\n- パン\n\n1. 卵\n[ ] 米\n  バター"),
      body:T.toBody([{t:"a"},{t:"b"}]),
      bul1:T.toggleBullet("牛乳",1,1), bul2:T.toggleBullet("・牛乳",2,2), bulMulti:T.toggleBullet("a\nb\nc",0,5), bulOff:T.toggleBullet("・a\n・b",0,5),
      cont1:T.continueList("・牛乳",3), cont2:T.continueList("1. 卵",4), contEnd:T.continueList("あ\n・",3), contNo:T.continueList("ふつう",3),
      clean:[T.cleanNote(null),T.cleanNote({id:""}),T.cleanNote({id:"x",items:"bad",pinned:"yes"})],
      hl:T.hl("<b>牛乳と牛乳</b>","牛乳"), esc:T.esc(`<img src=x onerror="a">'`),
      empty:[T.isEmpty({title:" ",body:"\n",check:false,items:[]}),T.isEmpty({title:"",body:"",check:true,items:[{t:" "}]}),T.isEmpty({title:"",body:"",check:true,items:[{t:"a"}]})],
    };});
    eq(r.items.map(i=>i.t),["牛乳","パン","卵","米","  バター"],"単体: 文章→チェックリスト（「・」「-」「1.」「[ ]」をはずし、空行は飛ばす）");
    eq(r.body,"・a\n・b","単体: チェックリスト→文章は「・」つきの行");
    eq([r.bul1.text,r.bul1.s],["・牛乳",2],"単体: 「・」ボタンで行の頭につき、カーソルもずれない");
    eq([r.bul2.text,r.bul2.s],["牛乳",1],"単体: もう一度押すと「・」がはずれる");
    eq(r.bulMulti.text,"・a\n・b\n・c","単体: 何行か選ぶと全部の行に「・」");
    eq(r.bulOff.text,"a\nb","単体: 全部の行についていれば全部はずす");
    eq([r.cont1.text,r.cont1.pos],["・牛乳\n・",5],"単体: 「・」の行で改行すると次の行にも「・」");
    eq(r.cont2.text,"1. 卵\n2. ","単体: 「1.」の次は「2.」");
    eq(r.contEnd.text,"あ\n","単体: 中身のない「・」で改行すると箇条書きをやめる");
    eq(r.contNo,null,"単体: ふつうの行は何もしない");
    ok(r.clean[0]===null&&r.clean[1]===null&&Array.isArray(r.clean[2].items)&&r.clean[2].pinned===true,"単体: おかしなデータを直して読む",r.clean);
    eq(r.hl,"&lt;b&gt;<mark>牛乳</mark>と<mark>牛乳</mark>&lt;/b&gt;","単体: 検索の色づけ（HTMLは文字のまま）");
    ok(!r.esc.includes("<"),"単体: 文字のエスケープ");
    eq(r.empty,[true,true,false],"単体: 空のメモの判定");
    await p.context().close(); }

  /* ---------- E2E：開いたらすぐ書ける ---------- */
  { const p=await page(B,url,{now:NOW});
    ok(await p.evaluate(()=>document.activeElement.id==="eBody"),"E2E: 開いたらすぐ書ける（メモ欄にカーソル）");
    ok(await p.isHidden("#list"),"E2E: 最初は一覧ではなく書く画面");
    eq(await stored(p),null,"E2E: 何も書かなければ何も保存しない");
    await shot(p,"01-open");
    await p.keyboard.type("帰りに牛乳と卵を買う");
    await p.waitForTimeout(400);
    let st=await stored(p); eq(st&&st.notes.map(n=>n.body),["帰りに牛乳と卵を買う"],"E2E: 書いたらすぐ自動で保存");
    eq(st.folders.map(f=>f.name),["仕事","買い物","アイデア"],"E2E: はじめからフォルダが3つ");
    // 「・」ボタンと改行
    await p.click("#eBullet"); await p.keyboard.press("Enter"); await p.keyboard.type("クリーニング");
    eq(await p.inputValue("#eBody"),"・帰りに牛乳と卵を買う\n・クリーニング","E2E: 「・」ボタン→改行で次も「・」");
    // フォルダ
    await p.click("#eFolder"); await p.click('#folderSheet [data-f="f2"]');
    eq(await p.textContent("#eFolderName"),"買い物","E2E: フォルダを選べる");
    await p.click("#eFolder"); await p.fill("#newFolderName","家族"); await p.press("#newFolderName","Enter");
    eq(await p.textContent("#eFolderName"),"家族","E2E: その場で新しいフォルダを作れる");
    await shot(p,"02-writing");
    // 新しいメモ
    await p.click("#newNote");
    ok((await p.textContent("#toastBox")).includes("メモしました"),"E2E: ＋で「メモしました」と出て新しい紙");
    eq(await p.inputValue("#eBody"),"","E2E: 新しい紙は空");
    ok(await p.evaluate(()=>document.activeElement.id==="eBody"),"E2E: 新しい紙にすぐ書ける");
    await p.keyboard.type("二つ目"); await p.waitForTimeout(350);
    // 一覧
    await p.click("#openList"); await p.waitForSelector("#list:not([hidden])");
    eq(await p.$$eval("#cards .card h3",a=>a.map(x=>x.textContent)),["二つ目","・帰りに牛乳と卵を買う"],"E2E: 一覧は新しい順、タイトルがなければ1行目");
    await shot(p,"03-list");
    await p.click('#cards .card:nth-of-type(2)');
    await p.waitForSelector("#list[hidden]",{state:"attached"});
    eq(await p.inputValue("#eBody"),"・帰りに牛乳と卵を買う\n・クリーニング","E2E: 一覧でタップしたメモが開く");
    // チェックリストにする
    await p.click("#eCheck");
    eq(await p.$$eval("#eList textarea",a=>a.map(x=>x.value)),["帰りに牛乳と卵を買う","クリーニング"],"E2E: チェックリストにすると行ごとに項目");
    await p.click('#eList .item[data-i="0"] input[type=checkbox]');
    ok((await p.textContent("#doneHead")).includes("済み 1件"),"E2E: チェックすると「済み」に移る");
    await p.click('#eList .item[data-i="1"] textarea'); await p.keyboard.press("End"); await p.keyboard.press("Enter"); await p.keyboard.type("卵");
    eq(await p.evaluate(()=>__T.cur().items.map(i=>i.t)),["帰りに牛乳と卵を買う","クリーニング","卵"],"E2E: 項目でEnterすると次の項目");
    await p.keyboard.press("Home"); await p.keyboard.press("Backspace");
    eq(await p.evaluate(()=>__T.cur().items.map(i=>i.t)),["帰りに牛乳と卵を買う","クリーニング卵"],"E2E: 頭でBackspaceすると前の項目とつながる");
    await shot(p,"04-check");
    // 固定
    await p.click("#ePin"); ok(await p.evaluate(()=>__T.cur().pinned),"E2E: 固定できる");
    // 消す→元に戻す
    await p.click("#eDel");
    eq(await p.inputValue("#eBody"),"","E2E: 消すと新しい紙になる");
    await p.click("#toastBox button");
    ok(await p.evaluate(()=>!__T.cur().deleted&&__T.cur().check),"E2E: 「元に戻す」で戻る");
    // 消す→ゴミ箱から戻す
    await p.click("#eDel");
    await p.click("#openSettings"); eq(await p.textContent("#trashN"),"1","E2E: 設定にゴミ箱の件数");
    await p.click("#openTrash"); await p.click("[data-restore]");
    ok(await p.evaluate(()=>__T.state().notes.every(n=>!n.deleted)),"E2E: ゴミ箱から戻せる");
    // スマホの「戻る」
    await p.goBack(); ok(await p.isVisible("#settings"),"E2E: スマホの戻るで設定へ");
    await p.goBack(); ok(await p.isHidden("#settings")&&await p.isVisible("#write"),"E2E: もう一度戻ると書く画面");
    // 文字の大きさ
    await p.click("#openSettings"); await p.click('#sizeSeg [data-size="xl"]');
    eq(await p.evaluate(()=>getComputedStyle(document.documentElement).fontSize),"20px","E2E: 文字の大きさ「特大」");
    await shot(p,"05-settings");
    await p.click('#sizeSeg [data-size=""]'); await p.click("#settings [data-back]");
    ok(!p.errs.length,"E2E: エラーが出ない",p.errs);
    await p.context().close(); }

  /* ---------- 回帰：再読み込み・続きから・ゴミ箱の期限 ---------- */
  { const p=await page(B,url,{seed:sample(),now:NOW});
    eq(await p.evaluate(()=>__T.state().notes.map(n=>n.id)),["a","b","c","d"],"回帰: 30日より前に消したメモは自動で消える");
    eq(await p.inputValue("#eBody"),"","回帰: しばらく前のメモなら新しい紙で開く");
    await p.click("#openList");
    eq(await p.$$eval("#cards .sec",a=>a.map(x=>x.textContent)),["固定したメモ","ほかのメモ"],"回帰: 固定したメモが上に分かれる");
    eq(await p.$$eval("#cards .card",a=>a.map(x=>x.dataset.id)),["a","b","c"],"回帰: 固定→新しい順");
    // 検索
    await p.fill("#q","牛乳"); eq(await p.$$eval("#cards .card",a=>a.map(x=>x.dataset.id)),["b"],"検索: チェックリストの項目も探せる");
    await p.fill("#q","仕事"); eq(await p.$$eval("#cards .card",a=>a.map(x=>x.dataset.id)),["a"],"検索: フォルダ名でも探せる");
    await p.fill("#q","ないもの"); ok((await p.textContent("#cards")).includes("見つかりませんでした"),"検索: 見つからないとき案内");
    await p.click("#qClear");
    await p.click('#filters [data-f="f2"]'); eq(await p.$$eval("#cards .card",a=>a.map(x=>x.dataset.id)),["b"],"フォルダでしぼれる");
    await p.click('#filters [data-f="none"]'); eq(await p.$$eval("#cards .card",a=>a.map(x=>x.dataset.id)),["c"],"「フォルダなし」でしぼれる");
    await p.click('#filters [data-f=""]');
    await p.click('#cards .card[data-id="c"]'); await p.fill("#eBody","プレゼントの候補\nマフラー\n本\n手袋"); await p.waitForTimeout(350);
    await p.reload(); await p.waitForFunction(()=>window.__T);
    eq(await p.inputValue("#eBody"),"プレゼントの候補\nマフラー\n本\n手袋","回帰: 10分以内に開き直すと続きから");
    // フォルダを消してもメモは残る
    await p.click("#openSettings"); await p.click('[data-fid="f1"] [data-delf]');
    ok(await p.evaluate(()=>__T.state().notes.find(n=>n.id==="a").folder===""),"フォルダを消すとメモは「フォルダなし」に");
    await p.click("#toastBox button"); ok(await p.evaluate(()=>__T.state().notes.find(n=>n.id==="a").folder==="f1"),"フォルダを消しても元に戻せる");
    await p.fill('[data-fid="f3"] input',"ひらめき"); await p.press('[data-fid="f3"] input',"Enter");
    ok(await p.evaluate(()=>__T.state().folders.find(f=>f.id==="f3").name==="ひらめき"),"フォルダの名前を変えられる");
    // ゴミ箱を空にする（確認つき）
    await p.click("#openTrash"); ok((await p.textContent("#trashList")).includes("あと27日"),"ゴミ箱: 残りの日数");
    await p.click("#emptyTrash"); ok(await p.evaluate(()=>!__T.state().notes.some(n=>n.deleted)),"ゴミ箱を空にできる");
    // バックアップ
    await p.goBack(); const [dl]=await Promise.all([p.waitForEvent("download"),p.click("#exportBtn")]);
    const file=await dl.path(); const data=JSON.parse(fs.readFileSync(file,"utf8"));
    ok(data.notes.length===3&&data.folders.length===3&&/memo-backup-\d{8}\.json/.test(dl.suggestedFilename()),"バックアップをファイルに書き出せる",dl.suggestedFilename());
    data.notes[0].body="更新した"; data.notes[0].updated+=1e6; data.notes.push({id:"z",title:"新しい",body:"x",updated:1}); data.folders.push({id:"f9",name:"旅行"});
    fs.writeFileSync("/tmp/memo-import.json",JSON.stringify(data));
    await p.setInputFiles("#importFile","/tmp/memo-import.json"); await p.waitForTimeout(200);
    ok((await p.textContent("#toastBox")).includes("新しく1件、更新1件"),"バックアップから読み込める（新しいほうを残す）",await p.textContent("#toastBox"));
    ok(await p.evaluate(()=>__T.state().folders.some(f=>f.name==="旅行")),"読み込みでフォルダも戻る");
    fs.writeFileSync("/tmp/memo-bad.json","これはJSONではない");
    await p.setInputFiles("#importFile","/tmp/memo-bad.json"); await p.waitForTimeout(200);
    ok((await p.textContent("#toastBox")).includes("読み込めません"),"異常系: おかしなファイルは読み込まずに知らせる");
    ok(!p.errs.length,"回帰: エラーが出ない",p.errs);
    await p.context().close(); }

  /* ---------- 異常系・境界値 ---------- */
  { const p=await page(B,url,{raw:"{壊れた"});
    ok((await p.textContent("#toastBox")).includes("読み込めませんでした"),"異常系: 読めなかったことを知らせる");
    await p.keyboard.type("あ"); await p.waitForTimeout(400);
    ok(await p.evaluate(()=>Object.keys(localStorage).some(k=>k.startsWith("memo-v1-broken-")&&localStorage.getItem(k)==="{壊れた")),"異常系: 壊れたデータは消さずに別に取っておく");
    ok((await stored(p)).notes[0].body==="あ","異常系: 壊れていても新しいメモは書けて保存される");
    ok(!p.errs.length,"異常系: 壊れたデータでもエラーで止まらない",p.errs);
    await p.context().close(); }
  { const p=await page(B,url,{raw:JSON.stringify({notes:[{id:"x",title:123,items:[null,{t:5}],updated:"abc"},"ゴミ",{nothing:1}],folders:"bad"})});
    eq(await p.evaluate(()=>__T.state().notes.map(n=>[n.title,n.items.map(i=>i.t)])),[["123",["5"]]],"異常系: 形のおかしいメモは直すか捨てる");
    ok(!p.errs.length,"異常系: 形のおかしいデータでもエラーなし",p.errs); await p.context().close(); }
  { const big=[]; const t=+new Date(NOW);
    for(let i=0;i<1000;i++) big.push({id:"n"+i,title:i%3?"":"タイトル"+i,body:("本文"+i+"\n").repeat(i%7+1),folder:["f1","f2",""][i%3],pinned:i<5,check:i%10===0,items:i%10===0?[{t:"項目",done:i%20===0}]:[],created:t-i*6e4,updated:t-i*6e4,deleted:0});
    const p=await page(B,url,{seed:{notes:big,folders:sample().folders}});
    const t0=Date.now(); await p.click("#openList"); await p.waitForSelector("#cards .card"); const ms=Date.now()-t0;
    eq(await p.$$eval("#cards .card",a=>a.length),1000,"境界値: 1000件のメモが全部並ぶ");
    ok(ms<1500,"境界値: 1000件でも一覧がすぐ出る（1.5秒以内）",ms);
    const t1=Date.now(); await p.fill("#q","本文999"); const ms2=Date.now()-t1;
    eq(await p.$$eval("#cards .card",a=>a.length),1,"境界値: 1000件から検索"); ok(ms2<800,"境界値: 検索もすぐ",ms2);
    await p.click("#qClear"); await p.click("#cards .card");
    const long="長い文".repeat(20000);
    await p.evaluate(v=>{const b=document.querySelector("#eBody");b.value=v;b.dispatchEvent(new Event("input"));},long); await p.waitForTimeout(400);
    ok((await stored(p)).notes.some(n=>n.body===long),"境界値: 6万文字のメモも保存できる");
    ok(!p.errs.length,"境界値: エラーなし",p.errs); await p.context().close(); }
  { const p=await page(B,url);
    await p.fill("#eTitle","<img src=x onerror=window.__x=1>"); await p.fill("#eBody","<script>window.__x=1</script>"); await p.waitForTimeout(350);
    await p.click("#openList"); ok(await p.evaluate(()=>!window.__x&&!document.querySelector("#cards img")),"異常系: 書いたHTMLは文字として出る（動かない）");
    await p.context().close(); }
  { const p=await page(B,url);
    await p.evaluate(()=>{Storage.prototype.setItem=function(){throw new DOMException("full","QuotaExceededError")};});
    await p.keyboard.type("いっぱい"); await p.waitForTimeout(400);
    ok((await p.textContent("#toastBox")).includes("保存できませんでした"),"異常系: スマホの空きがないと知らせる");
    await p.context().close(); }
  { const p=await page(B,url,{now:NOW}); // 空の紙で＋や消す・固定を押しても何も残らない
    await p.click("#newNote"); await p.click("#eDel"); await p.click("#ePin"); await p.click("#eCopy"); await p.click("#eCheck"); await p.click("#eCheck");
    await p.waitForTimeout(350); const st=await stored(p); ok(!st||!st.notes.length,"境界値: 空の紙は何を押しても保存されない",st);
    await p.context().close(); }

  /* ---------- スマホ表示・暗い画面・アクセシビリティ・コントラスト比 ---------- */
  for(const [w,h] of [[320,568],[390,844],[430,932],[768,1024]]){
    for(const scheme of ["light","dark"]){
      const p=await page(B,url,{seed:sample(),now:NOW,width:w,height:h,scheme}); const tag=`${w}px・${scheme==="light"?"明るい":"暗い"}`;
      await p.fill("#eTitle","買い物"); await p.fill("#eBody","・牛乳\n・パン");
      const screens=[["書く",async()=>{}],["フォルダを選ぶ",()=>p.click("#eFolder")],["チェックリスト",async()=>{await p.click("#eFolder");await p.click("#eCheck");await p.click('#eList .item[data-i="0"] input');}],
        ["一覧",()=>p.click("#openList")],["設定",async()=>{await p.goBack();await p.click("#openSettings");}],["ゴミ箱",()=>p.click("#openTrash")]];
      for(const [name,act] of screens){
        await act(); await p.waitForTimeout(260);
        const low=await p.evaluate(audit); ok(!low.length,`${tag}・${name}: 文字のコントラスト比4.5以上`,low.slice(0,5));
        const ov=await p.evaluate(overflowX); ok(!ov.length,`${tag}・${name}: 横にはみ出さない`,ov);
        if(scheme==="light"&&w===390){
          const nb=await p.evaluate(names); ok(!nb.length,`${name}: ボタン・入力欄に読み上げ用の名前`,nb.slice(0,3));
          const sm=await p.evaluate(small); ok(!sm.length,`${name}: 押す所が24px以上`,sm);
        }
        if(w===390) await shot(p,`${scheme}-${name}`);
      }
      // 右はしのつまみが道具やメモの文字とかぶらない
      if(scheme==="light"){ await p.goBack(); await p.goBack();
        ok(await p.evaluate(()=>{const t=document.querySelector("#openList").getBoundingClientRect(),b=document.querySelector(".wtools").getBoundingClientRect();return t.bottom<=b.top;}),`${tag}: つまみが下の道具にかぶらない`); }
      ok(!p.errs.length,`${tag}: エラーなし`,p.errs); await p.context().close();
    }
  }
  { const p=await page(B,url,{reduced:"reduce"}); await p.click("#openList");
    ok(await p.evaluate(()=>getComputedStyle(document.querySelector("#list")).animationName==="none"),"動きを減らす設定を守る"); await p.context().close(); }
  { const p=await page(B,url); // キーボードだけで使える
    await p.keyboard.type("キーボード"); await p.keyboard.press("Shift+Tab"); await p.keyboard.press("Shift+Tab");
    for(let i=0;i<12&&await p.evaluate(()=>document.activeElement.id!=="openList");i++) await p.keyboard.press("Tab");
    await p.keyboard.press("Enter"); await p.waitForSelector("#list:not([hidden])");
    ok(await p.evaluate(()=>document.activeElement.matches("#list [data-back]")),"キーボード: 一覧を開くと「もどる」に移る");
    for(let i=0;i<5&&!await p.evaluate(()=>document.activeElement.classList.contains("card"));i++) await p.keyboard.press("Tab");
    ok(await p.evaluate(()=>document.activeElement.classList.contains("card")),"キーボード: Tabでメモに届く");
    await p.keyboard.press("Enter"); await p.waitForSelector("#list",{state:"hidden",timeout:3000}).catch(()=>{}); ok(await p.isHidden("#list"),"キーボード: Enterでメモを開ける");
    eq(await p.inputValue("#eBody"),"キーボード","キーボード: 開いたのは選んだメモ");
    ok(await p.evaluate(()=>document.querySelector("#write").inert===false),"キーボード: 書く画面が操作できる"); await p.context().close(); }

  /* ---------- ランダム操作（モンキーテスト） ---------- */
  { const p=await page(B,url,{seed:sample()}); let seed=7; const rnd=n=>{seed=(seed*16807)%2147483647;return seed%n;};
    const acts=["#newNote","#eCheck","#eBullet","#ePin","#eCopy","#eDel","#eFolder","#openList","#openSettings","#toastBox button","[data-back]","#cards .card","#folderSheet [data-f]","#eList .item input","#addItem","#eList .x","#doneHead"];
    for(let i=0;i<300;i++){
      const sel=acts[rnd(acts.length)]; const els=await p.$$(sel+":visible");
      if(els.length) await els[rnd(els.length)].click({timeout:1000}).catch(()=>{});
      if(rnd(3)===0&&await p.isVisible("#eBody")) await p.type("#eBody","あ"+i).catch(()=>{});
    }
    await p.waitForTimeout(400);
    const st=await stored(p); ok(st&&st.notes.every(n=>n.id&&typeof n.body==="string"&&Array.isArray(n.items)),"ランダム操作300回: データが壊れない");
    ok(st&&st.notes.every(n=>!(n.title===""&&n.body===""&&!n.items.some(i=>i.t))),"ランダム操作: 空のメモが残らない");
    ok(!p.errs.length,"ランダム操作: エラーなし",p.errs.slice(0,3)); await p.context().close(); }

  await B.close(); s.close();
  console.log(`\n合格 ${pass} / 不合格 ${fail}`); fails.forEach(f=>console.log("  ✗ "+f));
  process.exit(fail?1:0);
})().catch(e=>{ console.error(e); process.exit(2); });
