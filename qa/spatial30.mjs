// Additional spatial-engine acceptance checks. Run after the core regression suite.
import {readFileSync} from 'node:fs';
import {createHarness} from './suite.mjs';
const file=process.argv[2]??'adaptive30.html';
const html=readFileSync(file,'utf8');
const profiles=[['landscape',{width:1024,height:768,footer:88}],['portrait',{width:768,height:1024,footer:104}]];
const visible=a=>a.filter(v=>v>.1).length;
const rounded=n=>Math.round(n*100)/100;
let passed=0,total=0;
for(const [profile,options] of profiles){
  console.log('\n'+profile+' — spatial checks');
  const make=()=>createHarness(html,options);
  const check=(id,title,fn)=>{
    total++;
    try{const [pass,details]=fn();if(pass)passed++;else process.exitCode=1;console.log(pass?'PASS':'FAIL',id,title,JSON.stringify(details))}
    catch(error){process.exitCode=1;console.log('ERROR',id,title,String(error.stack??error))}
  };
  function bars(h,count,width){
    h.input('width',width);
    const points=[];
    for(let i=0;i<count;i++){
      const y=(i+1)*h.height()/(count+1),p=[h.width*.04,y];
      h.stroke([p,[h.width*.96,y]]);points.push(p);
    }
    h.settle();return points;
  }
  check('S01','Overlapping geometry uses the same spatial footprint',()=>{
    const h=make();h.input('capacity',10);h.input('width',9);
    const path=[[40,40],[95,65],[145,40],[210,90]];
    for(let i=0;i<80;i++)h.stroke(path);
    h.settle();const paths=h.frame();
    return [paths.length===80&&paths.every(s=>s.alpha>.95),{visible:paths.length,expected:80}];
  });
  check('S02','Thick ink takes more space than the same thin paths',()=>{
    const thin=make(),thick=make();
    const p=bars(thin,12,1),q=bars(thick,12,15);
    thin.input('capacity',20);thick.input('capacity',20);thin.settle();thick.settle();
    const a=visible(thin.sample(p)),b=visible(thick.sample(q));
    return [a>=9&&a>b+2,{thin:a,thick:b,strokes:12}];
  });
  check('S03','Rapid slider switches during active ink restore every stroke at 100%',()=>{
    const h=make(),p=bars(h,30,9),start=[10,20];
    h.stroke([start,[60,100]],{release:false});
    for(let i=0;i<35;i++){
      h.input('capacity',[10,95,20,75,30,100,15][i%7]);
      h.pointer('move',[70+i*5,110+i*3]);h.step(16);
      if(h.opacityAt(start)<.95)return [false,{activeLostAt:i}];
    }
    h.pointer('up',[240,212]);h.input('capacity',100);h.settle();
    const a=h.sample([...p,start]);return [a.every(v=>v>.95),{restored:visible(a),expected:a.length}];
  });
  check('S04','Undo restores exact previous visibility at unchanged density',()=>{
    const h=make(),p=bars(h,22,12);h.input('capacity',25);h.settle();
    const before=h.sample(p);h.stroke([[1,1],[h.width-1,h.height()-1]]);h.settle();
    h.click('undo');h.settle();const after=h.sample(p);
    const delta=Math.max(...before.map((v,i)=>Math.abs(v-after[i])));
    return [delta<.01,{maxAlphaDelta:rounded(delta),visibleBefore:visible(before),visibleAfter:visible(after)}];
  });
  check('S05','Long continuous stroke is retained without the old 30,000-segment truncation',()=>{
    const h=make(),n=35001;
    const points=Array.from({length:n},(_,i)=>[30+(i%201)*.25,40+Math.floor(i/201)*.25]);
    h.stroke(points);h.settle();h.input('capacity',10);h.settle();h.click('restore');h.settle();
    const [s]=h.frame();
    return [s?.points.length===n&&s.alpha>.95,{points:s?.points.length,expected:n}];
  });
  check('S06','Changing brush/color mid-stroke applies to the next stroke, not old geometry',()=>{
    const h=make();h.palette(1);h.input('width',3);h.stroke([[20,40],[60,80]],{release:false});
    h.palette(2);h.input('width',12);h.pointer('move',[100,120]);h.pointer('up',[100,120]);
    h.stroke([[200,100],[240,140]]);h.settle();const [a,b]=h.frame();
    return [a?.color==='#f0a6b5'&&a.width===3&&b?.color==='#a4d6c3'&&b.width===12,{first:a&&[a.color,a.width],second:b&&[b.color,b.width]}];
  });
  check('S07','A pointer starting outside the drawing area produces no ink',()=>{
    const h=make();h.stroke([[30,h.height()+5],[40,h.height()+10]]);
    h.settle();return [h.frame().length===0,{paths:h.frame().length}];
  });
  check('S08','Time mode and disabled fading do not delete the stroke history',()=>{
    const h=make(),p=[[100,100],[300,120]];h.input('mode','time');h.input('capacity',5);
    h.stroke(p);h.settle(6500);const hidden=h.opacityAt(p[0]);h.click('restore');h.settle();
    const restored=h.opacityAt(p[0]);h.input('mode','off');h.input('capacity',10);h.settle();
    return [hidden<.01&&restored>.95&&h.opacityAt(p[0])>.95,{hidden:rounded(hidden),restored:rounded(restored),off:rounded(h.opacityAt(p[0]))}];
  });
}
console.log('\n'+passed+'/'+total+' passed');
