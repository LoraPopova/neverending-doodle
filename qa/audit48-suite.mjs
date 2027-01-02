import {createHarness} from './audit48-harness.mjs';
function make(html,canvasFactory=null,opts={}){
 const h=createHarness(html,{width:512,height:640,footer:80,audit:true,canvasFactory,...opts});
 h.input('mode','hybrid');h.input('capacity',100);h.input('width',3);h.input('smooth',0);h.settle();return h;
}
const alpha=(h,x,y)=>h.readPixel(x,y)[3]/255;
const rnd=n=>Math.round(n*100)/100;
function diff(a,b){if(a.length!==b.length)return -1;let n=0;for(let i=0;i<a.length;i++)if(Math.abs(a[i]-b[i])>4)n++;return n}
function zone(h,x,y,r){h.click('zone');h.pointer('down',[x,y]);if(r)h.pointer('move',[x+r,y]);h.pointer('up',[x+r,y]);h.settle(2000)}
function assertIndex(h){const s=h.inspect();if(s.sum!==s.union||s.mismatches.length)throw Error('Marginal index mismatch: '+JSON.stringify(s.mismatches.slice(0,10)));if(s.alpha.some(v=>!Number.isFinite(v)||v<0||v>1))throw Error('Invalid alpha');return s}
function manualPattern(h){
  h.input('mode','renewal');const p=[];
  for(let i=0;i<5;i++){const y=28+i*26;p.push([20,y]);h.stroke([[20,y],[480,y]])}
  for(let i=0;i<15;i++){const y=272+i*12;h.stroke([[145,y],[370,y]])}
  h.settle();return p;
}
export function runAuditSuite(html,canvasFactory){
 const report=[];
 const check=(id,title,fn)=>{try{const [pass,details]=fn();report.push({id,title,status:pass?'PASS':'FAIL',details})}catch(e){report.push({id,title,status:'ERROR',details:String(e.stack??e)})}};
 check('A01','A manually cleared zone no longer consumes the automatic space budget',()=>{
   const h=make(html,canvasFactory),p=manualPattern(h);
   zone(h,257,358,145);
   const clear=alpha(h,257,332);h.input('capacity',26);h.settle(11000);
   const v=p.map(([x,y])=>rnd(alpha(h,100,y)));
   return [clear<.02&&v.every(n=>n>.98),{clear:rnd(clear),remote:v,hidden: h.inspect().target.filter(n=>n<.01).length}];
 });
 check('A02','Manual zone and density reversal are monotone, Undo and Show all restore exact pixels',()=>{
   const h=make(html,canvasFactory);manualPattern(h);const all=h.readPixels().data;
   zone(h,257,358,145);const levels=[20,40,60,80,95,100];let prev=null,violations=0,hidden=[];
   for(const d of levels){h.input('capacity',d);h.settle(11000);const s=assertIndex(h);hidden.push(s.target.filter(n=>n<.01).length);if(prev)for(let i=0;i<s.target.length;i++)if(s.target[i]<prev[i]-.001)violations++;prev=s.target;}
   const restore=diff(all,h.readPixels().data);h.click('undo');h.settle();const undo=diff(all,h.readPixels().data);
   return [violations===0&&restore===0&&undo===0,{violations,hidden,restore,undo}];
 });
 check('A03','Real pen takes priority over an overlapping touch without leaving a palm mark',()=>{
   const h=make(html,canvasFactory);
   h.stroke([[20,30],[50,30]]);
   h.pointer('down',[60,420],{pointerId:11,pointerType:'touch'});
   h.pointer('move',[82,440],{pointerId:11,pointerType:'touch'});
   h.pointer('down',[220,100],{pointerId:22,pointerType:'pen'});
   h.pointer('move',[320,100],{pointerId:22,pointerType:'pen'});
   h.pointer('up',[82,440],{pointerId:11,pointerType:'touch'});
   h.pointer('up',[320,100],{pointerId:22,pointerType:'pen'});
   h.settle();const s=assertIndex(h);
   const old=alpha(h,35,30),palm=alpha(h,70,429),pen=alpha(h,270,100);
   h.click('undo');h.settle();const afterUndo=alpha(h,270,100);
   return [old>.98&&palm<.02&&pen>.98&&afterUndo<.02&&s.ids.length===2,{old:rnd(old),palm:rnd(palm),pen:rnd(pen),afterUndo:rnd(afterUndo),strokes:s.ids.length}];
 });
 check('A04','Captured pen clips at canvas boundary; nothing is drawn under the toolbar',()=>{
   const h=make(html,canvasFactory);
   h.pointer('down',[180,480],{pointerType:'pen'});h.pointer('move',[180,520],{pointerType:'pen'});
   h.pointer('move',[180,590],{pointerType:'pen',getCoalescedEvents:()=>[{clientX:180,clientY:548}]});
   h.pointer('up',[180,590],{pointerType:'pen'});
   h.settle();const edge=alpha(h,180,557),before=h.inspect().ids.length;
   h.pointer('down',[250,590]);h.pointer('move',[300,600]);h.pointer('up',[300,600]);h.settle();
   const s=assertIndex(h);
   return [edge>.95&&before===s.ids.length&&h.height()===560,{edge:rnd(edge),strokes:s.ids.length,canvasHeight:h.height()}];
 });
 check('A05','Pointercancel/lost pointer capture releases the mark and allows a new stroke',()=>{
   const h=make(html,canvasFactory);h.pointer('down',[40,50],{pointerId:3,pointerType:'pen'});h.pointer('move',[100,50],{pointerId:3,pointerType:'pen'});h.pointer('cancel',[100,50],{pointerId:3,pointerType:'pen'});
   h.pointer('lostpointercapture',[100,50],{pointerId:3,pointerType:'pen'});h.stroke([[40,100],[100,100]]);h.settle();
   const s=assertIndex(h);return [s.active===null&&s.ids.length===2&&alpha(h,70,50)>.98&&alpha(h,70,100)>.98,{strokes:s.ids.length,active:s.active}];
 });
 check('A06','Full screen and rotation round trip preserve artwork and correct ownership',()=>{
   const h=make(html,canvasFactory);for(let i=0;i<12;i++)h.stroke([[25,25+i*40],[480,25+i*40]]);
   h.settle();const all=h.readPixels().data;h.click('zen');h.settle();const zen=h.height();
   h.resizeViewport(640,512,80);h.settle();assertIndex(h);
   h.resizeViewport(512,640,80);h.click('show');h.settle();const s=assertIndex(h),restored=diff(all,h.readPixels().data);
   return [zen===640&&s.H===560&&s.W===512&&restored===0,{zen,dimensions:[s.W,s.H],restored}];
 });
 check('A07','Ownership and visual state remain correct after overlap, segmented gesture, Undo and new ink',()=>{
   const h=make(html,canvasFactory);
   for(let i=0;i<30;i++)h.stroke([[15+(i%3)*10,20+i*17],[480,35+i*17]]);
   h.input('capacity',100);h.settle();const before=h.readPixels().data;
   const snake=[];for(let k=0;k<8;k++)for(let j=0;j<=32;j++)snake.push([k%2?485-j*14:27+j*14,25+k*65+5*Math.sin(j)]);
   h.stroke(snake);h.input('capacity',20);h.settle(10000);assertIndex(h);h.click('undo');h.click('restore');h.settle(1800);const restored=diff(before,h.readPixels().data);const s=assertIndex(h);
   h.stroke([[30,540],[80,540]]);h.settle();assertIndex(h);
   return [restored===0&&new Set(s.gestures).size===30,{restored,strokes:s.ids.length,union:s.union,sum:s.sum}];
 });
 check('A08','Mode switching preserves separate time/density settings and no stale delayed fades',()=>{
   const h=make(html,canvasFactory);for(let i=0;i<18;i++)h.stroke([[20,20+i*29],[480,20+i*29]]);
   h.input('capacity',34);h.input('fade',5);h.settle(600);h.input('mode','time');h.input('capacity',12);h.settle(200);
   h.input('mode','off');h.settle(1500);const off=assertIndex(h).alpha;
   h.input('mode','hybrid');const density=h.inspect().capacity;h.settle(11000);const faded=assertIndex(h).target;
   h.input('mode','time');const time=h.inspect().capacity;h.click('restore');h.settle(1500);const restored=assertIndex(h).alpha;
   return [density===34&&time===12&&off.every(v=>v>.98)&&faded.some(v=>v<.01)&&restored.every(v=>v>.98),{density,time,off:off.filter(v=>v>.98).length,restored:restored.filter(v=>v>.98).length}];
 });
 check('A09','Seeded 700-action stress: geometry, Undo, density, mode, zones, resizing and clear',()=>{
   const h=make(html,null,{width:834,height:985,footer:80});let seed=20070102,checks=0,maxUnits=0;
   const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
   for(let i=0;i<700;i++){
     const n=rnd();
     if(n<.78){let x=10+rnd()*(h.width-40),y=10+rnd()*(h.height()-40);const p=[[x,y]];for(let j=0;j<7;j++){x=Math.max(2,Math.min(h.width-2,x+(rnd()-.5)*140));y=Math.max(2,Math.min(h.height()-2,y+(rnd()-.5)*140));p.push([x,y])}h.stroke(p)}
     else if(n<.89)h.input('capacity',10+Math.floor(rnd()*91));
     else if(n<.94)h.click('undo');
     else if(n<.96){h.click('zone');h.pointer('down',[h.width/2,h.height()/2]);h.pointer('up',[h.width/2,h.height()/2]);}
     else if(n<.975){h.resizeViewport(i%2?834:985,i%2?985:834,80);}
     else if(n<.99){h.input('mode',['hybrid','renewal','off','adaptive','creative'][Math.floor(rnd()*5)]);}
     else h.click('restore');
     if(i%20===0){h.settle(300);const s=assertIndex(h);checks++;maxUnits=Math.max(maxUnits,s.ids.length)}
   }
   h.click('restore');h.settle(2500);const s=assertIndex(h);h.click('clear');h.settle();const empty=assertIndex(h);
   return [s.alpha.every(v=>v>.98)&&empty.ids.length===0&&empty.sum===0,{checks,maxUnits,restored:s.ids.length,empty:empty.ids.length}];
 });
 return report;
}
