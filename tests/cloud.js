// ネットに保存（Claudeのウィジェット用）のテスト：オフなら何も送らない・送る中身・自動で送る・オフで消す・失敗・保存場所のコード
const {ok,eq}=require("./harness");
const NOW="2026-12-17T10:00:00+09:00";
const URL1="https://script.google.com/macros/s/AKfycbTESTtestTEST1234567890abcdef/exec";
const seed={v:1,uid:500,showTake:true,
  cats:[{id:"c0",name:"COYANE",color:"#F4511E",pay:true,wage:1150},{id:"c1",name:"遊び",color:"#33B679",pay:false},{id:"c3",name:"やること",color:"#3F51B5",pay:false}],
  events:[{id:"e1",type:"event",date:"2026-12-17",title:"COYANE",cat:"c0",allDay:false,start:"10:00",end:"15:00",memo:"ひみつのメモ",place:"自宅",skip:[],doneOn:[]},
    {id:"e2",type:"event",date:"2026-12-18",title:"旅行",cat:"c1",allDay:true,endDate:"2026-12-20",start:"09:00",end:"10:00",skip:[],doneOn:[]},
    {id:"e3",type:"task",date:"2026-12-17",title:"レポート",cat:"c3",allDay:false,start:"12:00",end:"12:00",done:true,skip:[],doneOn:[]},
    {id:"e4",type:"event",date:"2026-12-01",title:"ジム",cat:"c1",allDay:false,start:"19:00",end:"20:00",color:"#8E24AA",repeat:{freq:"week"},skip:["2026-12-22"],doneOn:[]},
    {id:"e5",type:"event",date:"2027-03-01",title:"遠い予定",cat:"c1",allDay:false,start:"10:00",end:"11:00",skip:[],doneOn:[]},
    {id:"e6",type:"event",date:"2026-12-10",title:"過去",cat:"c1",allDay:false,start:"10:00",end:"11:00",skip:[],doneOn:[]}]};
