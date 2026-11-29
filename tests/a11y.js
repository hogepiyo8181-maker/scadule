// アクセシビリティ・コントラスト比・ユーザビリティ（押しやすさ）のテスト
const {ok,eq}=require("./harness");
const NOW="2026-11-29T10:00:00+09:00";
const COLORS=["#D50000","#E67C73","#F4511E","#F6BF26","#33B679","#0B8043","#039BE5","#3F51B5","#7986CB","#8E24AA","#616161"];
// 11色すべての種類・終日・何日も・タスク・祝日が入ったデータ
const seed={v:1,cats:COLORS.map((h,i)=>({id:"k"+i,name:"色"+i,color:h,pay:i===2})),events:[
  ...COLORS.map((h,i)=>({id:"a"+i,type:"event",title:"終日"+i,cat:"k"+i,allDay:true,date:`2026-11-${String(2+i*2).padStart(2,"0")}`,endDate:i%3?"":`2026-11-${String(3+i*2).padStart(2,"0")}`,skip:[],doneOn:[]})),
  ...COLORS.map((h,i)=>({id:"t"+i,type:"event",title:"時間"+i,cat:"k"+i,allDay:false,date:`2026-11-${String(2+i*2).padStart(2,"0")}`,start:"10:00",end:"11:00",skip:[],doneOn:[]})),
  ...COLORS.map((h,i)=>({id:"w"+i,type:"event",title:"週"+i,cat:"k"+i,allDay:i%2===0,date:"2026-11-29",endDate:"",start:`${String(8+i).padStart(2,"0")}:00`,end:`${String(9+i).padStart(2,"0")}:00`,skip:[],doneOn:[]})),
  {id:"x",type:"task",title:"やること",cat:"k3",allDay:false,date:"2026-11-29",start:"12:00",end:"12:00",skip:[],doneOn:[]}]};
// 見えている文字の、文字色と後ろの色のコントラスト比を全部調べる
const audit=()=>{
  const parse=s=>{let m=s.match(/rgba?\(([^)]+)\)/); if(m){const v=m[1].split(/[ ,\/]+/).filter(Boolean).map(Number);return [v[0],v[1],v[2],v[3]===undefined?1:v[3]];}
    m=s.match(/color\(srgb ([^)]+)\)/); if(m){const v=m[1].split(/[ \/]+/).filter(Boolean).map(Number);return [v[0]*255,v[1]*255,v[2]*255,v[3]===undefined?1:v[3]];} return null;};
  const lum=c=>{const a=c.slice(0,3).map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return .2126*a[0]+.7152*a[1]+.0722*a[2];};
  const over=(top,bot)=>[0,1,2].map(i=>top[i]*top[3]+bot[i]*(1-top[3])).concat(1);
  const bgOf=el=>{const stack=[];for(let e=el;e;e=e.parentElement){const c=parse(getComputedStyle(e).backgroundColor);if(c&&c[3]>0){stack.push(c);if(c[3]>=1)break;}}
    let b=[255,255,255,1]; for(let i=stack.length-1;i>=0;i--) b=over(stack[i],b); return b;};
  const out=[];
  document.querySelectorAll("body *").forEach(el=>{
    if(![...el.childNodes].some(n=>n.nodeType===3&&n.textContent.trim())) return;
    const r=el.getBoundingClientRect(); if(!r.width||!r.height||r.bottom<0||r.top>innerHeight) return;
    const cs=getComputedStyle(el); if(cs.visibility==="hidden") return;
    if(el.closest(".done,.out,[disabled],.peek,[aria-hidden=true],.sp")) return; // わざと薄くしているもの・見えない複製
    let fg=parse(cs.color); if(!fg) return; const bg=bgOf(el); fg=over(fg,bg);
    const ratio=(Math.max(lum(fg),lum(bg))+.05)/(Math.min(lum(fg),lum(bg))+.05);
    const px=parseFloat(cs.fontSize), large=px>=24||(px>=18.66&&+cs.fontWeight>=700);
    if(ratio<(large?3:4.5)) out.push({t:el.textContent.trim().slice(0,12),ratio:+ratio.toFixed(2),cls:el.className,color:cs.color});
  });
  return out;
};
const names=()=>{
  const bad=[];
  document.querySelectorAll("button,input,select,textarea,a[href]").forEach(el=>{
    if(el.closest("[aria-hidden=true],.peek")||el.type==="hidden"||el.hidden||el.tabIndex<0) return;
    const lab=el.getAttribute("aria-label")||el.getAttribute("title")||(el.id&&document.querySelector(`label[for="${el.id}"]`))||el.closest("label")||(el.tagName!=="INPUT"&&el.tagName!=="SELECT"&&el.tagName!=="TEXTAREA"&&el.textContent.trim());
    if(!lab) bad.push(el.outerHTML.slice(0,80));
  });
  return bad;
};
const small=()=>[...document.querySelectorAll("button,input,select,a[href],label.btn")].filter(el=>{
  if(el.closest(".grid,.mini,.peek,[aria-hidden=true],.tl-col,.tl-ac,.sp,label,.hint")||el.hidden||el.type==="hidden") return false;
  const r=el.getBoundingClientRect(); return r.width&&r.height&&(r.width<24||r.height<24);}).map(el=>(el.textContent.trim()||el.getAttribute("aria-label")||el.className).slice(0,15));
