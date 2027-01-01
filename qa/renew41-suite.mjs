import {createHarness} from './suite.mjs';
const round=n=>Math.round(n*1000)/1000;
const alpha=(h,x,y)=>h.readPixel(x,y)[3]/255;
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const close=(a,b,t=.04)=>Math.abs(a-b)<=t;
export function runRenewSuite(html,canvasFactory){
  const report=[];
  function check(id,title,fn){
    try{const [pass,details]=fn();report.push({id,title,status:pass?'PASS':'FAIL',details})}
    catch(e){report.push({id,title,status:'ERROR',details:String(e.stack??e)})}
  }
  const opts={width:512,height:640,footer:80,canvasFactory};
  function make(density=100){
    const h=createHarness(html,opts);h.input('mode','renewal');h.input('capacity',density);h.input('width',8);h.input('smooth',0);h.settle();return h;
  }
  function select(h,x,y,r){
    h.click('zone');h.pointer('down',[x,y]);if(r)h.pointer('move',[x+r,y]);h.pointer('up',[x+(r||0),y]);h.settle();
  }
  check('N01','Manual pocket clears only the interior of a crossing stroke and preserves outside geometry',()=>{
    const h=make();h.stroke([[40,280],[470,280]]);h.settle();
    select(h,256,280,104);
    const middle=alpha(h,256,280),left=alpha(h,70,280),right=alpha(h,440,280),edge=alpha(h,350,280);
    return [middle<.01&&left>.98&&right>.98&&edge>.05&&edge<.95,{middle:round(middle),left:round(left),right:round(right),feather:round(edge)}];
  });
  check('N02','New ink in the cleared pocket stays visible; Undo reverses new ink then manual opening',()=>{
    const h=make();h.stroke([[40,280],[470,280]]);h.settle();select(h,256,280,104);
    h.palette(1);h.stroke([[256,230],[256,330]]);h.settle();
    const fresh=alpha(h,256,280);const color=h.readPixel(256,280).slice(0,3);
    h.click('undo');h.settle();const undone=alpha(h,256,280);
    h.click('undo');h.settle();const restored=alpha(h,256,280);
    return [fresh>.98&&color[0]>230&&color[1]<190&&undone<.01&&restored>.98,{fresh:round(fresh),color,undone:round(undone),restored:round(restored)}];
  });
  check('N03','Density slider fades masks reversibly; Show all restores original ink',()=>{
    const h=make(70);h.stroke([[40,280],[470,280]]);h.settle();select(h,256,280,104);
    const values=[alpha(h,256,280)];
    for(const d of [85,100,85,70]){h.input('capacity',d);h.settle();values.push(alpha(h,256,280))}
    h.click('restore');h.settle();const showAll=alpha(h,256,280);
    return [close(values[0],0)&&values[1]>.2&&values[1]<.85&&close(values[2],1)&&close(values[3],values[1])&&close(values[4],0)&&showAll>.98,{values:values.map(round),showAll:round(showAll)}];
  });
  check('N04','One-tap default pocket works; cancelling selection does not erase or draw',()=>{
    const h=make();h.stroke([[40,280],[470,280]]);h.settle();
    h.click('zone');h.click('zone');h.settle();const notErased=alpha(h,256,280);
    select(h,256,280,0);const erased=alpha(h,256,280),outside=alpha(h,70,280);
    return [notErased>.98&&erased<.01&&outside>.98,{notErased:round(notErased),erased:round(erased),outside:round(outside)}];
  });
  check('N05','Automatic renewal opens one contiguous older pocket, keeps new ink, and Undo restores it',()=>{
    const h=make();
    for(let i=0;i<20;i++){const y=20+i*25;h.stroke([[15,y],[497,y]])}
    h.settle();const old=h.readPixels();
    h.input('capacity',38);h.settle(); // lowering alone does not open a new pocket
    const before=h.readPixels().data;
    let premature=0;for(let i=3;i<before.length;i+=4)if(before[i]!==old.data[i])premature++;
    const fresh=[465,530];h.stroke([fresh,[490,540]]);h.settle();
    const after=h.readPixels(),w=after.width,ht=after.height;
    let removed=0,kept=0,x0=w,y0=ht,x1=0,y1=0;
    for(let y=0;y<ht;y++)for(let x=0;x<w;x++){
      const i=(y*w+x)*4+3;
      if(old.data[i]>245){
        if(after.data[i]<20){removed++;x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y)}
        else if(after.data[i]>245)kept++;
      }
    }
    const freshAlpha=alpha(h,478,535);
    h.settle(10000);const idle=h.readPixels().data;
    let idleChanges=0;for(let i=3;i<idle.length;i+=4)if(idle[i]!==after.data[i])idleChanges++;
    h.click('undo');h.settle();const undone=h.readPixels().data;
    let undoDiff=0;for(let i=3;i<undone.length;i+=4)if(Math.abs(undone[i]-old.data[i])>3)undoDiff++;
    return [premature===0&&removed>1000&&kept>removed&&x1-x0<=h.width*.40*2&&y1-y0<=h.width*.40*2&&freshAlpha>.9&&idleChanges===0&&undoDiff===0,
      {removedPixels:removed,keptPixels:kept,boundsCSS:[round((x1-x0)/2),round((y1-y0)/2)],freshAlpha:round(freshAlpha),premature,idleChanges,undoDiff}];
  });
  check('N06','Switching to Spatial Memory hides renewal effects without deleting their history',()=>{
    const h=make(70);h.stroke([[40,280],[470,280]]);h.settle();select(h,256,280,104);
    const local=alpha(h,256,280);h.input('mode','adaptive');h.settle();const global=alpha(h,256,280);
    h.input('mode','renewal');h.settle();const back=alpha(h,256,280);
    h.click('clear');h.click('restore');h.settle();const cleared=alpha(h,256,280);
    return [local<.01&&global>.98&&back<.01&&cleared===0,{local:round(local),global:round(global),back:round(back),cleared:round(cleared)}];
  });
  check('N09','Sparse drawings never open automatic pockets below the occupied-space threshold',()=>{
    const h=make(55);
    for(let i=0;i<8;i++)h.stroke([[20+i*25,30],[20+i*25,65]]);
    h.settle();const visible=Array.from({length:8},(_,i)=>alpha(h,20+i*25,45));
    return [visible.every(a=>a>.98),{visible}];
  });
  check('N10','Overlapping masks respect chronological ink order and slider reversal',()=>{
    const h=make(70);
    h.stroke([[40,280],[470,280]]);h.settle();select(h,200,280,86);
    h.palette(1);h.stroke([[200,220],[200,340]]);h.settle();select(h,240,280,86);
    const removed=alpha(h,200,280);
    h.palette(2);h.stroke([[230,240],[230,320]]);h.settle();
    const newest=alpha(h,230,280),outside=alpha(h,70,280);
    h.input('capacity',100);h.settle();const restored=alpha(h,200,280);
    h.input('capacity',70);h.settle();const rehidden=alpha(h,200,280),newestAfter=alpha(h,230,280);
    return [removed<.01&&newest>.98&&outside>.98&&restored>.98&&rehidden<.01&&newestAfter>.98,{removed,newest,outside,restored,rehidden,newestAfter}];
  });
  // Smoothing checks use the captured actual geometry rather than raster color.
  check('N07','Smoothing reduces jitter, preserves endpoints, and 0% preserves exact geometry',()=>{
    const h=createHarness(html,{width:512,height:640,footer:80});
    const p=Array.from({length:41},(_,i)=>[30+i*8,150+(i===0||i===40?0:i%2?7:-7)]);
    h.input('smooth',0);h.stroke(p);h.settle();const raw=h.frame()[0].points;
    const q=p.map(([x,y])=>[x,y+100]);h.input('smooth',85);h.stroke(q);h.settle();const sm=h.frame()[1].points;
    const rms=(a,y)=>Math.sqrt(a.reduce((sum,v)=>sum+(v[1]-y)**2,0)/a.length);
    const rawRms=rms(raw,150),smoothRms=rms(sm,250);
    const same=raw.length===p.length&&raw.every((v,i)=>distance(v,p[i])<.001);
    return [same&&smoothRms<rawRms*.60&&distance(sm[0],q[0])<.001&&distance(sm.at(-1),q.at(-1))<.001,
      {rawRms:round(rawRms),smoothRms:round(smoothRms),startError:round(distance(sm[0],q[0])),endError:round(distance(sm.at(-1),q.at(-1))),rawExact:same}];
  });
  check('N08','Smoothing setting is frozen per stroke; changing it does not retroactively alter art',()=>{
    const h=createHarness(html,{width:512,height:640,footer:80});
    const p=Array.from({length:31},(_,i)=>[40+i*10,100+(i%2?6:-6)]);
    h.input('smooth',0);h.stroke(p.slice(0,10),{release:false});
    h.input('smooth',100);for(const v of p.slice(10))h.pointer('move',v);h.pointer('up',p.at(-1));h.settle();
    const a=h.frame()[0].points;
    const q=p.map(([x,y])=>[x,y+100]);h.stroke(q);h.settle();
    const [old,newer]=h.frame(),unchanged=old.points.every((v,i)=>distance(v,a[i])<.001);
    const exact=a.length===p.length&&a.every((v,i)=>distance(v,p[i])<.001);
    const changed=newer.points.some((v,i)=>i<q.length&&distance(v,q[i])>.5);
    return [exact&&unchanged&&changed,{originalExact:exact,unchanged,nextSmoothed:changed}];
  });
  return report;
}