// Apps Script の動きをまねる：POST を受け取り、答えを返す
async function fakeGas(p,{fail}={}){
  const got=[]; let stored="";
  await p.context().route("https://script.google.com/**",async r=>{
    if(fail==="offline") return r.abort("internetdisconnected");
    const q=r.request(); if(q.method()==="POST"){ got.push(q.postData()); stored=q.postData(); }
    if(fail==="html") return r.fulfill({status:200,contentType:"text/html",body:"<html>error</html>"});
    // 本物は別のホストへ回してから答える（テストの道具が回した先をつかめないので、ここでは直接答える）
    await r.fulfill({status:200,headers:{"access-control-allow-origin":"*"},contentType:"application/json",body:JSON.stringify({ok:true,n:JSON.parse(stored||"{}").items?.length||0})});
  });
  return got;
}
const openBox=async p=>{ await p.click('[data-view="set"]'); await p.click("#go-colors"); await p.click("#cloud-box>summary"); };
module.exports=async function(browser,url,newPage){
  // ① オフのまま（友だちの使い方）：何も送らない・見た目も今までどおり
  let p=await newPage(browser,url,{seed,now:NOW}); let got=await fakeGas(p);
  await p.evaluate(()=>{__T.state.events[0].title="COYANE2";__T.render();});
  await p.waitForTimeout(5500);
  eq(got.length,0,"オフのときは何も送らない");
  ok(!(await p.evaluate(()=>localStorage.getItem("schedule-cloud-v1"))),"オフで触っていなければ新しい保存もしない");
  ok(!(await p.$("#cloud-box")),"カレンダーの画面には何も増えない（見やすさ）");
  await openBox(p);
  ok(await p.isDisabled("#cloud-on"),"URLが入るまではオンにできない");
  ok((await p.textContent("#cloud-status")).includes("この端末にだけ"),"オフの説明が出る");

  // ② 送る中身（単体）
  const d=await p.evaluate(()=>__T.cloudData());
  eq([d.app,d.v,d.from,d.days],["schedule",1,"2026-12-16",46],"送る中身の形（昨日から46日分）");
  const by=n=>d.items.filter(x=>x.n===n);
  eq(by("COYANE2")[0],{d:"2026-12-17",n:"COYANE2",c:"#F4511E",s:"10:00",t:"15:00",a:0},"時間のある予定：日・名前・色・時間");
  ok(!JSON.stringify(d).includes("ひみつ")&&!JSON.stringify(d).includes("自宅")&&!JSON.stringify(d).includes("1150"),"メモ・場所・時給は送らない");
  eq(by("旅行"),[{d:"2026-12-18",n:"旅行",c:"#33B679",e:"2026-12-20",a:0}],"何日も続く予定は1つ（終わりの日つき）");
  eq(by("レポート")[0],{d:"2026-12-17",n:"レポート",c:"#3F51B5",s:"12:00",k:1,x:1,a:0},"タスクは k、終わったら x");
  eq(by("ジム").map(x=>x.d),["2026-12-29","2027-01-05","2027-01-12","2027-01-19","2027-01-26"],"くり返しは1回ずつ（とばした日は入らない・昨日より前は入らない）");
  eq(by("ジム")[0].c,"#8E24AA","この予定だけの色");
  eq([by("遠い予定").length,by("過去").length],[0,0],"45日より先・昨日より前は送らない");
  ok(d.items.every((x,i,a)=>!i||a[i-1].d<=x.d),"日付の順");
  const b=await p.evaluate(()=>__T.cloudBody().body);
  ok(/^[\x20-\x7e]*$/.test(b)&&JSON.parse(b).items.some(x=>x.n==="旅行"),"送る文字は半角だけ（日本語は \\u の形）で、元に戻せる");
  // 2つ目のアカウント「仕事」の予定も入る
  await p.evaluate(()=>{__T.accData.a2.events.push({id:"w1",type:"event",date:"2026-12-19",title:"会議",cat:"c4",allDay:false,start:"13:00",end:"14:00",skip:[],doneOn:[]});});
  const d2=await p.evaluate(()=>__T.cloudData());
  eq([d2.acc.map(a=>a.n),d2.items.find(x=>x.n==="会議").a,d2.items.find(x=>x.n==="会議").c],[["日常","仕事"],1,"#039BE5"],"ほかのアカウントの予定も入る（アカウントの番号・種類の色）");

  // ③ URLの確かめ（境界値・同値分割）
  const okU=await p.evaluate(u=>[u,"https://script.google.com/a/macros/example.com/s/AKfycbTESTtestTEST1234567890/exec"," "+u+" ","http://script.google.com/macros/s/AKfycbTESTtestTEST1234567890/exec","https://script.google.com/macros/s/short/exec","https://evil.example.com/macros/s/AKfycbTESTtestTEST1234567890/exec","https://script.google.com/macros/s/AKfycbTESTtestTEST1234567890/dev",""].map(__T.cloudOK),URL1);
  eq(okU,[true,true,true,false,false,false,false,false],"URLの形の確かめ");
  await p.fill("#cloud-url","https://example.com/x"); await p.press("#cloud-url","Tab");
  ok((await p.textContent("#cloud-box")).includes("URLの形がちがいます")&&await p.isDisabled("#cloud-on"),"ちがう形のURLは赤字で知らせ、オンにできない");

  // ④ オンにする → すぐ送る → 変えると自動で送る → 同じ中身は送らない
  await p.fill("#cloud-url",URL1); await p.press("#cloud-url","Tab");
  ok(!(await p.isDisabled("#cloud-on")),"正しいURLならオンにできる");
  eq(got.length,0,"URLを入れただけでは送らない");
  await p.check("#cloud-on"); await p.waitForSelector("#toast:not([hidden])");
  eq((await p.textContent("#toast")).trim(),"ネットに予定を送りました","オンにするとすぐ送って知らせる");
  eq(got.length,1,"1回送った"); const sent=JSON.parse(got[0]);
  ok(sent.items.length>5&&sent.sent>0,"送った中身に予定と送った時刻");
  ok((await p.textContent("#cloud-status")).includes("件の予定を送りました"),"いつ何件送ったかを表示");
  await p.evaluate(()=>__T.render()); await p.waitForTimeout(5000);
  eq(got.length,1,"中身が同じなら送り直さない");
  await p.evaluate(()=>{__T.state.events.push({id:"n1",type:"event",date:"2026-12-24",title:"クリスマス",cat:"c1",allDay:true,start:"09:00",end:"10:00",skip:[],doneOn:[]});__T.render();});
  await p.waitForTimeout(5000);
  eq(got.length,2,"予定を変えると数秒後に自動で送る"); ok(JSON.parse(got[1]).items.some(x=>x.n==="クリスマス"),"新しい予定が入っている");
  const cfg=await p.evaluate(()=>JSON.parse(localStorage.getItem("schedule-cloud-v1")));
  eq([cfg.on,cfg.url],[true,URL1],"設定はこの端末に別の場所で保存");
  const main=await p.evaluate(()=>localStorage.getItem("irodori-shift-v1"));
  ok(!main.includes("script.google"),"予定の保存場所（irodori-shift-v1）には何も足さない");

  // ⑤ 開き直しても設定が残り、開いたときに送る（日付が変わった想定）
  await p.evaluate(()=>{const c=JSON.parse(localStorage.getItem("schedule-cloud-v1")); c.hash="old"; localStorage.setItem("schedule-cloud-v1",JSON.stringify(c));});
  await p.reload(); await p.waitForFunction(()=>window.__T); await p.waitForTimeout(2500);
  eq(got.length,3,"開いたときに中身が変わっていれば送る");
  // 書き出しファイルにURLは入らない
  const [dl]=await Promise.all([p.waitForEvent("download"),(async()=>{await p.click('[data-view="set"]');await p.click("#go-colors");await p.click('[data-act="export"]');})()]);
  const txt=require("fs").readFileSync(await dl.path(),"utf8");
  ok(!txt.includes("script.google"),"書き出すファイルにURLは入らない");
  ok(await p.evaluate(()=>document.getElementById("cloud-box").open),"開いていた欄は開いたまま");

  // ⑥ オフにする → ネットの予定を消す
  await p.uncheck("#cloud-on"); await p.waitForFunction(()=>/消しました|消せません/.test(document.getElementById("toast").textContent));
  eq((await p.textContent("#toast")).trim(),"オフにして、ネットの予定を消しました","オフにするとネットの予定を消す");
  const last=JSON.parse(got[got.length-1]); eq([last.off,last.items.length],[true,0],"消すときは空の中身を送る");
  const n=got.length; await p.evaluate(()=>{__T.state.events[0].title="X";__T.render();}); await p.waitForTimeout(5000);
  eq(got.length,n,"オフにしたら、もう送らない");
  ok((await p.textContent("#cloud-status")).includes("消しました"),"オフで消したことを表示");
  ok(p.errs.length===0,"エラーなし",p.errs);
  await p.context().close();

  // ⑦ 異常系：ネットにつながらない・保存場所がおかしい
  for(const [fail,want] of [["offline","ネットにつながらず"],["html","思った答え"]]){
    p=await newPage(browser,url,{seed,now:NOW}); await fakeGas(p,{fail});
    await p.evaluate(u=>localStorage.setItem("schedule-cloud-v1",JSON.stringify({on:true,url:u,open:true})),URL1);
    await p.reload(); await p.waitForFunction(()=>window.__T);
    await openBox(p).catch(()=>{}); if(!(await p.evaluate(()=>document.getElementById("cloud-box")?.open))) await p.click("#cloud-box>summary");
    await p.click('[data-act="cloudnow"]'); await p.waitForSelector("#toast:not([hidden])");
    eq((await p.textContent("#toast")).trim(),"送れませんでした",fail+"：失敗を知らせる");
    ok((await p.textContent("#cloud-status")).includes(want),fail+"：理由を表示",await p.textContent("#cloud-status"));
    ok(await p.evaluate(()=>__T.state.events.length===6),fail+"：予定は端末にそのまま");
    await p.context().close();
  }

  // ⑧ 保存場所のコード（Apps Script）をまねた環境で動かす：分けて保存し、つなげて読める
  p=await newPage(browser,url,{seed,now:NOW});
  const code=await p.evaluate(()=>__T.GAS_CODE); const body=await p.evaluate(()=>{for(let i=0;i<300;i++) __T.state.events.push({id:"m"+i,type:"event",date:"2026-12-20",title:"長い名前の予定です"+i,cat:"c1",allDay:false,start:"10:00",end:"11:00",skip:[],doneOn:[]}); return __T.cloudBody().body;});
  await p.context().close();
  const store={}; const env={
    PropertiesService:{getScriptProperties:()=>({getProperty:k=>k in store?store[k]:null,setProperties:(o,del)=>{if(del) for(const k in store) delete store[k]; Object.assign(store,o);}})},
    ContentService:{MimeType:{JSON:"json"},createTextOutput:t=>({t,setMimeType(){return this;}})},
    LockService:{getScriptLock:()=>({waitLock(){},releaseLock(){}})}};
  const gas=new Function(...Object.keys(env),code+"\nreturn {doGet,doPost};")(...Object.values(env));
  const r=gas.doPost({postData:{contents:body}});
  ok(JSON.parse(r.t).ok&&JSON.parse(r.t).n>300,"保存場所：受け取って件数を返す");
  ok(Object.values(store).every(v=>v.length<=8000)&&+store.n>1,"保存場所：1つ8000字までに分けて保存（Googleの上限9KBより下）");
  eq(gas.doGet().t,body,"保存場所：読むと送ったものがそのまま返る");
  gas.doPost({postData:{contents:JSON.stringify({app:"schedule",v:1,off:true,items:[]})}});
  eq(JSON.parse(gas.doGet().t).items,[],"保存場所：消すと空になる（前の分は残らない）"); ok(!("d1" in store),"保存場所：古いかけらも消える");
  let threw=false; try{gas.doPost({postData:{contents:'{"app":"other"}'}});}catch(e){threw=true;} ok(threw,"保存場所：ほかのアプリの中身は受け取らない");
  eq(JSON.parse(gas.doGet().t).items,[],"保存場所：受け取らなかったときは前のまま");
};
