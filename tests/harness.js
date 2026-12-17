// テスト用の共通部分：アプリのファイルを手元で配信し、Chromium（スマホの大きさ）で開く
const http=require("http"), fs=require("fs"), path=require("path");
const {chromium,webkit,firefox}=require("playwright");
const ROOT=path.join(__dirname,"..");
const TYPES={".html":"text/html; charset=utf-8",".js":"text/javascript",".svg":"image/svg+xml",".png":"image/png",".webmanifest":"application/manifest+json"};
// テストのときだけ、中の関数を window.__T から呼べるようにする
const HOOK=`window.__T={state,save,load,render,go,openEdit,saveDraft,holidaysOf,holiday,specialDay,startsOn,occurrencesOn,allDayLanes,shiftPay,wageOn,monthTotals,monthShifts,parseDateList,parseText,timeErr,parseIcs,icsToEvents,icsWhen,icsDur,rrMatch,rrExpand,toIcs,esc,addDays,diffDays,mixHex,baseColor,colorName,repeatLabel,moveEvent,useAcc,viewEvents,A,accData,cloud,cloudData,cloudSend,cloudBody,cloudOK,GAS_CODE,setToday:k=>{TODAY=k}};\n})();`;
function serve(){
  return new Promise(res=>{
    const srv=http.createServer((q,r)=>{
      let p=decodeURIComponent(q.url.split("?")[0]); if(p==="/") p="/index.html";
      const f=path.join(ROOT,p); if(!f.startsWith(ROOT)||!fs.existsSync(f)){r.writeHead(404);r.end();return;}
      let body=fs.readFileSync(f);
      if(p==="/index.html"){ const s=body.toString(); const i=s.lastIndexOf("})();"); body=s.slice(0,i)+HOOK+s.slice(i+5); }
      r.writeHead(200,{"content-type":TYPES[path.extname(f)]||"application/octet-stream"}); r.end(body);
    }).listen(0,()=>res({srv,url:`http://127.0.0.1:${srv.address().port}/`}));
  });
}
let pass=0, fail=0; const fails=[];
function ok(cond,name,info){ if(cond) pass++; else {fail++; fails.push(name+(info!==undefined?"  → "+JSON.stringify(info):""));} }
function eq(a,b,name){ ok(JSON.stringify(a)===JSON.stringify(b),name,{got:a,want:b}); }
async function newPage(browser,url,{seed,tz="Asia/Tokyo",now,width=390,height=844,scheme="light",reduced}={}){
  const ctx=await browser.newContext({viewport:{width,height},hasTouch:true,isMobile:browser.browserType().name()==="chromium",timezoneId:tz,locale:"ja-JP",colorScheme:scheme,reducedMotion:reduced||"no-preference"});
  if(now) await ctx.addInitScript(`{const T=${+new Date(now)};const D=Date;class F extends D{constructor(...a){super(...(a.length?a:[T]))}static now(){return T}};globalThis.Date=F;}`);
  if(seed!==undefined) await ctx.addInitScript(`if(!sessionStorage.seeded){sessionStorage.seeded=1;localStorage.setItem("irodori-shift-v1",${JSON.stringify(JSON.stringify(seed))});}`);
  const page=await ctx.newPage(); const errs=[];
  page.on("pageerror",e=>errs.push(String(e))); page.on("console",m=>{if(m.type()==="error") errs.push(m.text());});
  await page.goto(url); await page.waitForFunction(()=>window.__T,null,{timeout:5000}).catch(()=>errs.push("アプリが起動しませんでした"));
  page.errs=errs; return page;
}
function report(){
  console.log(`\n合格 ${pass} / 不合格 ${fail}`); fails.forEach(f=>console.log("  ✗ "+f));
  return fail;
}
module.exports={serve,ok,eq,newPage,report,chromium,webkit,firefox};
