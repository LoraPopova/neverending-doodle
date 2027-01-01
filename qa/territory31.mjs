// Reference-style geometry based on the user's observation: separated nested loops
// spread across the canvas, with several long curves in between.
// This is an approximate synthetic fixture, not a reconstruction of stroke order
// from the screenshot. No image or user-specific pixel data is stored in this repo.
import {readFileSync} from 'node:fs';
import {createHarness} from './suite.mjs';
const file=process.argv[2]??'adaptive31.html';
const html=readFileSync(file,'utf8');
const profiles=[['iPad portrait',{width:834,height:1056,footer:147}],['landscape',{width:1024,height:768,footer:88}]];
const figureData=[
  [.19,.080,.105,.079],[.48,.128,.116,.085],[.80,.222,.139,.121],
  [.055,.248,.055,.073],[.230,.307,.106,.102],[.522,.395,.149,.119],
  [.080,.507,.079,.087],[.313,.570,.105,.082],[.809,.547,.143,.134],
  [.163,.718,.097,.083],[.537,.684,.111,.078],[.907,.746,.062,.047],
  [.356,.825,.067,.057],[.714,.846,.119,.086],[.105,.930,.055,.047],
  [.544,.922,.041,.039],
];
function referenceDrawing(h){
  const starts=[];
  const point=([x,y])=>[Math.max(1,Math.min(h.width-1,x*h.width)),Math.max(1,Math.min(h.height()-1,y*h.height()))];
  h.input('width',3);
  for(let i=0;i<figureData.length;i++){
    const [cx,cy,rx,ry]=figureData[i];
    for(const [j,scale] of [1,.62,.27].entries()){
      h.palette(j===1?2:0);
      const points=Array.from({length:48},(_,k)=>{
        const a=(i%5*.38)+k/47*Math.PI*1.88,wobble=1+.07*Math.sin(a*3+i);
        return point([cx+rx*scale*wobble*Math.cos(a),cy+ry*scale*wobble*Math.sin(a)]);
      });
      h.stroke(points);starts.push(points[0]);
    }
  }
  h.palette(2);
  for(const path of [
    [[.94,.45],[.97,.53],[.99,.60],[.96,.65],[.93,.62],[.90,.69],[.85,.71],[.79,.74],[.75,.69]],
    [[.27,.77],[.35,.67],[.40,.64],[.45,.57],[.49,.62],[.55,.53],[.59,.55],[.61,.62],[.64,.62],[.67,.70],[.72,.69]],
    [[.15,.85],[.16,.94],[.20,.83],[.24,.92],[.24,.85],[.29,.96],[.34,.92],[.39,.98],[.44,.85],[.46,.86],[.50,.84],[.46,.79],[.39,.76]],
  ]){
    const points=path.map(point);h.stroke(points);starts.push(points[0]);
  }
  h.settle();return starts;
}
const visible=a=>a.filter(v=>v>.1).length;
const opaque=a=>a.filter(v=>v>.95).length;
const mean=a=>a.reduce((s,n)=>s+n,0)/a.length;
const round=n=>Math.round(n*100)/100;
let pass=0,total=0;
for(const [profile,opts] of profiles){
  const make=()=>createHarness(html,opts);
  console.log('\n'+profile+' — perceived territory');
  const check=(id,title,fn)=>{
    total++;
    try{const [ok,data]=fn();if(ok)pass++;else process.exitCode=1;console.log(ok?'PASS':'FAIL',id,title,JSON.stringify(data));}
    catch(e){process.exitCode=1;console.log('ERROR',id,title,String(e.stack??e));}
  };
  check('T01','A screenful of separated nested outlines responds at 33%',()=>{
    const h=make(),p=referenceDrawing(h),results={};
    for(const density of [100,65,55,33,20,33,55,65,100]){
      h.input('capacity',density);h.settle();
      const a=h.sample(p);(results[density]??=[]).push(a);
    }
    const a=results[33][0],b=results[65][0],restored=results[100][1];
    const maxDiff=Math.max(...a.map((v,i)=>Math.abs(v-results[33][1][i])));
    return [mean(b)>.85&&mean(a)<.85&&mean(b)-mean(a)>.15&&visible(a)>0&&opaque(restored)===p.length&&maxDiff<.04,
      {strokes:p.length,visible65:visible(b),mean65:round(mean(b)),visible33:visible(a),mean33:round(mean(a)),visible20:visible(results[20][0]),restored:opaque(restored),maxRepeatDiff:round(maxDiff)}];
  });
  check('T02','Thin diagonal at 33% retains most of the already visible outlines',()=>{
    const h=make(),p=referenceDrawing(h);h.input('capacity',33);h.settle();const before=h.sample(p);
    h.input('width',1);
    const start=[3,3];h.stroke([start,[h.width-3,h.height()-3]]);h.settle();const after=h.sample(p);
    return [visible(before)>0&&visible(after)>=Math.ceil(visible(before)*.75)&&h.opacityAt(start)>.95,
      {before:visible(before),after:visible(after),diagonal:round(h.opacityAt(start))}];
  });
  check('T03','A few small loops on a largely empty screen stay fully visible at 33%',()=>{
    const h=make(),starts=[];
    for(const [x,y] of [[.25,.25],[.5,.4],[.74,.65]]){
      const pts=Array.from({length:31},(_,i)=>[h.width*(x+.035*Math.cos(i/30*2*Math.PI)),h.height()*(y+.035*Math.sin(i/30*2*Math.PI))]);
      starts.push(pts[0]);h.stroke(pts);
    }
    h.input('capacity',33);h.settle();const a=h.sample(starts);
    return [opaque(a)===starts.length,{visible:visible(a),fullyVisible:opaque(a),strokes:starts.length}];
  });
}
console.log('\n'+pass+'/'+total+' passed');
