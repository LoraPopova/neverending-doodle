// Real Canvas2D pixel checks; transport and pointer scheduling remain simulated.
// canvasFactory may create native browser canvases or @napi-rs/canvas surfaces.
import {createHarness} from './suite.mjs';
const options={width:512,height:640,footer:80};
const round=n=>Math.round(n*1000)/1000;
const close=(a,b,t=.025)=>Math.abs(a-b)<=t;
const alphaAt=(h,p)=>h.readPixel(...p)[3]/255;
function spiral(){
  return Array.from({length:401},(_,i)=>{
    const t=i/400,a=t*Math.PI*5.2,r=14+195*t;
    return [256+r*Math.cos(a),270+r*Math.sin(a)];
  });
}
function timeStroke(h,points,w=8){
  h.input('mode','time');h.input('capacity',5);h.input('fade',1);h.input('width',w);
  h.stroke(points);h.settle();
}
function fadeTo(h,start,target){
  // Move the deterministic clock forward past the age threshold, then sample
  // exactly when the application's own rendered opacity reaches target.
  if(h.opacityAt(start)>.999)h.settle(3600);
  for(let i=0;i<800;i++){
    const a=h.opacityAt(start);
    if(a<=target+.006)return a;
    h.step(10);
  }
  throw Error('Fade did not reach target');
}
function sample(h,points){
  const values=points.map(p=>alphaAt(h,p));
  return {min:Math.min(...values),max:Math.max(...values),mean:values.reduce((sum,v)=>sum+v,0)/values.length};
}
export function runRenderSuite(html,canvasFactory,{injectOverdraw=false}={}){
  const make=()=>createHarness(html,{...options,canvasFactory,injectOverdraw});
  const report=[];
  function check(id,title,fn){
    try{const [pass,details]=fn();report.push({id,title,status:pass?'PASS':'FAIL',details})}
    catch(e){report.push({id,title,status:'ERROR',details:String(e.stack??e)})}
  }
  check('R01','Spiral centerline is uniform at several fade levels',()=>{
    const h=make(),p=spiral(),s=[];
    timeStroke(h,p);
    for(const target of [.75,.615,.25]){
      const a=fadeTo(h,p[0],target),v=sample(h,p.slice(2,-2));
      s.push({requested:target,actual:round(a),min:round(v.min),max:round(v.max),spread:round(v.max-v.min),
        pass:close(a,target,.02)&&close(v.min,a)&&close(v.max,a)});
    }
    return [s.every(v=>v.pass),s];
  });
  check('R02','A single stroke crossing itself does not accumulate opacity',()=>{
    const h=make(),vertices=[[100,100],[400,400],[100,400],[400,100]],p=[vertices[0]];
    for(let i=1;i<vertices.length;i++)for(let j=1;j<=40;j++)p.push(vertices[i-1].map((v,k)=>v+(vertices[i][k]-v)*j/40));
    timeStroke(h,p);const a=fadeTo(h,p[0],.5);
    const ordinary=alphaAt(h,[160,160]),crossing=alphaAt(h,[250,250]);
    return [close(ordinary,a)&&close(crossing,a),{target:round(a),ordinary:round(ordinary),crossing:round(crossing)}];
  });
  check('R03','Separate strokes still overlap using normal source-over compositing',()=>{
    const h=make(),p=[[100,100],[400,400]],q=[[100,400],[400,100]];
    h.input('mode','time');h.input('capacity',5);h.input('fade',1);h.input('width',8);
    h.stroke(p);h.stroke(q);h.settle();
    const a=fadeTo(h,p[0],.5),b=h.opacityAt(q[0]),cross=alphaAt(h,[250,250]);
    const expected=1-(1-a)*(1-b);
    return [a>.1&&b>.1&&a<.9&&b<.9&&close(cross,expected),{alphaA:round(a),alphaB:round(b),expected:round(expected),cross:round(cross)}];
  });
  check('R04','Decorative live ink preserves solid-stroke coverage on thin and thick paths',()=>{
    const measurements=[];
    for(const width of [3,8]){
      const h=make(),p=spiral();h.input('width',width);h.stroke(p);h.settle();
      const points=p.slice(2,-2),solid=points.map(v=>alphaAt(h,v));
      h.click('live');h.settle(1000);
      let a=h.opacityAt(p[0]);for(let i=0;i<300&&a>.91;i++){h.step(10);a=h.opacityAt(p[0])}
      const vals=points.map(v=>alphaAt(h,v));
      const maxDelta=Math.max(...vals.map((v,i)=>Math.abs(v-a*solid[i])));
      measurements.push({width,alpha:round(a),maxDelta:round(maxDelta),pass:a<.95&&maxDelta<.025});
    }
    return [measurements.every(v=>v.pass),measurements];
  });
  check('R05','Cropped layer preserves stroke geometry, edge pixels, and dot strokes',()=>{
    const h=make(),p=[[2,50],[30,4],[100,22],[250,47],[508,2],[510,200]];
    timeStroke(h,p,13);
    const solid=h.readPixels().data.slice();
    const a=fadeTo(h,p[0],.6),faded=h.readPixels().data;
    let tested=0,bad=0,unexpected=0,maxDelta=0;
    for(let i=3;i<solid.length;i+=4){
      if(solid[i]>=245){
        tested++;const diff=Math.abs(faded[i]/255-a*solid[i]/255);maxDelta=Math.max(maxDelta,diff);
        if(diff>.035)bad++;
      }else if(solid[i]===0&&faded[i]>12)unexpected++;
    }
    const dot=make(),d=[30,30];timeStroke(dot,[d],10);const da=fadeTo(dot,d,.6);
    const dotAlpha=alphaAt(dot,d);
    return [tested>1000&&bad/tested<.002&&unexpected<25&&close(dotAlpha,da),{testedOpaquePixels:tested,bad,unexpected,maxDelta:round(maxDelta),dotAlpha:round(dotAlpha),dotTarget:round(da)}];
  });
  check('R06','Undo/clear discard cached pixels and restoration rerenders correctly',()=>{
    const h=make(),p=spiral();timeStroke(h,p);
    const a=fadeTo(h,p[0],.6);const faded=alphaAt(h,p[100]);
    h.click('restore');h.settle();const restored=alphaAt(h,p[100]);
    h.click('undo');h.settle();const undone=alphaAt(h,p[100]);
    h.stroke([[80,80],[220,220]]);h.click('clear');h.settle();
    const cleared=alphaAt(h,[150,150]);
    return [close(faded,a)&&restored>.98&&undone===0&&cleared===0,{faded:round(faded),restored:round(restored),undone,cleared}];
  });
  check('R07','Growing active layer and completed cache render the same uniform stroke',()=>{
    const h=make(),p=spiral();
    h.input('width',8);h.click('live');
    h.stroke(p.slice(0,20),{release:false});
    for(let i=20;i<p.length;i++){
      h.pointer('move',p[i]);if(i%10===0)h.step(16);
    }
    h.settle(500);
    let a=h.opacityAt(p[0]);for(let i=0;i<300&&a>.91;i++){h.step(10);a=h.opacityAt(p[0])}
    const active=sample(h,p.slice(2,-2));
    h.pointer('up',p.at(-1));h.step(16);
    const b=h.opacityAt(p[0]),done=sample(h,p.slice(2,-2));
    return [close(active.min,a)&&close(active.max,a)&&close(done.min,b)&&close(done.max,b),
      {active:{alpha:round(a),min:round(active.min),max:round(active.max)},completed:{alpha:round(b),min:round(done.min),max:round(done.max)}}];
  });
  return report;
}
