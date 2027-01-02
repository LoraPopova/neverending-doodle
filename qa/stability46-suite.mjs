import {createHarness} from './suite.mjs';
function make(html,mode='hybrid'){
 const h=createHarness(html,{width:512,height:640,footer:80});
 h.input('mode',mode);h.input('capacity',100);h.input('width',3);h.input('smooth',0);h.settle();return h;
}
function pattern(h,first=0,last=100){
 const pts=[];
 for(let i=first;i<last;i++){
   const j=i%100,x=18+(j%10)*49,y=24+Math.floor(j/10)*51;
   const p=[x,y];pts.push(p);h.stroke([p,[x+28,y+3]]);
 }
 return pts;
}
const sample=(h,p)=>h.sample(p).map(n=>Math.round(n*100)/100);
const hidden=v=>v.filter(n=>n<.02).length;
const same=(a,b)=>a.length===b.length&&a.every((n,i)=>n===b[i]);
export function runStabilitySuite(html){
 const report=[];
 const check=(id,title,fn)=>{try{const [pass,details]=fn();report.push({id,title,status:pass?'PASS':'FAIL',details})}catch(e){report.push({id,title,status:'ERROR',details:String(e.stack??e)})}};
 check('S01','Five-second fade reaches its final density promptly, then stays unchanged',()=>{
   const h=make(html),p=pattern(h);h.input('fade',5);h.input('capacity',20);
   h.settle(11000);const early=sample(h,p);h.settle(280000);const late=sample(h,p);
   return [same(early,late)&&hidden(late)>10&&hidden(late)<97,{hiddenAfter11s:hidden(early),hiddenAfter291s:hidden(late),unchanged:same(early,late)}];
 });
 check('S02','Fade speed changes animation duration, not settled visibility',()=>{
   const fast=make(html),slow=make(html),p=pattern(fast),q=pattern(slow);
   fast.input('fade',1);slow.input('fade',10);fast.input('capacity',30);slow.input('capacity',30);
   fast.settle(4000);slow.settle(21000);const a=sample(fast,p),b=sample(slow,q);
   return [same(a,b)&&hidden(a)>10,{hiddenFast:hidden(a),hiddenSlow:hidden(b),equal:same(a,b)}];
 });
 check('S03','Same drawing has same density regardless of whether it was drawn at 100% or with fading enabled',()=>{
   const a=make(html),b=make(html),p=pattern(a);
   b.input('capacity',34);b.input('fade',1);const q=[];
   for(let i=0;i<100;i+=5){q.push(...pattern(b,i,i+5));b.settle(800)}
   a.input('capacity',34);a.settle(16000);b.settle(16000);const v=sample(a,p),w=sample(b,q);
   return [same(v,w)&&hidden(v)>0,{hiddenDrawAllThenLower:hidden(v),hiddenWhileDrawing:hidden(w),equal:same(v,w)}];
 });
 check('S04','Rapid changes in density and fade time converge to final density without a delayed second wave',()=>{
   const h=make(html),p=pattern(h);h.input('fade',5);
   for(const [d,f] of [[12,5],[90,1],[25,10],[100,5],[32,2]]){h.input('capacity',d);h.input('fade',f);h.settle(300)}
   h.settle(6000);const a=sample(h,p);h.settle(80000);const b=sample(h,p);
   const ref=make(html),q=pattern(ref);ref.input('fade',2);ref.input('capacity',32);ref.settle(6000);
   return [same(a,b)&&same(b,sample(ref,q)),{after6s:hidden(a),later:hidden(b),reference:hidden(sample(ref,q))}];
 });
 check('S05','Long animation frame gaps use real elapsed time rather than queuing old fade waves',()=>{
   const h=make(html),p=pattern(h);h.input('fade',5);h.input('capacity',20);h.step(16);
   h.step(12000);h.step(16);const a=sample(h,p);h.settle(200000);const b=sample(h,p);
   return [same(a,b)&&hidden(a)>10,{afterFrameGap:hidden(a),afterIdle:hidden(b)}];
 });
 check('S06','Raising density during a held short stroke restores older ink immediately',()=>{
   const h=make(html),p=pattern(h);h.input('capacity',12);h.settle(240000);const low=sample(h,p);
   h.stroke([[10,550],[40,550]],{release:false});h.input('capacity',80);h.settle(1300);const high=sample(h,p);
   h.pointer('up',[40,550]);h.settle(5000);
   return [hidden(high)<hidden(low)-5&&h.opacityAt([10,550])>.98,{before:hidden(low),duringHeldPen:hidden(high),newStroke:h.opacityAt([10,550])}];
 });
 return report;
}
