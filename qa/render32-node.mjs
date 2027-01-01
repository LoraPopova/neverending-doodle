// Optional local real-pixel suite: npm install @napi-rs/canvas
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
const {createCanvas}=createRequire(import.meta.url)('@napi-rs/canvas');
import {runRenderSuite} from './render32.mjs';
const file=process.argv[2]??'adaptive32.html',html=readFileSync(file,'utf8');
for(const injectOverdraw of [false,true]){
  const report=runRenderSuite(html,createCanvas,{injectOverdraw});
  console.log('\n'+file+' — '+(injectOverdraw?'deliberate join overdraw':'native rasterization'));
  for(const r of report)console.log(r.status,r.id,r.title,JSON.stringify(r.details));
  console.log(report.filter(r=>r.status==='PASS').length+'/'+report.length+' pass');
  if(report.some(r=>r.status!=='PASS'))process.exitCode=1;
}
