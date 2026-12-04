// アカウント（仕事用・日常用）のテスト：前のデータの引き継ぎ・切り替え・いっしょに表示・移す・消す・書き出しと読み込み・異常系・読み上げ
const {ok,eq}=require("./harness");
const fs=require("fs");
const NOW="2026-12-04T10:00:00+09:00";
// 前の版で保存されていたデータ（アカウントの仕組みができる前）
const seed={v:1,uid:500,calMode:"month",fs:"m",showTake:true,defCat:"c1",
  cats:[{id:"c0",name:"COYANE",color:"#F4511E",pay:true,wage:1150,unit:15,dir:"floor",breaks:[{over:6,min:45}],raises:[]},{id:"c1",name:"遊び",color:"#33B679",pay:false},{id:"c3",name:"やること",color:"#3F51B5",pay:false}],
  events:[{id:"e1",type:"event",date:"2026-12-04",title:"COYANE",cat:"c0",allDay:false,start:"10:00",end:"15:00",skip:[],doneOn:[]},
    {id:"e2",type:"event",date:"2026-12-05",title:"映画",cat:"c1",allDay:false,start:"18:00",end:"20:00",skip:[],doneOn:[]},
    {id:"e3",type:"task",date:"2026-12-04",title:"レポート",cat:"c3",allDay:false,start:"12:00",end:"12:00",skip:[],doneOn:[]}]};