module.exports=async function(browser,url,newPage){
  for(const scheme of ["light","dark"]){
    const p=await newPage(browser,url,{now:NOW,seed,scheme}); const tag=scheme==="light"?"明るい画面":"暗い画面";
    eq(await p.getAttribute("html","lang"),"ja","文書の言語が日本語");
    const screens=[["月",async()=>{}],["週",()=>p.click('[data-mode="week"]')],["日",()=>p.click('[data-mode="day"]')],["一覧",()=>p.click('[data-mode="list"]')],
      ["日の画面",async()=>{await p.click('[data-mode="month"]');await p.click('.day.today');}],
      ["予定を入れる",async()=>{await p.click('.sbar [data-view="cal"]');await p.click("#fab");}],
      ["設定",async()=>{await p.click('[data-act="cancel"]');await p.click('[data-view="set"]');}],
      ["給料",()=>p.click("#go-pay")],["色と種類",async()=>{await p.click('.sbar [data-view]');await p.click("#go-colors");}]];
    ok(await p.evaluate(()=>{const f=document.querySelector("#fab").getBoundingClientRect();return [...document.querySelectorAll(".legend span,.legend button")].every(el=>{const r=el.getBoundingClientRect();return r.bottom<=f.top||r.right<=f.left;});}),`${tag}: 種類が11個でも色の説明が＋ボタンに隠れない`);
    for(const [name,act] of screens){
      await act(); await p.waitForTimeout(80);
      const lowAll=await p.evaluate(audit); const low=lowAll.filter(x=>x.ratio<3), mid=lowAll.filter(x=>x.ratio>=3);
      ok(!low.length,`${tag}・${name}: 文字のコントラスト比が3以上`,low.slice(0,6));
      ok(!mid.length,`${tag}・${name}: 文字のコントラスト比が4.5以上（WCAG AA）`,mid.slice(0,6));
      if(scheme==="light"){
        const nb=await p.evaluate(names); ok(!nb.length,`${name}: ボタンや入力欄に名前がある（読み上げ）`,nb.slice(0,4));
        const sm=await p.evaluate(small); ok(!sm.length,`${name}: 押す所が24px以上`,sm.slice(0,8));
      }
    }
    ok(!p.errs.length,`${tag}: エラーが出ない`,p.errs);
    await p.context().close();
  }
  // 動きを減らす設定のとき、入力画面がアニメーションしない
  const p=await newPage(browser,url,{now:NOW,seed,reduced:"reduce"});
  await p.click("#fab"); ok(!(await p.evaluate(()=>document.querySelector("#view").classList.contains("sheet-in"))),"動きを減らす設定を守る");
  // キーボードだけで予定を入れられる
  await p.click('[data-act="cancel"]'); await p.focus("#fab"); await p.keyboard.press("Enter"); await p.waitForSelector("#d-title");
  for(let i=0;i<20&&await p.evaluate(()=>document.activeElement.id!=="d-title");i++) await p.keyboard.press("Tab");
  await p.keyboard.type("キーボード"); await p.focus('.sbar [data-act="save"]'); await p.keyboard.press("Enter");
  ok(await p.evaluate(()=>__T.state.events.some(e=>e.title==="キーボード")),"キーボードだけで予定を入れられる");
  await p.context().close();
};
