import {readFileSync} from 'node:fs';
import {runSuite} from './suite.mjs';
const file=process.argv[2]??'adaptive23.html';
const html=readFileSync(file,'utf8');
const reports=[
  {name:'tablet landscape',options:{width:1024,height:768,footer:88}},
  {name:'tablet portrait',options:{width:768,height:1024,footer:104}},
].map(({name,options})=>({name,results:runSuite(html,options)}));
for(const {name,results} of reports){
  console.log('\n'+name+' — '+file);
  for(const r of results) console.log(r.status.padEnd(5),r.id,r.title,JSON.stringify(r.evidence));
  console.log(results.filter(r=>r.status==='PASS').length+'/'+results.length+' pass');
}
if(reports.some(r=>r.results.some(t=>t.status!=='PASS')))process.exitCode=1;
