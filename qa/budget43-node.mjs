import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {runBudgetSuite} from './budget43-suite.mjs';
const {createCanvas}=createRequire(import.meta.url)('@napi-rs/canvas');
const file=process.argv[2]??'adaptive43.html';
const report=runBudgetSuite(readFileSync(file,'utf8'),createCanvas);
for(const r of report)console.log(r.status,r.id,r.title,JSON.stringify(r.details));
console.log(report.filter(r=>r.status==='PASS').length+'/'+report.length+' pass');
if(report.some(r=>r.status!=='PASS'))process.exitCode=1;
