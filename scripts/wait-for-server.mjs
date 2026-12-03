const url=process.env.PG_TEST_APP_URL||process.env.APP_URL;
if(!url)throw Error('Set APP_URL');
let ready=false;
for(let i=0;i<60;i++){
 try{const r=await fetch(url+'/api/health',{signal:AbortSignal.timeout(1000)});if(r.ok){ready=true;break;}}catch{}
 await new Promise(resolve=>setTimeout(resolve,1000));
}
if(!ready)throw Error('Next.js did not become ready within 60 attempts');
