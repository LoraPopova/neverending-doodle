import {readFileSync} from 'node:fs';
import {performance} from 'node:perf_hooks';
import {createHarness} from './audit48-harness.mjs';
for(const path of process.argv.slice(2)){
 const h=createHarness(readFileSync(path,'utf8'),{width:834,height:985,footer:80,audit:true});
 h.input('mode','hybrid');h.input('capacity',100);h.input('smooth',35);
 for(let i=0;i<350;i++){
   const x=20+(i%15)*50,y=20+(Math.floor(i/15)%20)*42;
   const pts=Array.from({length:25},(_,j)=>[x+j*2,y+18*Math.sin(j/4)]);
   h.stroke(pts);
 }
 const ms=[];
 for(let i=0;i<5;i++){
   const t=performance.now(); h.click('undo');ms.push(performance.now()-t);h.step(16);
 }
 const s=h.inspect();
 ms.sort((a,b)=>a-b);
 console.log(path,JSON.stringify({strokes:s.ids.length,medianUndoMs:+ms[2].toFixed(2),samples:ms.map(x=>+x.toFixed(2)),indexErrors:s.mismatches.length}));
}
