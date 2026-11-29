// モンキーテスト・探索的テスト：でたらめにたくさん触っても落ちないか
const {ok}=require("./harness");
const NOW="2026-11-29T10:00:00+09:00";
module.exports=async function(browser,url,newPage){
  const STEPS=+(process.env.MONKEY||400);
  for(const seedNo of [1,2,3]){
    const p=await newPage(browser,url,{now:NOW}); p.setDefaultTimeout(1500);
    let r=seedNo*9301; const rnd=n=>{r=(r*9301+49297)%233280;return Math.floor(r/233280*n);};
    const words=["バイト","<script>x</script>","😀🎉","　","a".repeat(300),"1 9-17\n2 22-5","12/1〜12/3, 1/2","-1","99999999","",'"\'&'];
    const log=[];
    for(let i=0;i<STEPS;i++){
      const kind=rnd(10);
      try{
        if(kind<6){
          const n=await p.evaluate(()=>[...document.querySelectorAll("button,summary,label.btn,.tl-col")].filter(el=>{const b=el.getBoundingClientRect();return b.width&&b.height&&!el.disabled&&!/export|icsout|icsfile/.test(el.dataset.act||"")&&!(el.htmlFor||"").includes("file");}).length);
          if(!n) continue; const k=rnd(n);
          const t=await p.evaluate(k=>{const els=[...document.querySelectorAll("button,summary,label.btn,.tl-col")].filter(el=>{const b=el.getBoundingClientRect();return b.width&&b.height&&!el.disabled&&!/export|icsout|icsfile/.test(el.dataset.act||"")&&!(el.htmlFor||"").includes("file");});const el=els[k];el.scrollIntoView({block:"center"});const b=el.getBoundingClientRect();return {x:b.x+b.width/2,y:b.y+Math.min(b.height/2,30),s:(el.textContent||el.className).trim().slice(0,10)};},k);
          log.push("tap "+t.s); await p.mouse.click(t.x,t.y);
        } else if(kind<8){
          const n=await p.evaluate(()=>[...document.querySelectorAll("input:not([type=file]):not([type=hidden]),textarea,select")].filter(el=>el.getBoundingClientRect().width).length);
          if(!n) continue; const k=rnd(n), w=words[rnd(words.length)];
          const info=await p.evaluate(([k,w])=>{const el=[...document.querySelectorAll("input:not([type=file]):not([type=hidden]),textarea,select")].filter(el=>el.getBoundingClientRect().width)[k];
            if(el.tagName==="SELECT"){el.selectedIndex=Math.floor(Math.random()*el.options.length);}
            else if(el.type==="checkbox") el.checked=!el.checked;
            else if(el.type==="number") el.value=String(Math.floor(Math.random()*3000)-200);
            else if(el.type==="time") el.value=["00:00","09:30","23:59","12:00",""][Math.floor(Math.random()*5)];
            else if(el.type==="date") el.value=["2026-11-30","2027-02-28","2026-12-31","1999-01-01",""][Math.floor(Math.random()*5)];
            else if(el.type==="color") el.value="#"+Math.floor(Math.random()*0xffffff).toString(16).padStart(6,"0");
            else el.value=w;
            el.dispatchEvent(new Event("input",{bubbles:true})); el.dispatchEvent(new Event("change",{bubbles:true})); return el.id||el.className;},[k,w]);
          log.push("type "+info);
        } else if(kind<9){
          const g=await p.$(".swipe"); if(!g) continue; const b=await g.boundingBox(); if(!b) continue;
          const cdp=await p.context().newCDPSession(p); const y=b.y+Math.min(b.height/2,300), x0=rnd(2)?320:60, x1=x0===320?40:340;
          await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:x0,y}]});
          for(let j=1;j<=5;j++) await cdp.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:x0+(x1-x0)*j/5,y}]});
          await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]}); await cdp.detach(); log.push("swipe");
          await p.waitForTimeout(260);
        } else if(rnd(4)===0){ await p.reload(); await p.waitForFunction(()=>window.__T,null,{timeout:5000}).catch(()=>{}); log.push("reload"); }
      }catch(e){ if(!/Timeout|detached|closed|Target/.test(String(e))) throw e; }
      if(p.errs.length){ log.push("→ エラー"); break; }
    }
    if(process.env.VERBOSE) console.log("  操作",log.length,"回・予定",await p.evaluate(()=>__T.state.events.length),"件・",log.slice(-5).join(" | "));
    const alive=await p.evaluate(()=>!!document.querySelector("#view").children.length).catch(()=>false);
    ok(!p.errs.length,`モンキーテスト${seedNo}（${STEPS}回）: エラーが出ない`,{errs:p.errs.slice(0,3),last:log.slice(-12)});
    ok(alive,`モンキーテスト${seedNo}: 画面が真っ白にならない`);
    // 開き直しても起動する（保存されたデータが壊れていない）
    await p.reload(); ok(await p.waitForFunction(()=>window.__T&&document.querySelector("#view").children.length,null,{timeout:5000}).then(()=>true,()=>false),`モンキーテスト${seedNo}: 開き直せる`);
    await p.context().close();
  }
};
