// E2Eテスト・シナリオテスト・状態遷移テスト（人が触るのと同じように画面を操作する）
const {ok,eq}=require("./harness");
const NOW="2026-11-29T10:00:00+09:00";
const toastText=async p=>{await p.waitForSelector("#toast:not([hidden])");return (await p.textContent("#toast")).trim();};
// 下の色の説明と「色を変える」が「＋予定を入れる」に隠れていないか
const legendClear=p=>p.evaluate(()=>{const f=document.querySelector("#fab").getBoundingClientRect();return [...document.querySelectorAll(".legend span,.legend button")].every(el=>{const r=el.getBoundingClientRect();return r.bottom<=f.top||r.right<=f.left||r.top>=f.bottom;});});
const fill=async(p,sel,v)=>{await p.fill(sel,v);await p.dispatchEvent(sel,"change");};
module.exports=async function(browser,url,newPage){
  // ① はじめて開く（スモークテスト・インストール直後の状態）
  let p=await newPage(browser,url,{now:NOW});
  ok(await p.isVisible(".grid .day.today"),"はじめて開くと今日が分かる");
  eq((await p.textContent(".mtitle")).replace(/\s/g,""),"2026年11月","はじめて開くと今月");
  ok(await p.isVisible("#fab"),"＋予定を入れるボタンが見える");
  ok(!(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth)),"横にはみ出さない");
  ok(await legendClear(p),"色の説明が＋ボタンに隠れない");
  ok(await p.evaluate(()=>document.querySelector("#fab").getBoundingClientRect().height<=48),"＋予定を入れるボタンは小さめ（高さ48px以下）");

  // ② 予定を入れる → 月に出る → 開き直しても残る
  await p.click("#fab"); await p.waitForSelector("#d-title");
  await p.fill("#d-title","歯医者"); await fill(p,"#d-start","10:00"); await fill(p,"#d-end","11:00");
  await p.click('[data-dcat="c1"]');
  await p.click('.sbar [data-act="save"]');
  eq(await toastText(p),"予定を入れました元に戻す","保存すると知らせが出る");
  ok(await p.isVisible('.day.today .chip:has-text("歯医者")'),"入れた予定が今日のマスに出る");
  await p.reload(); await p.waitForSelector(".grid");
  ok(await p.isVisible('.day.today .chip:has-text("歯医者")'),"開き直しても予定が残る（端末に保存）");

  // ③ 日の画面 → 直す → 消す → 元に戻す
  await p.click(".day.today"); await p.waitForSelector(".items");
  ok(await p.isVisible('.item:has-text("10:00〜11:00")'),"日の画面に時間つきで出る");
  await p.click('.item .open'); await p.waitForSelector('[data-act="delete"]');
  await p.fill("#d-title","歯医者（変更）"); await p.click('.sbar [data-act="save"]');
  ok(await p.isVisible('.item:has-text("歯医者（変更）")'),"直した名前が出る（日の画面に戻る）");
  await p.click('.item .open'); await p.click('[data-act="delete"]');
  ok((await toastText(p)).startsWith("予定を消しました"),"消すと知らせが出る");
  ok(await p.isVisible('.empty'),"消すと日の画面が空になる");
  await p.click('#toast [data-act="undo"]');
  ok(await p.isVisible('.item:has-text("歯医者（変更）")'),"元に戻すで戻る");

  // ④ 時間のまちがい（異常系）と夜勤
  await p.click('[data-act="new"]'); await p.waitForSelector("#d-start");
  await fill(p,"#d-start","22:00"); await fill(p,"#d-end","06:00");
  ok(await p.isDisabled('.sbar [data-act="save"]'),"終わりが始まりより前だと保存できない");
  ok(await p.isVisible("#t-err"),"まちがいの理由が出る");
  await p.check("#d-overnight"); await p.dispatchEvent("#d-overnight","input");
  ok(!(await p.isDisabled('.sbar [data-act="save"]')),"「次の日の朝まで」で保存できる");
  await p.fill("#d-title","夜勤"); await p.click('.sbar [data-act="save"]');
  ok(await p.isVisible('.item:has-text("夜勤")'),"夜勤が入る");
  await p.click('.sbar [data-view="cal"]');

  // ④-2 境界値：始まりと終わりが同じ時刻なら警告を出さない／1分前は警告
  await p.click('[data-act="new"]'); await p.waitForSelector("#d-start");
  await fill(p,"#d-start","10:00"); await fill(p,"#d-end","10:00");
  ok(!(await p.isVisible("#t-err")),"同じ時刻だと警告が出ない");
  ok(!(await p.isVisible("#t-night")),"同じ時刻だと「次の日の朝まで」も出ない");
  ok(!(await p.isDisabled('.sbar [data-act="save"]')),"同じ時刻でも保存できる");
  eq(await p.$$eval("#d-start.bad,#d-end.bad",x=>x.length),0,"同じ時刻だと時間の欄が赤くならない");
  await fill(p,"#d-end","09:59");
  ok(await p.isVisible("#t-err"),"1分前にすると警告が出る");
  await fill(p,"#d-end","10:00");
  ok(!(await p.isVisible("#t-err")),"同じ時刻に戻すと警告が消える");
  await p.fill("#d-title","集合"); await p.click('.sbar [data-act="save"]');
  eq(await p.evaluate(()=>__T.state.events.filter(e=>e.title==="集合").map(e=>e.start+"-"+e.end)),["10:00-10:00"],"同じ時刻の予定が入る");
  const tlh=await p.evaluate(()=>{__T.state.calMode="day";__T.go("cal");const b=[...document.querySelectorAll(".tl-ev")].find(x=>x.textContent.includes("集合"));return b?[b.style.top,b.offsetHeight]:null;});
  ok(tlh&&tlh[1]>=18&&tlh[1]<100,"日の画面で同じ時刻の予定が見える（1日じゅうに伸びない）",tlh);
  await p.evaluate(()=>{__T.state.calMode="month";__T.go("cal");});

  // ⑤ 複数の日をまとめて入れる（一括登録）
  await p.click("#fab"); await p.click('[data-dmulti="1"]');
  await p.fill("#d-datelist","12/1, 12/3〜12/4, 2/30"); await p.click('[data-act="adddates"]');
  ok((await toastText(p)).includes("3日を足しました"),"打った日付を足せる（読めない日は知らせる）");
  eq(await p.inputValue("#d-datelist"),"2/30","読めなかった日付は欄に残る");
  await p.fill("#d-title","まとめ"); await p.click('.sbar [data-act="save"]');
  ok((await toastText(p)).startsWith("4日分の予定を入れました"),"まとめて入る（はじめに選ばれていた今日＋打った3日）");
  eq(await p.evaluate(()=>__T.state.events.filter(e=>e.title==="まとめ").map(e=>e.date).sort()),["2026-11-29","2026-12-01","2026-12-03","2026-12-04"],"まとめて入れた日が正しい");

  // ⑥ 文字でまとめて入れる
  await p.click("#fab"); await p.click("#textbox summary");
  await p.fill("#d-text","1 勝 9-14\n5 松 10-12\n8日 11時〜17時"); await p.fill("#d-mark","勝"); await p.dispatchEvent("#d-mark","input");
  eq(await p.textContent("#text-save"),"読み取った1件を入れる","印で絞り込んだ件数が出る");
  await p.fill("#d-mark",""); await p.dispatchEvent("#d-mark","input");
  await p.click("#text-save");
  ok((await toastText(p)).startsWith("3件の予定を入れました"),"文字から3件入る");

  // ⑦ くり返し・1回だけ消す
  await p.click("#fab"); await p.fill("#d-title","ジム"); await p.selectOption("#d-repeat","week");
  await p.click('.sbar [data-act="save"]');
  await p.evaluate(()=>{__T.state.sel="2026-12-06";__T.go("day");});
  await p.click('.item:has-text("ジム") .open'); ok(await p.isVisible('[data-scope="one"]'),"くり返しの予定は直す範囲を選べる");
  await p.click('[data-act="delete"]');
  eq(await p.evaluate(()=>[__T.occurrencesOn("2026-12-06").some(o=>o.title==="ジム"),__T.occurrencesOn("2026-12-13").some(o=>o.title==="ジム")]),[false,true],"1回だけ消すと次の週は残る");

  // ⑧ タスクの完了
  await p.evaluate(()=>{__T.state.sel="2026-11-29";__T.go("cal");}); await p.click("#fab"); await p.click('[data-dtype="task"]');
  await p.fill("#d-title","レポート提出"); await p.click('.sbar [data-act="save"]');
  await p.click(".day.today"); await p.click('.item:has-text("レポート提出") .check-btn');
  eq(await p.getAttribute('.item:has-text("レポート提出") .check-btn',"aria-pressed"),"true","タスクを終わりにできる");
  await p.click('.sbar [data-view="cal"]');

  // ⑨ 表示の切り替え（月・週・日・一覧）と前後への移動
  for(const [m,sel] of [["week",".tl-grid"],["day",".tl-grid"],["list",".lday"],["month",".grid"]]){
    await p.click(`[data-mode="${m}"]`); ok(await p.isVisible(sel),`表示の切り替え: ${m}`);
  }
  await p.click('[data-act="next"]'); eq((await p.textContent(".mtitle")).replace(/\s/g,""),"2026年12月","› で次の月");
  ok(await p.isVisible('.day:not(.out)[data-day="2026-12-01"] .chip:has-text("まとめ")'),"次の月に入れた予定が出る");
  await p.click('[data-act="today"]'); eq((await p.textContent(".mtitle")).replace(/\s/g,""),"2026年11月","今日で今月に戻る");
  // スワイプ（指で左へ）
  const box=await p.$(".grid"); const bb=await box.boundingBox();
  const sw=async(x0,x1)=>{const cdp=await p.context().newCDPSession(p);const y=bb.y+bb.height/2;
    await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:x0,y}]});
    for(let i=1;i<=8;i++) await cdp.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:x0+(x1-x0)*i/8,y}]});
    await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]}); await p.waitForTimeout(400);};
  await sw(330,60); eq((await p.textContent(".mtitle")).replace(/\s/g,""),"2026年12月","左へスライドで次の月");
  await sw(60,330); eq((await p.textContent(".mtitle")).replace(/\s/g,""),"2026年11月","右へスライドで前の月");

  // 日の画面（日付をタップした画面）でも左右スライドで前後の日へ
  await p.click('.day[data-day="2026-11-20"]'); ok(await p.isVisible(".dswipe"),"日の画面が開く");
  const dh=async()=>(await p.textContent(".sbar h2")).replace(/\s/g,"");
  eq(await dh(),"11月20日（金）","日の画面の日付");
  const dsw=async(x0,x1,yy,dy=0)=>{const cdp=await p.context().newCDPSession(p);
    await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:x0,y:yy}]});
    for(let i=1;i<=8;i++) await cdp.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:x0+(x1-x0)*i/8,y:yy+dy*i/8}]});
    await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]}); await p.waitForTimeout(400);};
  await dsw(330,60,300); eq(await dh(),"11月21日（土）","日の画面: 左へスライドで次の日");
  await dsw(60,330,300); await dsw(60,330,300); eq(await dh(),"11月19日（木）","日の画面: 右へスライドで前の日");
  await dsw(330,60,700); eq(await dh(),"11月20日（金）","日の画面: 予定のない下のほうでもスライドできる");
  await dsw(250,220,300); eq(await dh(),"11月20日（金）","日の画面: 少し動かしただけでは日が変わらない");
  await dsw(200,190,600,-200); eq(await dh(),"11月20日（金）","日の画面: 縦に動かしても日が変わらない");
  ok(await p.evaluate(()=>!document.querySelector(".dswipe").style.transform),"日の画面: スライド後に位置が戻る");
  await p.click('[data-act="dnext"]'); eq(await dh(),"11月21日（土）","日の画面: › ボタンも使える");
  await p.click('.sbar [data-view="cal"]');

  // ⑩ 探す
  await p.click('[data-view="search"]'); await p.fill("#q","まとめ");
  ok((await p.textContent("#results")).includes("4件"),"探すと4件出る");
  await p.fill("#q","<b>"); ok((await p.textContent("#results")).includes("合う予定はありません"),"記号で探しても落ちない");
  await p.click('.sbar [data-view="cal"]');

  // ⑪ 給料の画面（夜勤は「遊び」に入れたので0件のはず → バイトで入れる）
  await p.click("#fab"); await p.click('[data-dcat="c0"]'); await fill(p,"#d-start","09:00"); await fill(p,"#d-end","17:00");
  await p.click('.sbar [data-act="save"]');
  await p.click('[data-view="set"]'); await p.click("#go-pay");
  ok((await p.textContent("#pay-list")).includes("¥7,975"),"給料: 9-17のバイトが¥7,975");
  ok((await p.textContent("#pay-sum")).includes("¥48,125"),"給料: 月の合計（バイトに入れた7件）",await p.textContent("#pay-sum"));
  await p.fill("#c0-wage","1200"); await p.dispatchEvent("#c0-wage","input");
  ok((await p.textContent("#pay-sum")).includes("¥52,500"),"時給を変えるとすぐ金額が変わる",await p.textContent("#pay-sum"));
  await p.fill("#c0-wage",""); await p.dispatchEvent("#c0-wage","input");
  ok((await p.textContent("#pay-sum")).includes("¥0"),"時給を空にしても落ちない");
  await p.fill("#c0-wage","1100"); await p.dispatchEvent("#c0-wage","input");

  // ⑫ 文字の大きさ（特大）でもカレンダーがはみ出さない
  await p.click('.sbar [data-view]'); await p.click("#go-colors"); await p.click('[data-fs="xl"]');
  await p.click('.sbar [data-view]'); await p.click('.sbar [data-view="cal"]');
  ok(!(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth)),"特大の文字でも横にはみ出さない");
  ok(await p.evaluate(()=>{const g=document.querySelector(".grid").getBoundingClientRect();return g.bottom<=innerHeight+1;}),"特大の文字でも月が1画面に入る");
  ok(await legendClear(p),"特大の文字でも色の説明が＋ボタンに隠れない");
  ok(!p.errs.length,"操作中にエラーが出ない",p.errs);
  await p.context().close();

  // 小さいスマホ（iPhone SE くらい）でも色の説明が隠れない
  for(const [w,h] of [[375,667],[320,568]]){
    p=await newPage(browser,url,{now:NOW,width:w,height:h});
    if(w===375) ok(await legendClear(p),`${w}×${h}の画面でも色の説明が＋ボタンに隠れない`);
    await p.evaluate(()=>scrollTo(0,1e5)); ok(await legendClear(p),`${w}×${h}の画面: 下までスクロールすれば色の説明が全部見える`);
    await p.context().close();
  }

  // ⑬ 壊れたデータ・古いデータでも開ける（データ移行・異常系）
  for(const [name,seed] of [
    ["空のデータ",{}],
    ["種類が0個",{v:1,cats:[],events:[{id:"a",date:"2026-11-29",title:"x",type:"event",start:"09:00",end:"10:00"}]}],
    ["予定の中身が欠けている",{v:1,events:[{},{id:"b"},{id:"c",date:"2026-11-29"},{id:"d",date:"2026-11-30",type:"task"},{id:"e",date:"2026-11-28",allDay:true,endDate:"2026-12-02",title:null}]}],
    ["知らない種類の予定",{v:1,events:[{id:"a",date:"2026-11-29",title:"x",type:"event",cat:"zzz",start:"09:00",end:"10:00"}]}],
  ]){
    p=await newPage(browser,url,{now:NOW,seed});
    ok(await p.isVisible(".grid"),`壊れたデータでも開ける: ${name}`,p.errs);
    if(!(await p.isVisible(".grid"))){await p.context().close();continue;}
    p.setDefaultTimeout(5000);
    for(const m of ["week","day","list","month"]) await p.click(`[data-mode="${m}"]`);
    await p.click(".day.today"); await p.click('.sbar [data-view="cal"]');
    await p.click('[data-view="search"]'); await p.fill("#q","x"); await p.click('.sbar [data-view="cal"]');
    await p.click('[data-view="set"]'); await p.click("#go-pay"); await p.click('.sbar [data-view]'); await p.click("#go-colors");
    ok(!p.errs.length,`壊れたデータでもエラーが出ない: ${name}`,p.errs);
    await p.context().close();
  }

  // ⑭ 書き出したファイルを読み込む（機種変更）
  p=await newPage(browser,url,{now:NOW,seed:{v:1,events:[{id:"a",date:"2026-11-29",title:"移す前",type:"event",cat:"c1",start:"09:00",end:"10:00"}]}});
  await p.click('[data-view="set"]'); await p.click("#go-colors");
  const [dl]=await Promise.all([p.waitForEvent("download"),p.click('[data-act="export"]')]);
  const fs=require("fs"), file=await dl.path(); const json=fs.readFileSync(file,"utf8");
  ok(JSON.parse(json).events.length===1,"書き出したファイルに予定が入っている");
  await p.evaluate(()=>{__T.state.events=[];__T.render();});
  await p.setInputFiles("#import-file",{name:"b.json",mimeType:"application/json",buffer:Buffer.from(json)});
  ok((await toastText(p)).includes("1件の予定を読み込みました"),"書き出したファイルを読み込める");
  await p.setInputFiles("#import-file",{name:"c.json",mimeType:"application/json",buffer:Buffer.from("{壊れた")});
  ok((await toastText(p)).includes("読み込めませんでした"),"壊れたファイルは断る");
  await p.setInputFiles("#ics-file",{name:"x.ics",mimeType:"text/calendar",buffer:Buffer.from("ただの文字")});
  ok((await toastText(p)).includes("見つかりませんでした"),"予定のないicsは断る");
  ok(!p.errs.length,"読み込み中にエラーが出ない",p.errs);
  await p.context().close();
};
