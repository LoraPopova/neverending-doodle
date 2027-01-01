import {readFileSync} from 'node:fs';
import {runFocusSuite} from './focus40-suite.mjs';
const file=process.argv[2]??'adaptive40.html';
const report=runFocusSuite(readFileSync(file,'utf8'));
let profile=null;
for(const r of report){
  if(profile!==r.profile){profile=r.profile;console.log('\n'+profile+' — Creative Focus')}
  console.log(r.status,r.id,r.title,JSON.stringify(r.details));
}
console.log('\n'+report.filter(r=>r.status==='PASS').length+'/'+report.length+' passed');
if(report.some(r=>r.status!=='PASS'))process.exitCode=1;
