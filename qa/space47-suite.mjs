import {createHarness} from './suite.mjs';
function make(html,canvasFactory,opts={}){
 const h=createHarness(html,{width:834,height:985,footer:80,canvasFactory,...opts});
 h.input('mode','hybrid');h.input('capacity',100);h.input('width',3);h.input('smooth',0);h.settle();return h;
}
function ellipse(cx,cy,rx,ry,angle=0,n=96){
 const c=Math.cos(angle),s=Math.sin(angle);
 return Array.from({length:n+1},(_,i)=>{const a=i/n*2*Math.PI,x=rx*Math.cos(a),y=ry*Math.sin(a);return [cx+x*c-y*s,cy+x*s+y*c]});
}
function path(h,p){h.stroke(p)}
// A spacious composition inspired by the screenshot layout, not a tracing
// of the user's art: long contours left, loose motifs right, small central
// flower and broadly empty lower-left quadrant.
function looseComposition(h){
 const p=[];
 function add(q){p.push(q);path(h,q)}
 for(const [x,y,rx,ry,a] of [[115,220,53,177,-.16],[252,220,38,172,.04],[327,220,25,158,.08],[32,324,20,127,-.36]])add(ellipse(x,y,rx,ry,a));
 // The central motifs come first chronologically so the old coarse budget
 // is likely to discard them before later large outlines.
 // (Order in the second test intentionally differs.)
 add(ellipse(407,550,54,49));
 for(let k=0;k<6;k++){const a=(k+.5)*Math.PI/3;add(ellipse(407+91*Math.cos(a),550+91*Math.sin(a),40,23,a))}
 add(ellipse(415,234,11,190,.05));add(ellipse(400,750,9,147,.04));
 add([[572,54],[805,43],[814,250],[602,252],[603,220],[760,220],[755,81],[601,78],[605,141],[702,158],[678,174],[570,170],[558,98],[572,54]]);
 add([[443,265],[510,269],[485,394],[435,391],[443,265]]);
 add([[510,394],[543,273],[577,268],[626,290],[596,305],[543,306],[544,325],[613,331],[601,349],[534,350],[535,366],[600,367],[598,394],[510,394]]);
 add([[655,264],[804,269],[807,348],[787,356],[779,289],[764,286],[755,350],[740,353],[731,291],[717,289],[705,355],[690,352],[686,291],[669,286],[660,351],[650,345],[655,264]]);
 add([[646,374],[793,377],[806,427],[755,446],[577,490],[532,440],[596,414],[602,387],[646,374]]);
 add(ellipse(690,534,103,54,0));add(ellipse(690,534,83,29,0));
 for(let j=0;j<4;j++)add(ellipse(681+j*29,620,12,17,-.4));
 add([[579,617],[810,682],[791,803],[752,816],[574,660],[579,617]]);
 add([[637,660],[777,706],[772,746],[735,725],[637,660]]);
 add([[531,661],[765,857],[547,889],[474,749],[531,661]]);
 add([[511,720],[636,826],[557,841],[511,720]]);
 for(let j=0;j<3;j++)add(ellipse(438+j*8,765+j*57,23,21,.2));
 add([[278,716],[333,606],[366,661],[350,737],[278,716]]);
 return p;
}
function pixelDiff(a,b){let n=0;for(let i=3;i<a.length;i+=4)if(Math.abs(a[i]-b[i])>4)n++;return n}
export function runSpaceSuite(html,canvasFactory){
 const report=[];
 const check=(id,title,fn)=>{try{const [pass,details]=fn();report.push({id,title,status:pass?'PASS':'FAIL',details})}catch(e){report.push({id,title,status:'ERROR',details:String(e.stack??e)})}};
 check('P01','Spacious large outlines at iPad portrait size stay fully visible at 71% and 83%',()=>{
   const h=make(html,canvasFactory);looseComposition(h);h.settle();
   const all=h.readPixels().data;h.input('capacity',83);h.settle(11000);const d83=pixelDiff(all,h.readPixels().data);
   h.input('capacity',71);h.settle(11000);const d71=pixelDiff(all,h.readPixels().data);
   h.input('capacity',25);h.settle(11000);const d25=pixelDiff(all,h.readPixels().data);
   h.input('capacity',100);h.settle(1500);const restore=pixelDiff(all,h.readPixels().data);
   return [d83===0&&d71===0&&d25>1000&&restore===0,{d83,d71,d25,restore}];
 });
 check('P02','A genuinely filled hatch pattern still frees space at 71%, restores fully at 100%',()=>{
   const h=make(html,canvasFactory);for(let y=20;y<890;y+=13)h.stroke([[12,y],[821,y]]);
   h.settle();const all=h.readPixels().data;h.input('capacity',71);h.settle(11000);const diff=pixelDiff(all,h.readPixels().data);
   h.input('capacity',100);h.settle(1500);const restored=pixelDiff(all,h.readPixels().data);
   return [diff>10000&&restored===0,{diff,restored}];
 });
 check('P03','A few repeated small shapes in one area do not suddenly consume the whole canvas',()=>{
   const h=make(html,canvasFactory);for(let i=0;i<35;i++)h.stroke(ellipse(160+i%4*3,220+i%5*3,40,52));
   h.settle();const all=h.readPixels().data;h.input('capacity',23);h.settle(10000);const diff=pixelDiff(all,h.readPixels().data);
   return [diff===0,{diff}];
 });
 check('P04','Long-session low/high changes restore exact pixels and retain the newest tail',()=>{
   const h=make(html,canvasFactory,{width:512,height:640,footer:80});
   h.input('fade',1);for(let i=0;i<120;i++){const x=18+(i%10)*49,y=14+Math.floor(i/10)*46;h.stroke([[x,y],[x+25,y+9]]);if(i%20===19){h.input('capacity',35);h.settle(2500);h.input('capacity',85);h.settle(800)}}
   h.input('capacity',100);h.settle(1000);const all=h.readPixels().data;
   h.input('capacity',20);h.settle(5000);const low=pixelDiff(all,h.readPixels().data);
   h.input('capacity',100);h.settle(1300);const restored=pixelDiff(all,h.readPixels().data);
   return [low>1000&&restored===0,{low,restored}];
 });
 return report;
}
