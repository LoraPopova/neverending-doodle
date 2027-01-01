import {readFileSync} from 'node:fs';
import {createHarness} from './suite.mjs';
const file=process.argv[2]??'adaptive40.html',html=readFileSync(file,'utf8');
const h=createHarness(html,{width:834,height:1056,footer:147});
h.input('mode','creative');h.input('capacity',100);h.settle();
const starts=[];const t=performance.now();
for(let i=0;i<300;i++){
  const x=(i%15+.5)*h.width/15,y=(Math.floor(i/15)+.5)*h.height()/20;
  const p=Array.from({length:25},(_,j)=>[x+20*Math.cos(j/24*2*Math.PI),y+15*Math.sin(j/24*2*Math.PI)]);
  starts.push(p[0]);h.stroke(p);
}
const drawMs=Math.round(performance.now()-t);
h.input('capacity',36);let s=performance.now();h.step(16);const planMs=Math.round(performance.now()-s);
h.settle();s=performance.now();h.input('capacity',65);h.step(16);const sliderMs=Math.round(performance.now()-s);
const fresh=[20,20];h.stroke([fresh,[80,50]],{release:false});
let minActive=1,activeWorst=0;
for(let i=0;i<75;i++){
  h.input('capacity',[25,65,35,80][i%4]);
  s=performance.now();h.pointer('move',[85+i*5,60+i*4]);h.step(16);
  activeWorst=Math.max(activeWorst,performance.now()-s);
  minActive=Math.min(minActive,h.opacityAt(fresh));
}
s=performance.now();h.pointer('up',[455,356]);h.step(16);const releaseMs=Math.round(performance.now()-s);
h.click('restore');h.settle();const restored=h.sample([...starts,fresh]).filter(v=>v>.95).length;
const pass=minActive>.95&&restored===301;
console.log(pass?'PASS':'FAIL','F10 300-stroke session, slider changes during active ink, and restoration',
  JSON.stringify({restored,expected:301,minActive,drawMs,firstPlanMs:planMs,cachedSliderMs:sliderMs,activeWorstMs:Math.round(activeWorst),releaseMs}));
console.log('Wall-clock values are Node simulation diagnostics, not physical-device FPS or performance guarantees.');
if(!pass)process.exitCode=1;
