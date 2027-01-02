import {createHarness} from './suite.mjs';
function make(html,canvasFactory,mode='hybrid'){
 const h=createHarness(html,{width:512,height:640,footer:80,canvasFactory});
 h.input('mode',mode);h.input('capacity',100);h.input('width',5);h.input('smooth',0);h.settle();return h;
}
const sample=(h,p)=>p.map(([x,y])=>Math.round(h.readPixel(x,y)[3]/255*100)/100);
const ordered=v=>v.every((n,i)=>i===0||n>=v[i-1]-.02);
function addLine(h,points,p,q){points.push(p);h.stroke([p,q]);}
function patterned(h){
 const p=[];
 for(const [x,y] of [[25,40],[205,40],[395,40],[25,135],[205,135],[395,135]])
  addLine(h,p,[x,y],[x+65,y]);
 for(let i=0;i<8;i++)addLine(h,p,[25,285+i*20],[155,285+i*20]);
 for(let i=0;i<4;i++)addLine(h,p,[335,300+i*45],[470,300+i*45]);
 return p;
}
export function runRecentSuite(html,canvasFactory){
 const report=[];
 const check=(id,title,fn)=>{try{const [pass,details]=fn();report.push({id,title,status:pass?'PASS':'FAIL',details})}catch(e){report.push({id,title,status:'ERROR',details:String(e.stack??e)})}};
 check('R01','Old sparse strokes fade before a younger dense cluster, including during fade',()=>{
  const h=make(html,canvasFactory),p=patterned(h);
  h.input('fade',5);h.input('capacity',10);h.settle(800);
  const first=sample(h,p);
  h.settle(65000);const final=sample(h,p);
  return [first.some(v=>v<.95)&&ordered(first)&&ordered(final)&&final.slice(-4).every(v=>v>.98),{first,final}];
 });
 check('R02','Four newest independent gestures survive even when they exceed density budget',()=>{
  const h=make(html,canvasFactory,'renewal'),p=[];
  for(let i=0;i<9;i++)addLine(h,p,[32,28+i*58],[480,28+i*58]);
  h.input('capacity',10);h.settle(20000);const v=sample(h,p);
  return [v.slice(-4).every(n=>n>.98)&&v.slice(0,-4).some(n=>n<.01)&&ordered(v),{v}];
 });
 check('R03','Lowering and raising density repeatedly respects chronological order and restores artwork',()=>{
  const h=make(html,canvasFactory),p=patterned(h);h.settle();const before=h.readPixels().data;
  const levels=[60,30,10,30,60,100,10],snap=[];
  for(const d of levels){h.input('capacity',d);h.settle(30000);snap.push(sample(h,p));if(d===100){const after=h.readPixels().data;if(after.some((v,i)=>v!==before[i]))throw Error('Restored pixel image differs')}}
  return [snap.every(v=>ordered(v)&&v.slice(-4).every(n=>n>.98))&&[0,1,2].every((i)=>snap[i].every((v,j)=>v===snap[[4,3,6][i]][j])),{hidden:snap.map(v=>v.filter(n=>n<.01).length),levels,ordered:snap.map(ordered),newest:snap.map(v=>v.slice(-4))}];
 });
 check('R04','Newest end of a long line remains visible as subsequent small marks are added',()=>{
  const h=make(html,canvasFactory);const p=[];
  for(let r=0;r<7;r++){for(let j=0;j<=96;j++)p.push([r%2?485-458*j/96:27+458*j/96,35+r*68])}
  h.stroke(p);h.input('capacity',10);h.settle(22000);
  const tail=p.at(-1),v1=sample(h,[p[0],tail]);const q=[];
  for(let i=0;i<3;i++){addLine(h,q,[60+i*90,530],[95+i*90,530]);h.settle(3000)}
  const v2=sample(h,[tail,...q]);
  return [v1[0]<.02&&v1[1]>.98&&v2.every(n=>n>.98),{before:v1,after:v2}];
 });
 check('R05','Undo restores protection to the new last four gestures under low density',()=>{
  const h=make(html,canvasFactory,'renewal'),p=[];
  for(let i=0;i<9;i++)addLine(h,p,[20,24+i*58],[480,24+i*58]);
  h.input('capacity',10);h.settle(20000);
  h.click('undo');h.click('undo');h.settle(20000);const v=sample(h,p);
  return [v.slice(3,7).every(n=>n>.98)&&v.slice(7).every(n=>n<.02)&&ordered(v.slice(0,7)),{v}];
 });
 check('R06','Explicit manual zone may still remove a recent mark, and Undo restores it',()=>{
  const h=make(html,canvasFactory);h.stroke([[250,250],[290,250]]);h.settle();
  h.click('zone');h.pointer('down',[270,250]);h.pointer('up',[270,250]);h.settle(2000);
  const removed=sample(h,[[270,250]])[0];h.click('undo');h.settle(2000);const restored=sample(h,[[270,250]])[0];
  return [removed<.02&&restored>.98,{removed,restored}];
 });
 return report;
}
