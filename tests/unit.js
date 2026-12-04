// 単体テスト・境界値テスト・異常系テスト（中の関数を1つずつ確かめる）
const {ok,eq}=require("./harness");
module.exports=async function(browser,url,newPage){
  const page=await newPage(browser,url,{seed:{v:1,cats:[],events:[]}});
  const R=await page.evaluate(()=>{
    const T=window.__T, out={}; T.setToday("2026-11-29");
    // 祝日
    const h26=T.holidaysOf(2026); out.h26=Object.keys(h26).sort().map(k=>k.slice(5)+h26[k]);
    const h24=T.holidaysOf(2024); out.h24=["02-12","05-06","08-12","09-23","11-04"].map(k=>h24["2024-"+k]);
    const h27=T.holidaysOf(2027); out.h27=[h27["2027-03-21"],h27["2027-03-22"],h27["2027-09-23"]];
    out.h25=[T.holidaysOf(2025)["2025-09-15"],T.holidaysOf(2025)["2025-09-23"],T.holidaysOf(2025)["2025-11-24"]];
    out.sp=[T.specialDay("2026-12-31"),T.specialDay("2027-01-03"),T.specialDay("2027-01-04"),T.specialDay("2026-12-30")];
    // くり返し
    const ev=(o)=>Object.assign({id:"x",type:"event",title:"t",cat:"c0",allDay:false,start:"09:00",end:"10:00",date:"2026-01-31",skip:[],doneOn:[]},o);
    out.rMonth31=["2026-02-28","2026-03-31","2026-04-30"].map(k=>T.startsOn(ev({repeat:{freq:"month"}}),k));
    out.rLeap=["2027-02-28","2028-02-29"].map(k=>T.startsOn(ev({date:"2024-02-29",repeat:{freq:"year"}}),k));
    out.rWeek2=["2026-02-07","2026-02-14","2026-02-21"].map(k=>T.startsOn(ev({repeat:{freq:"week",interval:2}}),k));
    out.rUntil=["2026-02-01","2026-02-02"].map(k=>T.startsOn(ev({repeat:{freq:"day",until:"2026-02-01"}}),k));
    out.rSkip=["2026-02-01","2026-02-02"].map(k=>T.startsOn(ev({repeat:{freq:"day"},skip:["2026-02-01"]}),k));
    out.rBefore=T.startsOn(ev({repeat:{freq:"day"}}),"2026-01-30");
    out.rIvBad=T.startsOn(ev({repeat:{freq:"day",interval:"abc"}}),"2026-02-01");
    // 何日も続く予定
    T.state.events=[ev({id:"m",allDay:true,date:"2026-12-30",endDate:"2027-01-02"})];
    out.multi=["2026-12-29","2026-12-30","2027-01-01","2027-01-02","2027-01-03"].map(k=>T.occurrencesOn(k).length);
    out.multiFlags=T.occurrencesOn("2027-01-02").map(o=>[o.first,o.last,o.multi]);
    // 給料
    const wp=Object.assign({},{wage:1100,unit:15,dir:"floor",weekendPlus:0,earlyPlus:0,nightOn:true,nightPct:25,nightStart:"22:00",nightEnd:"05:00",otOn:true,otPct:25,autoBreak:true,holOn:false,holWage:1200,breaks:[{over:6,min:45},{over:8,min:60}],raises:[]});
    const P=(s,e,date,w)=>T.shiftPay({date:date||"2026-12-01",start:s,end:e},Object.assign({},wp,w||{}));
    out.p8=P("09:00","17:00"); out.p6=P("09:00","15:00"); out.p6b=P("09:00","15:01");
    out.pMid=P("18:00","00:00"); out.pNight=P("22:00","06:00"); out.pOt=P("08:00","19:00");
    out.pWeekend=P("09:00","12:00","2026-12-05",{weekendPlus:100});
    out.pHol=P("09:00","12:00","2026-11-23",{holOn:true,holWage:1500,weekendPlus:100});
    out.pNewYear=P("09:00","12:00","2027-01-02",{holOn:true,holWage:1500});
    out.pRaise=[P("09:00","12:00","2026-11-30",{raises:[{from:"2026-12-01",wage:1200}]}).pay,P("09:00","12:00","2026-12-01",{raises:[{from:"2026-12-01",wage:1200}]}).pay];
    out.pCeil=P("09:00","10:01",null,{dir:"ceil"}).worked; out.pFloor=P("09:00","10:14").worked;
    out.pUnit0=P("09:00","10:07",null,{unit:0}).worked;
    out.pNoBreak=P("09:00","18:00",null,{autoBreak:false}).worked;
    out.pNightOwn=P("21:00","23:00",null,{nightStart:"21:00",nightEnd:"23:00"}).nightPay;
    out.pEarly=P("05:00","09:00",null,{earlyPlus:50}).earlyPay;
    out.pEmpty=P("09:00","10:00",null,{wage:""}).pay;
    // 日付の打ち込み
    out.dl=T.parseDateList("1/2, 12/1 11/29、11/28 2/29 2/30 13/1 abc 2027/1/2 3月4日 １/２（土）");
    out.dlRange=T.parseDateList("12/30〜1/2").dates; out.dlShort=T.parseDateList("3/4~6").dates;
    out.dlRev=T.parseDateList("3/6〜3/4"); out.dlLong=T.parseDateList("1/1〜6/30").bad;
    out.dlEmpty=T.parseDateList(""); out.dlNull=T.parseDateList(null);
    // 文字でまとめて入れる
    out.pt=T.parseText("1 勝 9-14\n5 勝 11:30-17\n8日 11時〜17時\n28 松 9-17\n31 9-17\n12 22-5\n３ ９：００－１２：００\nあいう","",2026,10);
    out.ptMark=T.parseText("1 勝 9-14\n28 松 9-17","勝",2026,10).length;
    out.ptBad=T.parseText("0 9-17\n5 30-31\n5 9:60-10",'',2026,10).length;
    // 時間のまちがい
    const d=o=>Object.assign({type:"event",allDay:false,start:"09:00",end:"17:00"},o);
    out.te=[T.timeErr(d()),!!T.timeErr(d({end:"09:00"})),!!T.timeErr(d({end:"08:00"})),T.timeErr(d({end:"08:00",overnight:true})),!!T.timeErr(d({start:""})),T.timeErr(d({allDay:true,end:""})),T.timeErr(d({type:"task",end:""})),T.timeErr(null)];
    // 境界値：同じ時刻はOK（その時刻だけの予定）、1分ちがい
    out.teEdge=[T.timeErr(d({end:"09:00"})),T.timeErr(d({end:"09:01"})),!!T.timeErr(d({end:"08:59"})),T.timeErr(d({start:"00:00",end:"00:00"})),T.timeErr(d({start:"23:59",end:"23:59"})),T.timeErr(d({end:"09:00",overnight:true}))];
    out.pSame=[P("09:00","09:00").pay,P("09:00","09:00").worked,P("22:00","22:00").nightPay,P("09:00","09:01",null,{unit:1}).worked,P("09:00","08:59",null,{unit:1,autoBreak:false}).worked];
    // 文字のエスケープ
    out.esc=T.esc(`<img src=x onerror="a">&'`);
    // 色
    out.mix=T.mixHex("#000000","#FFFFFF",.5); out.cn=[T.colorName("#D50000"),T.colorName("#d50000"),T.colorName("#123456")];
    out.base=T.baseColor("not-a-color").n;
    // くり返しの言葉
    out.rl=[T.repeatLabel({date:"2026-12-01",repeat:{freq:"week"}}),T.repeatLabel({date:"2026-12-01",repeat:{freq:"month",interval:3,until:"2027-06-01"}})];
    return out;
  });
  eq(R.h26,["01-01元日","01-12成人の日","02-11建国記念の日","02-23天皇誕生日","03-20春分の日","04-29昭和の日","05-03憲法記念日","05-04みどりの日","05-05こどもの日","05-06振替休日","07-20海の日","08-11山の日","09-21敬老の日","09-22国民の休日","09-23秋分の日","10-12スポーツの日","11-03文化の日","11-23勤労感謝の日"],"祝日: 2026年の一覧");
  eq(R.h24,["振替休日","振替休日","振替休日","振替休日","振替休日"],"祝日: 2024年の振替休日");
  eq(R.h27,["春分の日","振替休日","秋分の日"],"祝日: 2027年 春分が日曜→振替");
  eq(R.h25,["敬老の日","秋分の日","振替休日"],"祝日: 2025年");
  eq(R.sp,["年末年始","年末年始",null,null],"年末年始の境目（12/31〜1/3）");
  eq(R.rMonth31,[false,true,false],"毎月31日: 31日がない月は出ない");
  eq(R.rLeap,[false,true],"毎年2/29: うるう年だけ");
  eq(R.rWeek2,[false,true,false],"2週間ごと");
  eq(R.rUntil,[true,false],"くり返しの終わりの日（その日まで含む）");
  eq(R.rSkip,[false,true],"くり返しの1回だけ消す");
  eq(R.rBefore,false,"くり返し: 始まりより前は出ない");
  eq(R.rIvBad,true,"くり返し: 間隔が壊れた値でも毎回として動く");
  eq(R.multi,[0,1,1,1,0],"年をまたぐ何日も続く予定");
  eq(R.multiFlags,[[false,true,true]],"何日も続く予定の最後の日");
  eq([R.p8.brk,R.p8.worked,R.p8.pay],[45,435,7975],"給料: 9-17（8時間→45分休憩）");
  eq([R.p6.brk,R.p6.pay],[0,6600],"給料: ちょうど6時間は休憩なし（境界）");
  eq([R.p6b.brk,R.p6b.worked],[45,315],"給料: 6時間1分は45分休憩（境界）");
  eq([R.pMid.pay,Math.round(R.pMid.nightPay)],[7150,550],"給料: 18時〜24時（深夜2時間）");
  eq([R.pNight.worked,R.pNight.pay],[435,9900],"給料: 夜勤22時〜翌6時");
  eq([R.pOt.worked,Math.round(R.pOt.otPay),R.pOt.pay],[600,550,11550],"給料: 残業（8時間超）");
  eq([R.pWeekend.base,R.pWeekend.pay],[1200,3600],"給料: 土日の上乗せ");
  eq([R.pHol.base,R.pHol.pay],[1500,4500],"給料: 祝日の時給（上乗せより優先）");
  eq(R.pNewYear.base,1500,"給料: 年末年始の時給");
  eq(R.pRaise,[3300,3600],"給料: 昇給日の前日と当日");
  eq([R.pCeil,R.pFloor,R.pUnit0],[75,60,67],"給料: 切り上げ・切り捨て・単位なし");
  eq(R.pNoBreak,540,"給料: 休憩の自動差し引きオフ");
  eq(R.pNightOwn,550,"給料: 深夜の時間帯を自分で決める");
  eq(R.pEarly,150,"給料: 早朝の上乗せ（5〜8時）");
  eq(R.pEmpty,0,"給料: 時給が空でも落ちない");
  eq(R.dl.dates,["2026-11-29","2026-12-01","2027-01-02","2027-03-04","2027-11-28","2028-02-29"],"日付の打ち込み: 読める日");
  eq(R.dl.bad,["2/30","13/1","abc"],"日付の打ち込み: 読めない日を知らせる");
  eq(R.dlRange,["2026-12-30","2026-12-31","2027-01-01","2027-01-02"],"日付の打ち込み: 年をまたぐ範囲");
  eq(R.dlShort,["2027-03-04","2027-03-05","2027-03-06"],"日付の打ち込み: 3/4~6");
  eq([R.dlRev.dates.length,R.dlRev.bad],[0,["3/6〜3/4"]],"日付の打ち込み: 逆の範囲はまちがい");
  eq(R.dlLong,["1/1〜6/30"],"日付の打ち込み: 長すぎる範囲は止める");
  eq([R.dlEmpty.dates.length,R.dlNull.dates.length],[0,0],"日付の打ち込み: 空・null");
  eq(R.pt.map(x=>x.date.slice(8)+" "+x.start+"-"+x.end),["01 09:00-14:00","05 11:30-17:00","08 11:00-17:00","28 09:00-17:00","12 22:00-05:00","03 09:00-12:00"],"文字でまとめて入れる: 読み取り（31日はない月なので外す）");
  eq(R.ptMark,1,"文字でまとめて入れる: 印で絞り込む");
  eq(R.ptBad,0,"文字でまとめて入れる: ありえない日・時刻は外す");
  eq(R.te,["",false,true,"",true,"","",""],"時間のまちがいの判定");
  eq(R.teEdge,["","",true,"","",""],"境界値: 同じ時刻は警告なし・1分前はまちがい");
  eq(R.pSame,[0,0,0,1,1439],"境界値: 同じ時刻の給料は0（24時間にならない）");
  eq(R.esc,"&lt;img src=x onerror=&quot;a&quot;&gt;&amp;&#39;","文字のエスケープ（画面に変なHTMLを入れない）");
  eq(R.mix,"#808080","色を混ぜる"); eq(R.cn,["トマト","トマト","自分で選んだ色"],"色の名前"); eq(R.base,"グラファイト","壊れた色の値でも落ちない");
  eq(R.rl,["毎週火曜日","3か月ごとの1日（6/1まで）"],"くり返しの言葉");
  ok(!page.errs.length,"単体テスト中にエラーが出ない",page.errs);
  await page.context().close();
};
