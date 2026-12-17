// まとめて実行： node tests/run.js
const {serve,newPage,report,chromium}=require("./harness");
(async()=>{
  const {srv,url}=await serve(); const browser=await chromium.launch();
  const only=process.argv[2];
  for(const name of ["unit","ics","e2e","accounts","cloud","a11y","monkey"]){
    if(only&&only!==name) continue;
    let mod; try{mod=require("./"+name);}catch(e){if(e.code==="MODULE_NOT_FOUND") continue; throw e;}
    console.log("▶ "+name); await mod(browser,url,newPage);
  }
  await browser.close(); srv.close();
  process.exit(report()?1:0);
})().catch(e=>{console.error(e);process.exit(2);});
