import {createHarness} from './suite.mjs';
const a=(h,x,y)=>h.readPixel(x,y)[3]/255;
const round=n=>Math.round(n*1000)/1000;
const opts={width:512,height:640,footer:80};
function snake(rows=8){
 const p=[];
 for(let i=0;i<rows;i++){
   for(let j=0;j<=96;j++){
     const x=i%2?485-458*j/96:27+458*j/96;
     p.push([x,35+i*68+9*Math.sin(x/512*Math.PI*8)]);
   }
 }
 return p;
}
function sample(h,p){return p.map(([x,y])=>round(a(h,x,y)))}
function countHidden(p){return p.filter(v=>v<.05).length}
export function runHybridSuite(html,canvasFactory){
 const report=[];
 const check=(id,title,fn)=>{try{const [pass,details]=fn();report.push({id,title,status:pass?'PASS':'FAIL',details})}catch(e){report.push({id,title,status:'ERROR',details:String(e.stack??e)})}};
 const make=(density=100,mode='hybrid',smooth=0)=>{const h=createHarness(html,{...opts,canvasFactory});h.input('mode',mode);h.input('capacity',density);h.input('width',5);h.input('smooth',smooth);h.settle();return h};
 const zone=(h,x,y,r=0)=>{h.click('zone');h.pointer('down',[x,y]);if(r)h.pointer('move',[x+r,y]);h.pointer('up',[x+r,y]);h.settle(2000)};
 check('H01','One never-lifted serpentine frees its old end while preserving its active tail',()=>{
   const h=make(31),p=snake();
   h.pointer('down',p[0]);
   for(let i=1;i<p.length;i++){h.pointer('move',p[i]);if(i%15===0)h.step(30)}
   h.settle(19000);
   const v=sample(h,[p[0],p[50],p[150],p[300],p[450],p[620],p.at(-2),p.at(-1)]);
   h.pointer('up',p.at(-1));h.settle(3000);
   return [v[0]<.05&&v.at(-1)>.9&&v.at(-2)>.9&&countHidden(v)>=2&&countHidden(v)<v.length,{samples:v,hidden:countHidden(v)}];
 });
 check('H02','At 100% artificial segments are rendered as one seamless path, matching whole-gesture mode',()=>{
   const p=snake(5),h=make(),ref=make(100,'renewal');
   h.stroke(p);ref.stroke(p);h.settle();ref.settle();
   const v=h.readPixels().data,w=ref.readPixels().data;
   let meaningful=0,different=0,large=0,max=0;
   for(let i=3;i<v.length;i+=4){if(v[i]||w[i])meaningful++;const d=Math.abs(v[i]-w[i]);if(d>4)different++;if(d>35)large++;max=Math.max(max,d)}
   const centers=sample(h,p.filter((_,i)=>i%31===0));
   return [centers.every(v=>v>.9)&&large<Math.max(20,meaningful*.006)&&different<meaningful*.025,{meaningful,different,large,max,minCenter:Math.min(...centers)}];
 });
 check('H03','Lowering and raising density on just one long completed gesture restores identical geometry',()=>{
   const h=make(),p=snake();h.stroke(p);h.settle();const original=h.readPixels().data;
   const pts=p.filter((_,i)=>i%24===0).concat([p.at(-1)]);
   h.input('capacity',31);h.settle(22000);const low=sample(h,pts);
   h.input('capacity',70);h.settle(15000);const mid=sample(h,pts);
   h.input('capacity',100);h.settle(2000);const restored=h.readPixels().data;
   let diff=0;for(let i=3;i<restored.length;i+=4)if(Math.abs(restored[i]-original[i])>4)diff++;
   h.input('capacity',31);h.settle(22000);const again=sample(h,pts);
   return [countHidden(low)>0&&countHidden(mid)<countHidden(low)&&diff===0&&low.every((v,i)=>v===again[i])&&low.at(-1)>.9,{hidden31:countHidden(low),hidden70:countHidden(mid),pixelDiff:diff,repeated:low.every((v,i)=>v===again[i])}];
 });
 check('H04','A long gesture Undo removes every segment in one action, not the earlier drawing',()=>{
   const h=make();h.stroke([[38,12],[82,12]]);h.settle();const before=h.readPixels().data;
   h.stroke(snake());h.settle();h.input('capacity',25);h.settle(23000);
   h.click('undo');h.click('restore');h.settle(2000);const after=h.readPixels().data;
   let diff=0;for(let i=0;i<after.length;i++)if(Math.abs(after[i]-before[i])>3)diff++;
   return [diff===0,{diff,prior:a(h,60,12),removed:a(h,27,35)}];
 });
 check('H05','A physically compact spiral remains one gesture even with much accumulated path length',()=>{
   const h=make(10),p=Array.from({length:601},(_,i)=>{const r=8+84*i/600,t=i/600*Math.PI*20;return [256+r*Math.cos(t),265+r*Math.sin(t)]});
   h.stroke(p);h.settle(12000);
   const v=sample(h,p.filter((_,i)=>i%30===0));
   return [v.every(v=>v>.9),{min:Math.min(...v),count:v.length}];
 });
 check('H06','Manual local opening can remove a long gesture section without removing the far end, then Undo restores',()=>{
   const h=make(),p=snake();h.stroke(p);h.settle();const original=h.readPixels().data;
   zone(h,256,235,105);
   const v=sample(h,p.filter((_,i)=>i%20===0));
   const remote=sample(h,[p[0],p[40],p.at(-1)]);
   h.click('undo');h.settle(2000);const after=h.readPixels().data;let diff=0;
   for(let i=3;i<after.length;i+=4)if(Math.abs(after[i]-original[i])>4)diff++;
   return [countHidden(v)>0&&remote.every(n=>n>.9)&&diff===0,{hidden:countHidden(v),remote,diff}];
 });
 check('H07','Smoothing stays continuous through segmentation and retains the actual endpoint',()=>{
   const p=snake(4),h=make(100,'hybrid',85),ref=make(100,'renewal',85);
   h.stroke(p);ref.stroke(p);h.settle();ref.settle();
   const v=h.readPixels().data,w=ref.readPixels().data;
   let ink=0,diff=0;for(let i=3;i<v.length;i+=4){if(v[i]||w[i])ink++;if(Math.abs(v[i]-w[i])>35)diff++;}
   const end=a(h,...p.at(-1));return [end>.9&&diff<Math.max(20,ink*.01),{ink,diff,end}];
 });
 check('H08','Whole-lines mode still protects a single long gesture at low density',()=>{
   const h=make(10,'renewal'),p=snake();h.stroke(p);h.settle(10000);const v=sample(h,[p[0],p[50],p[200],p[450],p.at(-1)]);
   return [v.every(n=>n>.9),{v}];
 });
 check('H09','A quick density increase during the continuous line reveals prior sections without breaking the active tail',()=>{
   const h=make(23),p=snake();h.pointer('down',p[0]);for(let i=1;i<600;i++){h.pointer('move',p[i]);if(i%12===0)h.step(20)}h.settle(14000);
   const old=a(h,...p[0]);h.input('capacity',100);h.settle(2000);const restored=a(h,...p[0]);
   for(let i=600;i<p.length;i++)h.pointer('move',p[i]);h.pointer('up',p.at(-1));h.settle(4000);
   return [old<.05&&restored>.9&&a(h,...p.at(-1))>.9&&a(h,...p[0])>.9,{old,restored,tail:a(h,...p.at(-1))}];
 });
 check('H10','Live ink does not introduce bright dots at internal joints of one long gesture',()=>{
   const h=make(),p=snake(5);h.stroke(p);h.settle();h.click('live');
   const metrics=[];for(let i=0;i<5;i++){h.step(650);const v=sample(h,p.filter((_,i)=>i%5===0));const min=Math.min(...v),max=Math.max(...v);metrics.push({min,max,spread:round(max-min)})}
   return [metrics.some(m=>m.min<.92)&&metrics.every(m=>m.min>.75&&m.spread<.045),{metrics}];
 });
 check('H11','An in-progress fade has no hole or bright dot at the first shared boundary',()=>{
   const h=make(),p=snake();h.stroke(p);h.settle();h.input('fade',5);h.input('capacity',31);h.settle(2100);
   const atDist=d=>{let used=0;for(let i=1;i<p.length;i++){const u=p[i-1],v=p[i],n=Math.hypot(v[0]-u[0],v[1]-u[1]);if(used+n>=d){const t=(d-used)/n;return [u[0]+(v[0]-u[0])*t,u[1]+(v[1]-u[1])*t]}used+=n}return p.at(-1)};
   const center=.90*512,old=a(h,...atDist(center-12)),next=a(h,...atDist(center+12));
   const seam=Array.from({length:17},(_,i)=>a(h,...atDist(center-4+i*.5)));
   return [old>.1&&old<.9&&next>.95&&seam.every(v=>v>=old-.13&&v<=next+.035),{old:round(old),next:round(next),minimum:round(Math.min(...seam)),maximum:round(Math.max(...seam))}];
 });
 return report;
}
