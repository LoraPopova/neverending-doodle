import {createHarness} from './suite.mjs';
const a=(h,x,y)=>h.readPixel(x,y)[3]/255;
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const round=n=>Math.round(n*1000)/1000;
const opts={width:834,height:985,footer:80};
export function screenshotPattern(h){
  const starts=[];
  const stroke=p=>{starts.push(p[0]);h.stroke(p)};
  // Four large, horizontal wavy gestures resembling the user's broad organic
  // shapes, not a dense rectangle of many short lines.
  for(let i=0;i<4;i++){
    const y=95+i*137,p=Array.from({length:201},(_,j)=>{
      const x=18+798*j/200;
      return [x,y+42*Math.sin(j/200*Math.PI*10+i*.7)];
    });
    const q=Array.from({length:201},(_,j)=>{
      const x=816-798*j/200;
      return [x,y+67+23*Math.sin((200-j)/200*Math.PI*10+i*.7)];
    });
    stroke([...p,...q,p[0]]);
  }
  for(const [x,y,rx,ry] of [[95,180,30,18],[290,170,41,20],[430,190,30,22],[590,177,22,32],[130,455,37,48],[290,445,38,27],[428,465,25,32],[580,451,40,23],[710,480,29,25],[250,680,38,100],[355,705,25,83],[455,735,22,80],[550,745,20,76],[625,760,19,64],[710,750,28,69]]){
    const p=Array.from({length:65},(_,j)=>[x+rx*Math.cos(j/64*Math.PI*2),y+ry*Math.sin(j/64*Math.PI*2)]);stroke(p);
  }
  for(let i=0;i<8;i++)stroke([[232,625+i*15],[270,615+i*15]]);
  return starts;
}
export function runBudgetSuite(html,canvasFactory){
 const report=[];
 const check=(id,title,fn)=>{try{const [pass,details]=fn();report.push({id,title,status:pass?'PASS':'FAIL',details})}catch(e){report.push({id,title,status:'ERROR',details:String(e.stack??e)})}};
 const make=(density=100,extra={})=>{const h=createHarness(html,{...opts,canvasFactory,...extra});h.input('mode','renewal');h.input('capacity',density);h.input('width',3);h.input('smooth',0);h.settle();return h};
 const visible=(h,p)=>h.sample(p).map(round);
 const hiddenCount=v=>v.filter(n=>n<.01).length;
 const zone=(h,x,y,r=0)=>{h.click('zone');h.pointer('down',[x,y]);if(r)h.pointer('move',[x+r,y]);h.pointer('up',[x+r,y]);h.settle()};
 check('B01','Broad waves and ovals at 23% fade without a new pencil gesture; full restoration and repeatability',()=>{
  const h=make(),p=screenshotPattern(h);h.settle();const before=visible(h,p);
  h.input('capacity',23);h.settle(30000);const low=visible(h,p);
  h.input('capacity',65);h.settle(20000);const mid=visible(h,p);
  h.input('capacity',100);h.settle();const all=visible(h,p);
  h.input('capacity',23);h.settle(30000);const again=visible(h,p);
  return [before.every(v=>v>.98)&&hiddenCount(low)>=3&&hiddenCount(low)<p.length&&hiddenCount(mid)<hiddenCount(low)&&all.every(v=>v>.98)&&low.every((v,i)=>v===again[i])&&low.slice(-2).every(v=>v>.98),{total:p.length,hiddenAt23:hiddenCount(low),hiddenAt65:hiddenCount(mid),restored:hiddenCount(all)===0,repeated:low.every((v,i)=>v===again[i]),newest:low.slice(-2),longWaves:low.slice(0,4)}];
 });
 check('B02','Long screen-spanning gestures cannot block density; whole-stroke fallback leaves no cutouts',()=>{
  const h=make(100,{width:512,height:640,footer:80});
  const p=[];for(let i=0;i<9;i++){const y=35+i*54;p.push([20,y]);h.stroke([[20,y],[490,y],[490,y+20],[20,y+20]])}h.settle();
  h.input('capacity',10);h.settle(25000);
  const rows=p.map(([x,y])=>[a(h,40,y),a(h,250,y),a(h,470,y)]);
  const gone=rows.filter(v=>v.every(n=>n<.01)).length,mixed=rows.filter(v=>Math.max(...v)-Math.min(...v)>.08).length;
  return [gone>=2&&mixed===0&&rows.slice(-2).flat().every(v=>v>.98),{gone,mixed,newest:rows.slice(-2)}];
 });
 check('B03','Reducing density starts a single fade wave, then works through budget sequentially',()=>{
  const h=make(100,{width:512,height:640,footer:80});const p=[];
  for(const [x,y] of [[25,40],[300,40],[25,310],[300,310]])for(let i=0;i<9;i++){const q=[x,y+i*17];p.push(q);h.stroke([q,[x+135,q[1]]])}
  h.settle();h.input('fade',5);h.input('capacity',15);h.settle(900);
  const during=visible(h,p);const fading=during.map((v,i)=>v<.98?i:-1).filter(i=>i>=0),groups=new Set(fading.map(i=>Math.floor(i/9))).size;
  h.settle(40000);const settled=visible(h,p);h.settle(10000);const idle=visible(h,p);
  return [fading.length>0&&groups===1&&hiddenCount(settled)>0&&settled.every((v,i)=>v===idle[i]),{firstAffected:fading,groups,finalHidden:hiddenCount(settled),stable:settled.every((v,i)=>v===idle[i])}];
 });
 check('B04','Sparse drawing does not fade merely because time passes or slider changes if under budget',()=>{
  const h=make();const p=[];for(let i=0;i<5;i++){const q=[30+i*12,60];p.push(q);h.stroke([q,[q[0],72]])}
  h.input('capacity',23);h.settle(30000);const v=visible(h,p);
  return [v.every(n=>n>.98),{visible:v}];
 });
 check('B05','Density increase cancels queued automatic waves and reveals old drawing while keeping active ink',()=>{
  const h=make();const p=screenshotPattern(h);h.settle();h.input('fade',5);h.input('capacity',15);h.settle(400);
  h.stroke([[465,850],[490,850]],{release:false});h.input('capacity',100);h.settle(1200);
  const during=visible(h,p),active=h.opacityAt([465,850]);h.pointer('up',[490,850]);h.settle(20000);
  const after=visible(h,p);
  return [during.every(v=>v>.98)&&active>.98&&after.every(v=>v>.98),{duringHidden:hiddenCount(during),active,afterHidden:hiddenCount(after)}];
 });
 check('B06','Manual zone still erases only complete nearby gestures, Undo restores manual zone',()=>{
  const h=make(100,{width:512,height:640,footer:80});h.stroke([[30,280],[490,280]]);h.stroke([[210,260],[305,260]]);h.stroke([[210,300],[305,300]]);h.settle();zone(h,256,280,85);
  const cross=[a(h,60,280),a(h,256,280),a(h,440,280)],short=[a(h,240,260),a(h,270,300)];
  h.click('undo');h.settle();const restored=[a(h,240,260),a(h,270,300)];
  return [cross.every(v=>v>.98)&&short.every(v=>v<.01)&&restored.every(v=>v>.98),{cross,short,restored}];
 });
 check('B07','Returning to 100 and lowering again does not create contradictory visibility for a fixed history',()=>{
  const h=make(100,{width:512,height:640,footer:80});const p=[];
  for(let i=0;i<18;i++){const q=[20,22+i*29];p.push(q);h.stroke([q,[490,q[1]]])}h.settle();
  const levels=[90,70,50,30,10,30,50,70,90,100],snap=[];
  for(const d of levels){h.input('capacity',d);h.settle(25000);snap.push(visible(h,p))}
  let monotonic=true;for(let i=1;i<5;i++)for(let j=0;j<p.length;j++)if(snap[i][j]>snap[i-1][j]+.01)monotonic=false;
  const repeated=[0,1,2,3].every(i=>snap[i].every((v,j)=>v===snap[8-i][j]));
  return [monotonic&&repeated&&snap.at(-1).every(v=>v>.98)&&hiddenCount(snap[4])>=3,{levels,hidden:snap.map(hiddenCount),monotonic,repeated}];
 });
 check('B08','Undo during a density adjustment removes only the newest gesture; Show all restores the previous art exactly',()=>{
  const h=make(100,{width:512,height:640,footer:80});const p=[];
  for(let i=0;i<15;i++){const q=[20,22+i*33];p.push(q);h.stroke([q,[490,q[1]]])}h.settle();
  const original=h.readPixels().data;
  h.input('capacity',30);h.stroke([[455,530],[480,535]]);h.settle(1500);h.click('undo');h.settle(20000);
  h.click('restore');h.settle();const restored=h.readPixels().data;let differences=0;
  for(let i=0;i<original.length;i++)if(Math.abs(original[i]-restored[i])>3)differences++;
  return [differences===0&&visible(h,p).every(v=>v>.98),{differences,visible:visible(h,p).filter(v=>v>.98).length}];
 });
 check('B09','Rapid back-and-forth slider motion settles to the last setting without breaking the active path',()=>{
  const h=make(100,{width:512,height:640,footer:80});const p=[];
  for(let i=0;i<15;i++){const q=[20,22+i*33];p.push(q);h.stroke([q,[490,q[1]]])}h.settle();
  h.stroke([[460,530],[470,530]],{release:false});
  const during=[];
  for(const [i,d] of [15,90,25,100,10,75].entries()){h.input('capacity',d);h.pointer('move',[475+i*3,530+i]);h.settle(150);during.push(h.opacityAt([460,530]));}
  h.pointer('up',[490,535]);h.settle(20000);
  const mid=visible(h,p);h.input('capacity',100);h.settle();const restored=visible(h,p);
  return [during.every(v=>v>.98)&&restored.every(v=>v>.98)&&h.opacityAt([460,530])>.98,{during,hiddenAt75:hiddenCount(mid),restored:hiddenCount(restored)===0}];
 });
 return report;
}
