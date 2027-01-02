import {readFileSync} from 'node:fs';
import {runStabilitySuite} from './stability46-suite.mjs';
const file=process.argv[2]??'adaptive46.html';
const report=runStabilitySuite(readFileSync(file,'utf8'));
for(const r of report)console.log(r.status,r.id,r.title,JSON.stringify(r.details));
console.log(report.filter(r=>r.status==='PASS').length+'/'+report.length+' pass');
if(report.some(r=>r.status!=='PASS'))process.exitCode=1;
