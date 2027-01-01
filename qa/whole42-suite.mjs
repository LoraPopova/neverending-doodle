import {createHarness} from './suite.mjs';
const a=(h,x,y)=>h.readPixel(x,y)[3]/255;
const near=(x,y,t=.04)=>Math.abs(x-y)<t;
const round=n=>Math.round(n*1000)/1000;
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
export function runWholeSuite(html,canvasFactory){
 const report=[];
 const check=(id,title,fn)=>{try{const [pass,details]=fn();report.push({id,title,status:pass?'PASS':'FAIL',details})}catch(e){report.push({id,title,status:'ERROR',details:String(e.stack??e)})}};
 const make=(density=100)=>{const h=createHarness(html,{width:512,height:640,footer:80,canvasFactory});h.input('mode','renewal');h.input('capacity',density);h.input('width',8);h.input('smooth',0);h.settle();return h};
 const zone=(h,x,y,r=0)=>{h.click('zone');h.pointer('down',[x,y]);if(r)h.pointer('move',[x+r,y]);h.pointer('up',[x+r,y]);h.settle()};
 const line=(h,x,y,w=54)=>h.stroke([[x,y],[x+w,y]]);
 check('W01','A region selects entire contained gestures, not holes in a long crossing stroke',()=>{
   const h=make();line(h,30,280,450);line(h,230,260,52);line(h,230,300,52);h.settle();zone(h,256,280,85);
   const cross=[a(h,60,280),a(h,256,280),a(h,440,280)],short=[a(h,240,260),a(h,270,260),a(h,240,300),a(h,270,300)];
   return [cross.every(v=>v>.98)&&short.every(v=>v<.01),{cross,short}];
 });
 check('W02','Whole old strokes fade uniformly and return through density and Show all',()=>{
   const h=make(70);line(h,210,280,95);h.settle();zone(h,256,280,100);
   const samples=()=>[a(h,220,280),a(h,256,280),a(h,295,280)];
   const data=[samples()];for(const d of [85,100,85,70]){h.input('capacity',d);h.settle();data.push(samples())}
   h.click('restore');h.settle();const showAll=samples();
   return [data[0].every(v=>v<.01)&&data[1].every(v=>near(v,.5))&&data[2].every(v=>v>.98)&&data[3].every(v=>near(v,.5))&&data[4].every(v=>v<.01)&&showAll.every(v=>v>.98),{data,showAll}];
 });
 check('W03','New gestures in the selected region survive; Undo reverses ink then region',()=>{
   const h=make();line(h,210,280,95);h.settle();zone(h,256,280);
   h.palette(1);h.stroke([[256,240],[256,320]]);h.settle();const fresh=a(h,256,280),old=a(h,220,280);
   h.click('undo');h.settle();const undoInk=a(h,256,280);
   h.click('undo');h.settle();const undoZone=a(h,256,280);
   return [fresh>.98&&old<.01&&undoInk<.01&&undoZone>.98,{fresh,old,undoInk,undoZone}];
 });
 check('W04','Choosing a zone in empty space or cancelling does not erase unrelated art',()=>{
   const h=make();line(h,35,100,45);h.settle();zone(h,350,420);
   const empty=a(h,55,100);
   h.click('zone');h.click('zone');h.settle();const cancel=a(h,55,100);
   return [empty>.98&&cancel>.98,{empty,cancel}];
 });
 check('W05','Automatic renewal frees one local cluster with whole strokes, retains remote and newest ink',()=>{
   const h=make();
   // Multiple dense patches of short strokes. One long crossing stroke must not be clipped.
   line(h,12,260,486);
   const marks=[];
   for(const [bx,by] of [[45,40],[310,40],[45,325],[310,325]]){
     for(let i=0;i<8;i++){const y=by+i*18;line(h,bx,y,128);marks.push([bx+20,y,bx+108])}
   }
   h.settle();const original=h.readPixels().data;
   h.input('capacity',25);h.settle();h.stroke([[465,525],[490,540]]);h.settle();
   const pairs=marks.map(([x,y,x2])=>[a(h,x,y),a(h,x2,y)]);
   const removed=pairs.map((v,i)=>v.every(n=>n<.01)?i:-1).filter(i=>i>=0);
   const partial=pairs.filter(v=>Math.abs(v[0]-v[1])>.1).length;
   const groups=new Set(removed.map(i=>Math.floor(i/8))).size;
   const cross=[a(h,30,260),a(h,256,260),a(h,480,260)],fresh=a(h,478,533);
   const beforeIdle=h.readPixels().data;h.settle(10000);const afterIdle=h.readPixels().data;
   let idleDiff=0;for(let i=3;i<beforeIdle.length;i+=4)if(beforeIdle[i]!==afterIdle[i])idleDiff++;
   h.click('undo');h.settle();const undone=h.readPixels().data;let undoDiff=0;for(let i=3;i<undone.length;i+=4)if(Math.abs(undone[i]-original[i])>3)undoDiff++;
   return [removed.length>=3&&removed.length<marks.length&&partial===0&&groups===1&&cross.every(v=>v>.98)&&fresh>.9&&idleDiff===0&&undoDiff===0,{removed,partial,groups,cross,fresh,idleDiff,undoDiff}];
 });
 check('W06','Sparse region does not spontaneously fade',()=>{
   const h=make(55);for(let i=0;i<8;i++)line(h,25+i*45,60,25);h.settle();
   const visible=Array.from({length:8},(_,i)=>a(h,35+i*45,60));return [visible.every(v=>v>.98),{visible}];
 });
 check('W07','Two densely packed regions are not opened simultaneously during one fade',()=>{
   const h=make();
   for(const [bx,by] of [[35,40],[310,40],[35,310],[310,310]])for(let i=0;i<9;i++)line(h,bx,by+i*16,130);
   h.settle();h.input('capacity',15);h.input('fade',5);
   h.stroke([[460,505],[480,510]]);h.stroke([[460,525],[480,530]]);h.settle(6000);
   const groups=[[35,40],[310,40],[35,310],[310,310]].map(([x,y])=>Array.from({length:9},(_,i)=>a(h,x+65,y+i*16)).filter(v=>v<.01).length);
   return [groups.filter(v=>v>0).length===1,{groups}];
 });
 check('W08','Selecting a second zone and Undo keeps the first zone history independent',()=>{
   const h=make(70);line(h,80,120,70);line(h,325,385,75);h.settle();
   zone(h,110,120);zone(h,360,385);
   const hidden=[a(h,110,120),a(h,360,385)];
   h.click('undo');h.settle();const undo=[a(h,110,120),a(h,360,385)];
   h.input('mode','off');h.settle();const off=[a(h,110,120),a(h,360,385)];
   h.input('mode','renewal');h.settle();const back=[a(h,110,120),a(h,360,385)];
   return [hidden.every(v=>v<.01)&&undo[0]<.01&&undo[1]>.98&&off.every(v=>v>.98)&&back[0]<.01&&back[1]>.98,{hidden,undo,off,back}];
 });
 check('W09','Smoothing strong vs zero: jitter suppression at both dense and widely spaced sampling',()=>{
   const h=createHarness(html,{width:512,height:640,footer:80});
   const rms=(p,y)=>Math.sqrt(p.reduce((sum,v)=>sum+(v[1]-y)**2,0)/p.length);
   const metrics=[];
   for(const dx of [3,14]){
     const n=Math.floor(350/dx),p=Array.from({length:n+1},(_,i)=>[30+i*dx,100+(i===0||i===n?0:i%2?7:-7)]);
     h.input('smooth',0);h.stroke(p);h.settle();const raw=h.frame().at(-1).points;
     const q=p.map(([x,y])=>[x,y+100]);h.input('smooth',100);h.stroke(q);h.settle();const sm=h.frame().at(-1).points;
     metrics.push({dx,raw:round(rms(raw,100)),smooth:round(rms(sm,200)),exactRaw:raw.length===p.length&&raw.every((v,i)=>dist(v,p[i])<.001),endpoint:round(dist(sm.at(-1),q.at(-1))),start:round(dist(sm[0],q[0]))});
   }
   return [metrics.every(m=>m.exactRaw&&m.smooth<m.raw*.6&&m.endpoint<.001&&m.start<.001),metrics];
 });
 check('W10','Smoothing does not change completed art or alter a gesture when adjusted mid-stroke',()=>{
   const h=createHarness(html,{width:512,height:640,footer:80});
   const p=Array.from({length:31},(_,i)=>[40+i*10,100+(i%2?6:-6)]);
   h.input('smooth',0);h.stroke(p.slice(0,10),{release:false});h.input('smooth',100);
   for(const v of p.slice(10))h.pointer('move',v);h.pointer('up',p.at(-1));h.settle();const original=h.frame()[0].points;
   h.stroke(p.map(([x,y])=>[x,y+100]));h.settle();const [old,newer]=h.frame();
   return [original.length===p.length&&original.every((v,i)=>dist(v,p[i])<.001)&&old.points.every((v,i)=>dist(v,original[i])<.001)&&newer.points.length>p.length,{original:original.length,newer:newer.points.length}];
 });
 check('W11','Strong smoothing is not a straightening operation on a large intentional curve',()=>{
   const h=createHarness(html,{width:512,height:640,footer:80});
   const points=Array.from({length:81},(_,i)=>[256+100*Math.cos(i/80*Math.PI*2),260+100*Math.sin(i/80*Math.PI*2)]);
   h.input('smooth',100);h.stroke(points);h.settle();const sm=h.frame().at(-1).points;
   const rs=sm.map(([x,y])=>Math.hypot(x-256,y-260)),mean=rs.reduce((s,v)=>s+v,0)/rs.length;
   return [mean>85&&mean<105&&Math.min(...rs)>80&&dist(sm[0],sm.at(-1))<.001,{mean:round(mean),min:round(Math.min(...rs)),closed:dist(sm[0],sm.at(-1))}];
 });
 return report;
}