const toastText=async p=>{await p.waitForSelector("#toast:not([hidden])");return (await p.textContent("#toast")).trim();};
const S=p=>p.evaluate(()=>({active:__T.A.active,show:__T.A.show.slice(),list:__T.A.list.map(a=>a.name),n:Object.fromEntries(__T.A.list.map(a=>[a.name,(a.id===__T.A.active?__T.state.events:__T.accData[a.id].events).length]))}));
const chips=p=>p.$$eval(".swipe>.grid .chip[data-ev]",l=>l.map(x=>x.textContent.trim()));
module.exports=async function(browser,url,newPage){
  // ① 前のデータの引き継ぎ（データ移行テスト）
  let p=await newPage(browser,url,{seed,now:NOW});
  let s=await S(p);
  eq(s.list,["日常","仕事"],"はじめは「日常」と「仕事」の2つ");
  eq(s.n,{"日常":3,"仕事":0},"前の予定はすべて「日常」に入る");
  eq(await p.textContent("#btn-acc span"),"日","右上の丸に今のアカウントの頭文字");
  const mainKey=await p.evaluate(()=>JSON.parse(localStorage.getItem("irodori-shift-v1")));
  eq([mainKey.events.length,mainKey.cats[0].wage,mainKey.defCat],[3,1150,"c1"],"前の保存場所はそのまま（時給・いつもの色も残る）");
  eq((await chips(p)).sort(),["COYANE","映画","○レポート"].sort(),"カレンダーの見た目は今までどおり");
  ok(!(await p.$(".adot")),"1つだけ表示のときはアカウントの印を出さない（見やすさ）");

  // ② 仕事に切り替える → 別々に保存される
  await p.click("#btn-acc"); await p.waitForSelector(".sheet");
  ok(await p.evaluate(()=>document.activeElement.classList.contains("ause")),"開くと使用中のアカウントに移る（キーボード）");
  await p.click('[data-useacc="a2"]');
  eq(await toastText(p),"「仕事」に切り替えました","切り替えると知らせが出る");
  eq(await chips(p),[],"仕事に切り替えると日常の予定は出ない");
  eq(await p.$$eval(".legend>span",l=>l.map(x=>x.textContent.trim())),["バイト","大事な予定","会議・用事","やること"],"新しい仕事アカウントは仕事向けの種類");
  await p.click("#fab"); await p.waitForSelector("#d-title");
  eq(await p.getAttribute('[data-dacc="a2"]',"aria-pressed"),"true","予定を入れる画面に、入れるアカウントが出る");
  await p.fill("#d-title","会議"); await p.click('.sbar [data-act="save"]');
  eq(await chips(p),["会議"],"仕事に予定が入る");
  await p.reload(); await p.waitForSelector(".grid");
  s=await S(p); eq([s.active,s.n],["a2",{"日常":3,"仕事":1}],"開き直しても、使っていたアカウントと両方の予定が残る");

  // ③ いっしょに表示（どのアカウントを出すか選べる）
  await p.click("#btn-acc"); await p.check('[data-showacc="a1"]');
  ok(await p.isVisible(".sheet"),"チェックしても選ぶ画面は開いたまま");
  await p.keyboard.press("Escape"); ok(!(await p.isVisible(".sheet")),"Escで閉じる");
  ok(await p.evaluate(()=>document.activeElement.id==="btn-acc"),"閉じると丸いボタンに戻る");
  eq((await chips(p)).sort(),["COYANE","映画","会議","○レポート"].sort(),"両方の予定がいっしょに出る");
  eq(await p.$$eval(".swipe>.grid .chip[data-ev]",l=>l.filter(x=>x.querySelector(".adot")).length),4,"どの予定にもアカウントの印が付く");
  const dotOf=t=>p.$eval(`.swipe>.grid .chip[data-ev]:has-text("${t}") .adot`,x=>getComputedStyle(x).backgroundColor);
  ok(await dotOf("COYANE")!==await dotOf("会議"),"アカウントごとに印の色がちがう");
  eq(await p.$$eval(".legend .lacc span",l=>l.map(x=>x.textContent)),["日常","仕事"],"下の説明にアカウントの印");
  eq(await p.textContent("#btn-acc .acc-n"),"2","丸いボタンに、表示しているアカウントの数");
  await p.click(".day.today"); await p.waitForSelector(".items");
  eq(await p.$$eval(".item .accn",l=>l.map(x=>x.textContent.replace("・",""))).then(x=>x.sort()),["仕事","日常","日常"],"日の画面にアカウントの名前が出る");
  // 週・日・一覧・検索
  await p.click('.sbar [data-view="cal"]');
  for(const m of ["week","day","list"]){ await p.click(`[data-mode="${m}"]`); ok(await p.isVisible(':is(.tl-ev,.item,.chip):has-text("COYANE")'),`${m}の表示にもほかのアカウントの予定が出る`); }
  await p.click('[data-mode="month"]');
  await p.click('[data-view="search"]'); await p.fill("#q","COYANE"); ok(await p.isVisible('#results .item:has-text("COYANE")'),"検索でもほかのアカウントの予定が見つかる");
  await p.click('.sbar [data-view="cal"]');
  // 給料は今のアカウントの分だけ
  eq(await p.evaluate(()=>__T.monthShifts().map(e=>e.title)),["会議"],"給料は今のアカウント（仕事）の分だけ数える（日常のCOYANEは入らない）");

  // ④ ほかのアカウントの予定を直す → 元のアカウントに戻る
  await p.click('.swipe>.grid .chip:has-text("COYANE")'); // タップはその日の画面へ
  await p.click('.item .open:has-text("COYANE")'); await p.waitForSelector("#d-title");
  eq(await p.getAttribute('[data-dacc="a1"]',"aria-pressed"),"true","直す画面では、その予定のアカウントが選ばれている");
  ok(await p.isVisible('[data-dcat="c0"][aria-pressed="true"]'),"その予定のアカウントの種類が出る");
  await p.fill("#d-title","COYANE早番"); await p.click('.sbar [data-act="save"]');
  s=await S(p); eq(s.active,"a2","直し終わると、もとのアカウント（仕事）に戻る");
  ok(await p.evaluate(()=>__T.accData.a1.events.some(e=>e.title==="COYANE早番")),"直した予定は日常に残る");
  // タスクの完了（ほかのアカウント）
  await p.click('.item .check-btn'); ok(await p.evaluate(()=>__T.accData.a1.events.find(e=>e.id==="e3").done),"ほかのアカウントのタスクも終わりにできる");

  // ⑤ 予定を別のアカウントに移す（入れる画面で選ぶ）→ 元に戻す
  await p.click('[data-act="dnext"]'); await p.click('.item .open:has-text("映画")'); await p.click('[data-dacc="a2"]');
  ok(await p.isVisible('[data-dacc="a2"][aria-pressed="true"]'),"入れるアカウントを変えられる");
  await p.click('.sbar [data-act="save"]');
  eq(await toastText(p),"予定を「仕事」に移しました元に戻す","移すと知らせが出る");
  s=await S(p); eq(s.n,{"日常":2,"仕事":2},"日常から仕事へ移る");
  await p.click('#toast [data-act="undo"]'); s=await S(p); eq(s.n,{"日常":3,"仕事":1},"元に戻すで両方とも戻る");

  // ⑥ 長押しで動かす（ほかのアカウントの予定）
  await p.evaluate(()=>__T.moveEvent("@a1@e2","2026-12-05","2026-12-10"));
  ok(await p.evaluate(()=>__T.accData.a1.events.find(e=>e.id==="e2").date==="2026-12-10"),"ほかのアカウントの予定も別の日に動かせる");
  eq((await S(p)).active,"a2","動かしてもアカウントは変わらない");

  // ⑦ いっしょに表示したまま切り替えると、両方出たまま
  await p.click('.sbar [data-view="cal"]').catch(()=>{});
  await p.click("#btn-acc"); await p.click('[data-useacc="a1"]');
  s=await S(p); eq([s.active,s.show.sort()],["a1",["a1","a2"]],"いっしょに表示中に切り替えると、前のアカウントも表示に残る");
  ok((await chips(p)).includes("会議"),"いっしょに表示中に切り替えても、仕事の予定は出たまま");
  await p.click("#btn-acc"); await p.uncheck('[data-showacc="a2"]'); await p.keyboard.press("Escape");
  ok(!(await chips(p)).includes("会議"),"表示のチェックを外すと出なくなる");

  // ⑧ 種類ごと別のアカウントへ（日常のCOYANEを仕事へ。時給の設定もいっしょ）
  await p.click("#btn-set"); await p.click("#go-acct"); await p.waitForSelector("#mv-cat");
  await p.selectOption("#mv-cat","c0"); await p.selectOption("#mv-to","a2"); await p.click('[data-act="movecat"]');
  ok((await toastText(p)).startsWith("「COYANE」の予定1件を「仕事」に移しました"),"種類ごと移すと知らせが出る");
  ok(await p.evaluate(()=>{const d=__T.accData.a2, c=d.cats.find(x=>x.name==="COYANE"); return c&&c.wage===1150&&c.pay&&d.events.some(e=>e.cat===c.id&&e.title==="COYANE早番");}),"仕事に種類（時給1150円）と予定が移る");
  ok(await p.evaluate(()=>!__T.state.cats.some(c=>c.name==="COYANE")&&!__T.state.events.some(e=>e.title==="COYANE早番")),"日常からはなくなる");
  await p.click('#toast [data-act="undo"]');
  ok(await p.evaluate(()=>__T.state.cats.some(c=>c.name==="COYANE")&&!__T.accData.a2.cats.some(c=>c.name==="COYANE")),"元に戻すで種類も戻る");

  // ⑨ アカウントの追加・名前・色・消す（確かめてから）→ 元に戻す
  await p.click('[data-act="addacc"]'); await p.fill("#acc-a3-name","家族"); await p.dispatchEvent("#acc-a3-name","change");
  await p.click('[data-acolor="#039BE5"][data-id="a3"]');
  eq((await S(p)).list,["日常","仕事","家族"],"アカウントを足して名前を付けられる");
  ok(!(await p.$('[data-askdel="a1"]')),"いちばん上のアカウントは消せない");
  await p.click('[data-askdel="a3"]'); ok(await p.isVisible('[data-delacc="a3"]'),"消す前に「本当に消す」で確かめる");
  await p.click('[data-delacc="a3"]'); eq((await S(p)).list,["日常","仕事"],"消せる");
  ok(await p.evaluate(()=>localStorage.getItem("irodori-shift-v1@a3")===null),"消したアカウントの保存も消える");
  await p.click('#toast [data-act="undo"]'); eq((await S(p)).list,["日常","仕事","家族"],"元に戻すで戻る");
  ok(await p.evaluate(()=>localStorage.getItem("irodori-shift-v1@a3")!==null),"戻したアカウントも保存される");

  // ⑩ 書き出し → 読み込みで、すべてのアカウントが戻る（機種変更）
  await p.click('.sbar [data-view]'); await p.click("#go-colors");
  const [dl]=await Promise.all([p.waitForEvent("download"),p.click('[data-act="export"]')]);
  const file=await dl.path(); const back=JSON.parse(fs.readFileSync(file,"utf8"));
  eq(back.accounts.map(a=>[a.name,a.events.length]),[["日常",3],["仕事",1],["家族",0]],"書き出しにすべてのアカウントが入る");
  eq(back.events.length,3,"前の形（今のアカウントの中身）も入っている");
  const p2=await newPage(browser,url,{now:NOW});
  await p2.click("#btn-set"); await p2.click("#go-colors"); await p2.setInputFiles("#import-file",file);
  ok((await toastText(p2)).startsWith("3つのアカウント・4件の予定を読み込みました"),"別の端末で読み込むと、すべてのアカウントが戻る");
  eq((await S(p2)).n,{"日常":3,"仕事":1,"家族":0},"読み込んだ予定の数が合う");
  await p2.context().close();
  // 前の形のファイル（アカウントなし）は今のアカウントに入る
  const p3=await newPage(browser,url,{now:NOW}); const old=file+".old.json"; fs.writeFileSync(old,JSON.stringify(seed));
  await p3.click("#btn-acc"); await p3.click('[data-useacc="a2"]'); await p3.click("#btn-set"); await p3.click("#go-colors"); await p3.setInputFiles("#import-file",old); await toastText(p3);
  eq((await S(p3)).n,{"日常":0,"仕事":3},"前の形のファイルは今のアカウントに入る");
  await p3.context().close();
  ok(!p.errs.length,"エラーが出ない",p.errs);
  await p.context().close();

  // ⑪ 異常系：アカウントの保存が壊れていても開ける
  p=await newPage(browser,url,{seed,now:NOW});
  // アプリは閉じるときに保存するので、同じ場所の別のファイル（アイコン）を開いてから書きかえる
  const put=async kv=>{await p.goto(url+"icon.svg"); await p.evaluate(kv=>Object.entries(kv).forEach(([k,v])=>localStorage.setItem(k,v)),kv); await p.goto(url); await p.waitForSelector(".grid");};
  await put({"schedule-accounts-v1":"{壊れた","irodori-shift-v1@a2":"[1,2"});
  eq((await S(p)).n,{"日常":3,"仕事":0},"壊れたアカウントの保存でも、日常の予定は残る");
  await put({"schedule-accounts-v1":JSON.stringify({list:[{id:"a1",key:"x"},{id:"a@9",key:"y"},null,{id:"a5",name:"<b>仕事</b>",color:"red",key:"z"}],active:"nope",show:["a5","zz"]})});
  s=await S(p); eq([s.list,s.active,s.show],[["",'<b>仕事</b>'],"a1",["a5"]],"おかしな中身は直して使う");
  ok(!(await p.$("#btn-acc b")),"名前の記号はそのまま文字として出す（HTMLにならない）");
  ok(!p.errs.length,"異常系でもエラーが出ない",p.errs);
  await p.context().close();

  // ⑫ 読み上げ・コントラスト（明るい・暗い）・スマホの幅
  for(const scheme of ["light","dark"]) for(const width of [320,390]){
    p=await newPage(browser,url,{seed,now:NOW,scheme,width});
    await p.evaluate(()=>{__T.A.show=["a2"];__T.render();});
    for(const m of ["month","week","day","list"]){ await p.click(`[data-mode="${m}"]`); ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&document.querySelector("#btn-acc").getBoundingClientRect().right<=innerWidth),`${scheme}・${width}px・${m}: 右上の丸いボタンが画面に収まる`); }
    await p.click('[data-mode="month"]'); await p.click("#btn-acc"); await p.waitForTimeout(250);
    const bad=await p.evaluate(()=>{const lum=c=>{const v=c.match(/\d+(\.\d+)?/g).slice(0,3).map(Number).map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);return .2126*v[0]+.7152*v[1]+.0722*v[2];};
      const r=(a,b)=>{const x=lum(a),y=lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);};
      return [...document.querySelectorAll(".sheet .an,.sheet .now,.sheet .hint,.sheet h2,.aav,#btn-acc")].filter(e=>{let b=e;let bg;while(b){bg=getComputedStyle(b).backgroundColor;if(!/rgba\(.*,\s*0\)|transparent/.test(bg))break;b=b.parentElement;}return r(getComputedStyle(e).color,bg)<4.5;}).map(e=>e.className+e.textContent.trim().slice(0,6));});
    ok(!bad.length,`${scheme}・${width}px: アカウントの画面の文字が読みやすい（コントラスト4.5以上）`,bad);
    const unnamed=await p.$$eval(".sheet button,.sheet input",l=>l.filter(e=>e.tabIndex>=0&&!(e.getAttribute("aria-label")||e.textContent.trim()||e.closest("label"))).length);
    eq(unnamed,0,`${scheme}・${width}px: 選ぶ画面のボタンに名前がある`);
    ok(await p.evaluate(()=>[...document.querySelectorAll(".sheet button:not(.sheet-bg),.sheet input")].every(e=>{const r=e.getBoundingClientRect();return r.width>=22&&r.height>=22;})),`${scheme}・${width}px: 選ぶ画面の押す所が小さすぎない`);
    ok(!p.errs.length,`${scheme}・${width}px: エラーが出ない`,p.errs);
    await p.context().close();
  }
};
