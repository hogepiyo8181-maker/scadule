// データ移行テスト（Googleカレンダーから移す・iPhoneのカレンダーへ書き出す）
const {ok,eq}=require("./harness");
module.exports=async function(browser,url,newPage){
  const page=await newPage(browser,url,{seed:{v:1,cats:[],events:[]}});
  const R=await page.evaluate(()=>{
    const T=window.__T, out={}; T.setToday("2026-11-29");
    const cal=s=>T.parseIcs("BEGIN:VCALENDAR\r\nX-WR-CALNAME:仕事\r\n"+s+"END:VCALENDAR\r\n","x.ics");
    const ve=s=>"BEGIN:VEVENT\r\n"+s+"END:VEVENT\r\n";
    // ふつうの予定（UTC）・終日・何日も・時間帯つき・DURATION・中止・折り返し
    const c=cal(
      ve("UID:a\r\nDTSTART:20261201T000000Z\r\nDTEND:20261201T030000Z\r\nSUMMARY:バイト\\, 駅前\; 2F\r\nLOCATION:駅前\r\nDESCRIPTION:1行目\\n2行目\r\nBEGIN:VALARM\r\nDESCRIPTION:アラーム\r\nEND:VALARM\r\n")+
      ve("UID:b\r\nDTSTART;VALUE=DATE:20261224\r\nDTEND;VALUE=DATE:20261227\r\nSUMMARY:旅行\r\n")+
      ve("UID:c\r\nDTSTART;TZID=America/New_York:20261201T190000\r\nDURATION:PT1H30M\r\nSUMMARY:海外\r\n")+
      ve("UID:d\r\nDTSTART:20261202T100000\r\nDTEND:20261202T110000\r\nSTATUS:CANCELLED\r\nSUMMARY:中止\r\n")+
      ve("UID:e\r\nDTSTART:20261203T100000\r\nDTEND:20261203T110000\r\nSUMMARY:とても長い名前とても長い名前とて\r\n も長い名前\r\n")+
      ve("UID:f\r\nDTSTART:20261204T220000\r\nDTEND:20261205T060000\r\nSUMMARY:夜勤\r\n"));
    out.name=c.name;
    const evs=T.icsToEvents(c,"all"); out.evs=evs.map(e=>[e.title,e.date,e.endDate,e.allDay,e.allDay?"":e.start+"-"+e.end,e.place,e.memo]);
    // くり返し
    const r=cal(
      ve("UID:r1\r\nDTSTART:20261201T090000\r\nDTEND:20261201T100000\r\nRRULE:FREQ=WEEKLY;BYDAY=TU,TH;UNTIL=20261231T000000Z\r\nEXDATE:20261208T090000\r\nSUMMARY:週2\r\n")+
      ve("UID:r2\r\nDTSTART:20261201T090000\r\nDTEND:20261201T100000\r\nRRULE:FREQ=MONTHLY;BYDAY=-1FR;COUNT=3\r\nSUMMARY:最終金曜\r\n")+
      ve("UID:r3\r\nDTSTART:20261201T090000\r\nDTEND:20261201T100000\r\nRRULE:FREQ=DAILY;COUNT=3\r\nSUMMARY:3日\r\n")+
      ve("UID:r3\r\nRECURRENCE-ID:20261202T090000\r\nDTSTART:20261202T150000\r\nDTEND:20261202T160000\r\nSUMMARY:3日（移動）\r\n"));
    const re=T.icsToEvents(r,"all");
    out.r1=re.filter(e=>e.title==="週2").map(e=>[e.date,e.repeat&&e.repeat.freq,e.repeat&&e.repeat.until,e.skip.join()]);
    out.r2=re.filter(e=>e.title==="最終金曜").map(e=>e.date);
    out.r3=re.filter(e=>e.title.startsWith("3日")).map(e=>[e.title,e.date,e.start,e.repeat?e.repeat.until:"",(e.skip||[]).join()]);
    out.dur=[T.icsDur("PT1H30M"),T.icsDur("P1D"),T.icsDur("P1W"),T.icsDur("garbage")];
    out.bad=T.icsToEvents(T.parseIcs("これはicsではありません","a.ics"),"all").length;
    out.badWhen=T.icsWhen({v:"2026",p:{}});
    // 書き出し→読み込み（ぐるっと一周しても同じ）
    T.state.cats=[{id:"c0",name:"バイト",color:"#F4511E",pay:true},{id:"c1",name:"遊び",color:"#33B679",pay:false}];
    T.state.events=[
      {id:"x1",type:"event",title:"会議; 打合せ, A\\B",memo:"持ち物\nペン",place:"駅前; 2F",cat:"c1",allDay:false,date:"2026-11-30",start:"10:00",end:"11:30",skip:[],doneOn:[]},
      {id:"x2",type:"event",title:"夜勤",cat:"c0",allDay:false,date:"2026-12-01",start:"22:00",end:"06:00",skip:[],doneOn:[]},
      {id:"x3",type:"event",title:"旅行",cat:"c1",allDay:true,date:"2026-12-02",endDate:"2026-12-04",skip:[],doneOn:[]},
      {id:"x4",type:"task",title:"提出",cat:"c1",allDay:false,date:"2026-11-29",start:"23:45",end:"23:45",skip:[],doneOn:[]},
      {id:"x5",type:"event",title:"毎週",cat:"c1",allDay:false,date:"2026-11-29",start:"09:00",end:"10:00",repeat:{freq:"week"},skip:[],doneOn:[]},
      {id:"x6",type:"event",title:"あ".repeat(60),cat:"c1",allDay:true,date:"2026-12-05",skip:[],doneOn:[]},
      {id:"x7",type:"event",title:"集合",cat:"c1",allDay:false,date:"2026-12-03",start:"08:00",end:"08:00",skip:[],doneOn:[]}];
    const x=T.toIcs(14); out.n=x.n; out.raw=x.text;
    out.lineBytes=Math.max(...x.text.split("\r\n").map(l=>new TextEncoder().encode(l).length));
    const back=T.icsToEvents(T.parseIcs(x.text,"s.ics"),"all");
    out.back=back.map(e=>[e.title,e.date,e.endDate,e.allDay?"":e.start+"-"+e.end,e.place,e.memo]).sort((a,b)=>(a[1]+a[0]).localeCompare(b[1]+b[0]));
    return out;
  });
  eq(R.name,"仕事","移す: カレンダーの名前");
  eq(R.evs,[
    ["バイト, 駅前; 2F","2026-12-01","",false,"09:00-12:00","駅前","1行目\n2行目"],
    ["旅行","2026-12-24","2026-12-26",true,"","",""],
    ["海外","2026-12-02","",false,"09:00-10:30","",""],
    ["とても長い名前とても長い名前とても長い名前","2026-12-03","",false,"10:00-11:00","",""],
    ["夜勤","2026-12-04","",false,"22:00-06:00","",""]],"移す: 時差・終日・何日も・中止・折り返し・アラームを正しく読む");
  eq(R.r1,[["2026-12-01","week","2026-12-31","2026-12-08"],["2026-12-03","week","2026-12-31","2026-12-08"]],"移す: 毎週火木（1回だけ消した日つき）");
  eq(R.r2,["2026-12-25","2027-01-29","2027-02-26"],"移す: 毎月最終金曜を3回");
  eq(R.r3,[["3日（移動）","2026-12-02","15:00","",""],["3日","2026-12-01","09:00","2026-12-03","2026-12-02"]],"移す: 3回だけ・1回だけ時間を動かした回");
  eq(R.dur,[5400000,86400000,604800000,0],"移す: 長さ（DURATION）の読み取り");
  eq(R.bad,0,"移す: ics でないファイルでも落ちない"); eq(R.badWhen,null,"移す: 壊れた日時でも落ちない");
  eq(R.n,8,"書き出す: 2週間分の回数（毎週は2回）");
  ok(/DTSTART:20261203T080000\r\nDTEND:20261203T080000/.test(R.raw),"書き出す: 同じ時刻の予定は次の日にならない",(R.raw.match(/DTSTART:20261203[^]*?DTEND:\d+T\d+/)||[""])[0]);
  eq(R.back.find(x=>x[0]==="集合"),["集合","2026-12-03","","08:00-08:00","",""],"書き出し→読み込み: 同じ時刻の予定");
  ok(R.lineBytes<=75,"書き出す: 1行75バイト以内",R.lineBytes);
  const BS=String.fromCharCode(92);
  ok(R.raw.includes("SUMMARY:会議"+BS+"; 打合せ"+BS+", A"+BS+BS+"B"),"書き出す: ; , と記号をきまりどおりに書く（iPhoneで名前が切れない）",R.raw.match(/SUMMARY:会議[^\r]*/)[0]);
  ok(R.raw.includes("LOCATION:駅前"+BS+"; 2F"),"書き出す: 場所の ; もきまりどおり");
  const g=R.back.find(x=>x[0].startsWith("会議"));
  eq(g,["会議; 打合せ, A\\B","2026-11-30","","10:00-11:30","駅前; 2F","持ち物\nペン"],"書き出し→読み込みで中身が変わらない");
  eq(R.back.find(x=>x[0]==="夜勤"),["夜勤","2026-12-01","","22:00-06:00","",""],"書き出し→読み込み: 夜勤");
  eq(R.back.find(x=>x[0]==="旅行"),["旅行","2026-12-02","2026-12-04","","",""],"書き出し→読み込み: 何日も続く予定");
  ok(!page.errs.length,"移行テスト中にエラーが出ない",page.errs);
  await page.context().close();
};
