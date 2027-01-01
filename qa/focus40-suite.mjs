// Creative Focus acceptance checks. All drawing input and time are simulated.
// The same existing regression harness exercises the new selectable mode.
import {createHarness} from './suite.mjs';
const profiles=[['landscape',{width:1024,height:768,footer:88}],['iPad portrait',{width:834,height:1056,footer:147}]];
const round=n=>Math.round(n*100)/100,visible=a=>a.filter(v=>v>.1).length,opaque=a=>a.filter(v=>v>.95).length;
const mean=a=>a.reduce((s,v)=>s+v,0)/Math.max(1,a.length);
const maxdiff=(a,b)=>Math.max(0,...a.map((v,i)=>Math.abs(v-b[i])));
function path(h,pts,release=true){const p=pts.map(([x,y])=>[x*h.width,y*h.height()]);h.stroke(p,{release});return p[0]}
function oval(h,x,y,rx,ry,steps=40){
  return path(h,Array.from({length:steps+1},(_,i)=>[x+rx*Math.cos(i/steps*2*Math.PI),y+ry*Math.sin(i/steps*2*Math.PI)]));
}
function block(h,x0=.55,y0=.53,w=.38,hh=.40,rows=9,cols=6){
  const starts=[];h.input('width',5);
  for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){
    const a=x0+x*w/cols+.005,b=y0+y*hh/rows+.005;
    starts.push(path(h,[[a,b],[a+w/cols*.80,b],[a+w/cols*.80,b+hh/rows*.65],[a,b+hh/rows*.65]]));
  }
  h.settle();return starts;
}
function drawExample(h){
  h.input('width',3);const flower=[oval(h,.16,.17,.045,.045),oval(h,.16,.17,.015,.015)];
  const crowd=block(h);return {flower,crowd};
}
export function runFocusSuite(html){
const report=[];
for(const [profile,opts] of profiles){
  const make=()=>{const h=createHarness(html,opts);h.input('mode','creative');h.settle();return h};
  const check=(id,title,fn)=>{
    try{const [ok,data]=fn();report.push({profile,id,title,status:ok?'PASS':'FAIL',details:data})}
    catch(e){report.push({profile,id,title,status:'ERROR',details:String(e.stack??e)})}
  };
  check('F01','Old sparse-region flower survives while crowded-region strokes fade',()=>{
    const h=make(),{flower,crowd}=drawExample(h);h.input('capacity',36);h.settle();
    const a=h.sample(flower),b=h.sample(crowd);
    return [opaque(a)===flower.length&&mean(b)<.85&&visible(b)>0,{flower:a.map(round),crowdedVisible:visible(b),crowdedTotal:b.length,crowdedMean:round(mean(b))}];
  });
  check('F02','Drawing in a remote empty area leaves existing crowded-region visibility unchanged',()=>{
    const h=make(),{crowd}=drawExample(h);h.input('capacity',36);h.settle();const before=h.sample(crowd);
    const fresh=oval(h,.17,.38,.04,.025);h.settle();const after=h.sample(crowd);
    return [maxdiff(before,after)<.01&&h.opacityAt(fresh)>.95,{maxRemoteAlphaChange:round(maxdiff(before,after)),fresh:round(h.opacityAt(fresh))}];
  });
  check('F03','Shading near an older eye protects its contour and leaves room for local fading',()=>{
    const h=make();h.input('width',3);
    const eye=oval(h,.49,.5,.065,.037),pupil=oval(h,.49,.5,.02,.025);
    // Dense surrounding detail, deliberately not touching the eye itself.
    const crowd=[];
    h.input('width',5);
    for(let i=0;i<16;i++){
      const y=.35+i*.018;
      crowd.push(path(h,[[.27,y],[.38,y],[.38,y+.009],[.27,y+.009]]));
      crowd.push(path(h,[[.61,y],[.72,y],[.72,y+.009],[.61,y+.009]]));
    }
    h.input('capacity',24);h.settle();const unprotected=h.sample([eye,pupil]);
    h.input('capacity',65);h.settle();const old=h.sample([eye,pupil]);
    h.input('width',3);
    // Hatching follows the upper/lower eye outline, within the working halo.
    const shade=path(h,[[.43,.485],[.45,.47],[.48,.462],[.51,.462],[.54,.47],[.55,.485],[.54,.52],[.51,.538],[.48,.538],[.45,.53],[.43,.515]]);
    const inside=path(h,[[.478,.487],[.49,.478],[.505,.49],[.50,.51],[.484,.518]]);
    h.input('capacity',24);h.settle();const a=h.sample([eye,pupil]),b=h.sample(crowd);
    return [unprotected.some(v=>v<.8)&&old.every(v=>v>=.12)&&opaque(a)===2&&mean(b)<.85&&h.opacityAt(shade)>.95&&h.opacityAt(inside)>.95,{withoutFocus:unprotected.map(round),before:old.map(round),contoursAfter:a.map(round),crowdMean:round(mean(b)),shade:round(h.opacityAt(shade)),inside:round(h.opacityAt(inside))}];
  });
  check('F04','Crowded strokes do not all disappear when a thin diagonal is added',()=>{
    const h=make();h.input('width',3);const p=[];
    for(let y=0;y<6;y++)for(let x=0;x<8;x++)p.push(oval(h,(x+.5)/8,(y+.5)/6,.036,.048,30));
    h.input('capacity',20);h.settle();const before=h.sample(p);
    h.input('width',1);const diagonal=path(h,[[.01,.01],[.99,.99]]);h.settle();const after=h.sample(p);
    return [visible(before)>0&&visible(after)>=Math.ceil(visible(before)*.75)&&h.opacityAt(diagonal)>.95,{before:visible(before),after:visible(after),diagonal:round(h.opacityAt(diagonal))}];
  });
  check('F05','Local slider is monotonic and reversible on an unchanged drawing',()=>{
    const h=make(),{flower,crowd}=drawExample(h),p=[...flower,...crowd],sets=[];
    for(const d of [100,75,55,36,20,10,20,36,55,75,100]){
      h.input('capacity',d);h.settle();sets.push(h.sample(p));
    }
    let violations=0,repeated=0;
    for(let i=1;i<sets.length;i++)for(let j=0;j<p.length;j++)if(i<=5?sets[i][j]>sets[i-1][j]+.04:sets[i][j]<sets[i-1][j]-.04)violations++;
    for(let i=0;i<5;i++)if(maxdiff(sets[i],sets[10-i])>.04)repeated++;
    return [violations===0&&repeated===0&&opaque(sets[10])===p.length&&mean(sets[5])<.9,{visible:sets.map(visible),means:sets.map(a=>round(mean(a))),violations,repeated,restored:opaque(sets[10]),total:p.length}];
  });
  check('F06','Slider moves during active drawing; completed geometry gives same settled state',()=>{
    const h=make(),r=make(),a=block(h),b=block(r);
    const line=Array.from({length:31},(_,i)=>[(.65+.25*i/30)*h.width,(.63+.2*Math.sin(i/30*3))*h.height()]);
    h.input('capacity',36);h.settle();r.input('capacity',36);r.settle();
    h.stroke(line.slice(0,2),{release:false});
    let min=1;
    for(let i=2;i<line.length;i++){
      h.input('capacity',[15,85,36,65][i%4]);h.pointer('move',line[i]);h.step(16);
      min=Math.min(min,h.opacityAt(line[0]));
    }
    h.pointer('up',line.at(-1));h.input('capacity',36);h.settle();
    r.input('capacity',36);r.stroke(line);r.settle();
    const difference=maxdiff(h.sample([...a,line[0]]),r.sample([...b,line[0]]));
    return [min>.95&&difference<.05,{minActiveAlpha:round(min),maxFinalDifference:round(difference)}];
  });
  check('F07','Undo reconstructs the exact prior focus and visibility; idle does not age spatial ink',()=>{
    const h=make(),{flower,crowd}=drawExample(h),p=[...flower,...crowd];h.input('capacity',36);h.settle();
    const before=h.sample(p);h.stroke([[.6*h.width,.6*h.height()],[.9*h.width,.85*h.height()]]);h.settle();
    h.click('undo');h.settle();const after=h.sample(p);h.settle(10000);const idle=h.sample(p);
    return [maxdiff(before,after)<.01&&maxdiff(after,idle)<.01,{undoDifference:round(maxdiff(before,after)),idleDifference:round(maxdiff(after,idle))}];
  });
  check('F09','Drawing on a previously erased contour does not promote that invisible ink into focus',()=>{
    const h=make();h.input('width',3);const eye=oval(h,.49,.5,.065,.037);
    // Surround the old contour with newer ink in its local neighborhoods.
    h.input('width',8);
    for(let i=0;i<24;i++){
      const y=.36+i*.012;
      path(h,[[.28,y],[.72,y]]);
    }
    h.input('capacity',10);h.settle();const before=h.opacityAt(eye);
    h.input('width',3);
    const fresh=path(h,[[.43,.485],[.45,.47],[.48,.462],[.51,.462],[.54,.47],[.55,.485],[.54,.52],[.51,.538],[.48,.538],[.45,.53],[.43,.515]]);
    h.settle();const after=h.opacityAt(eye);
    return [before<.1&&after<.12&&h.opacityAt(fresh)>.95,{oldBefore:round(before),oldAfter:round(after),fresh:round(h.opacityAt(fresh))}];
  });
  check('F08','Switching both spatial modes preserves history and threshold; 100% restores all',()=>{
    const h=make(),{flower,crowd}=drawExample(h),p=[...flower,...crowd];h.input('capacity',36);h.settle();
    const local=h.sample(p);h.input('mode','adaptive');h.settle();
    h.input('mode','creative');h.settle();const back=h.sample(p);
    h.click('restore');h.settle();const all=h.sample(p);
    return [maxdiff(local,back)<.01&&opaque(all)===p.length,{switchDifference:round(maxdiff(local,back)),restored:opaque(all),total:p.length}];
  });
}
return report;
}
