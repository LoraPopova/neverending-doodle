// Neverending Doodle: deterministic regression suite.
// Executes the application's inline JS against simulated DOM, pointer and Canvas APIs.
// It does not simulate browser layout, GPU rendering, or real touch hardware.
export function createHarness(html, { width = 1024, height = 768, footer = 88, canvasFactory = null, injectOverdraw = false } = {}) {
  const script = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map(m=>m[1]).join('\n');
  if (!script.trim()) throw new Error('No inline script was found');
  let now = 0, pending = [];
  class Element {
    constructor(id, value = '') {
      this.id = id; this.value = value; this.style = {}; this.dataset = {};
      this.textContent=''; this.listeners = {}; this.disabled = false;
      const classes = new Set();
      this.classList = {
        add: v=>classes.add(v), remove:v=>classes.delete(v), contains:v=>classes.has(v),
        toggle:(v,force)=>{const set=force??!classes.has(v);set?classes.add(v):classes.delete(v);return set}
      };
    }
    addEventListener(type, cb) { (this.listeners[type]??=[]).push(cb); }
    dispatch(type, data={}) {
      const e = {target:this, currentTarget:this, preventDefault(){}, ...data};
      this['on'+type]?.(e);
      for(const cb of this.listeners[type]??[]) cb(e);
    }
    setPointerCapture() {}
    releasePointerCapture() {}
    getBoundingClientRect() { return {x:0,y:0,left:0,top:height-footer,width,height:footer,right:width,bottom:height}; }
  }
  const ids = Object.fromEntries(['art','capacity','mode','fade','width','capval','fadeval','caplabel','live','zen','show','undo','clear','restore'].map(id=>[id,new Element(id)]));
  Object.assign(ids.capacity,{value:'65',min:'10',max:'100'});
  ids.mode.value='adaptive';ids.fade.value='5';ids.width.value='3';
  const swatches = [...html.matchAll(/data-c="(#[0-9a-f]+)"/gi)].map((m,i)=>{
    const e=new Element('sw'+i);e.dataset.c=m[1];return e;
  });
  const body=new Element('body'), panel=new Element('footer');
  // Every surface records its draw calls. If canvasFactory is supplied, the
  // same operations also execute on a real Canvas2D renderer for pixel tests.
  function attachSurface(element,initialW=300,initialH=150){
    const surface=canvasFactory?.(initialW,initialH);
    let w=initialW,h=initialH,path=[],paths=[];
    element.surface=surface;
    element.getPaths=()=>paths;
    Object.defineProperties(element,{
      width:{get:()=>w,set:v=>{w=Number(v);paths=[];if(surface)surface.width=w}},
      height:{get:()=>h,set:v=>{h=Number(v);paths=[];if(surface)surface.height=h}},
    });
    const native=surface?.getContext('2d');
    const ctx={
      setTransform(...args){native?.setTransform(...args)},
      clearRect(...args){paths=[];native?.clearRect(...args)},
      beginPath(){path=[];native?.beginPath()},
      moveTo(x,y){path.push([x,y]);native?.moveTo(x,y)},
      lineTo(x,y){path.push([x,y]);native?.lineTo(x,y)},
      arc(...args){native?.arc(...args)},
      fill(){native?.fill()},
      setLineDash(dash){native?.setLineDash(dash)},
      createRadialGradient(...args){return native?.createRadialGradient(...args)??{addColorStop(){}}},

      stroke(){
        if(path.length)paths.push({points:path.slice(),alpha:this.globalAlpha,color:this.strokeStyle,width:this.lineWidth});
        if(native){
          native.stroke();
          if(injectOverdraw&&path.length>2){
            // Deliberate duplicate coverage at chunk-boundary-like vertices.
            // Not a claim to emulate WebKit exactly; tests exercise the failure
            // mechanism using real alpha compositing, including opaque layers.
            native.fillStyle=this.strokeStyle;
            for(let i=20;i<path.length-1;i+=20){
              native.beginPath();native.arc(path[i][0],path[i][1],this.lineWidth/2,0,Math.PI*2);native.fill();
            }
          }
        }
      },
      drawImage(source,...args){
        // App's layer paths are expressed in the same logical coordinates as
        // main paths. Real pixel tests independently verify offsets/clipping.
        for(const s of source.getPaths())paths.push({...s,alpha:s.alpha*this.globalAlpha});
        if(native)native.drawImage(source.surface,...args);
      }
    };
    for(const [key,value] of Object.entries({globalAlpha:1,strokeStyle:'#000',lineWidth:1,lineCap:'butt',lineJoin:'miter',fillStyle:'#000',globalCompositeOperation:'source-over'})){
      if(native)Object.defineProperty(ctx,key,{get:()=>native[key],set:v=>{native[key]=v}});
      else ctx[key]=value;
    }
    element.getContext=()=>ctx;
    element.readPixel=(x,y)=>Array.from(native.getImageData(x,y,1,1).data);
    element.readPixels=()=>native.getImageData(0,0,w,h);
    return element;
  }
  attachSurface(ids.art);
  ids.art.getBoundingClientRect=()=>({x:0,y:0,left:0,top:0,width,height:parseFloat(ids.art.style.height)||height});
  const document={
    body,getElementById:id=>ids[id]??(ids[id]=new Element(id)),
    querySelector:s=>s==='footer'?panel:s==='#art'?ids.art:null,
    querySelectorAll:s=>s==='.sw'?swatches:[],
    createElement:tag=>tag==='canvas'?attachSurface(new Element('layer')):new Element(tag)
  };
  const ctx=ids.art.getContext('2d');
  const getDrawn=()=>ids.art.getPaths();
  const globals={document,innerWidth:width,innerHeight:height,devicePixelRatio:2,
    performance:{now:()=>now},requestAnimationFrame:cb=>{pending.push(cb);return pending.length},
    addEventListener(){},ResizeObserver:class {observe(){} disconnect(){}}
  };
  // No application internals are accessed. Interact via the same callbacks as the UI.
  Function(...Object.keys(globals),script)(...Object.values(globals));
  function step(ms=50){now+=ms;const q=pending;pending=[];for(const f of q)f(now);}
  function settle(ms=1300){for(let left=ms;left>0;left-=50)step(Math.min(50,left));}
  function input(id,value){ids[id].value=String(value);ids[id].dispatch('input');ids[id].dispatch('change');}
  function click(id){ids[id].dispatch('click');}
  function pointer(type,p){now+=2;ids.art.dispatch('pointer'+type,{pointerId:7,pointerType:'touch',clientX:p[0],clientY:p[1]});}
  function stroke(points,{release=true}={}){
    pointer('down',points[0]);points.slice(1).forEach(p=>pointer('move',p));
    if(release)pointer('up',points.at(-1));step(16);
  }
  function opacityAt(p){
    return Math.max(0,...getDrawn().filter(s=>Math.hypot(s.points[0][0]-p[0],s.points[0][1]-p[1])<.1).map(s=>s.alpha));
  }
  function sample(starts){return starts.map(opacityAt);}
  if(ids.live)click('live'); // Remove decorative flicker for quantitative tests.
  input('fade',1);input('mode','adaptive');input('capacity',100);settle();
  return {width,height:()=>parseFloat(ids.art.style.height),input,click,pointer,stroke,step,settle,opacityAt,sample,
    palette:i=>swatches[i].dispatch('click'), frame:()=>getDrawn().map(s=>({...s,points:s.points.slice()})),
    readPixel:(x,y)=>ids.art.readPixel(Math.floor(x*2),Math.floor(y*2)),readPixels:()=>ids.art.readPixels()};
}

const mean=a=>a.reduce((s,n)=>s+n,0)/Math.max(1,a.length);
const visible=a=>a.filter(v=>v>.1).length;
const opaque=a=>a.filter(v=>v>.95).length;
const almost=(a,b,t=.04)=>Math.abs(a-b)<=t;
const round=n=>Math.round(n*100)/100;
function circles(h){
  const starts=[];
  for(let r=0;r<6;r++)for(let c=0;c<8;c++){
    const x=(c+.5)*h.width/8,y=(r+.5)*h.height()/6,rx=h.width/8*.31,ry=h.height()/6*.31;
    const points=Array.from({length:25},(_,i)=>[x+rx*Math.cos(i*Math.PI/12),y+ry*Math.sin(i*Math.PI/12)]);
    starts.push(points[0]);h.stroke(points);
  }
  h.settle();return starts;
}
function hatch(h){
  const starts=[];h.input('width',9);
  for(let r=0;r<5;r++)for(let c=0;c<7;c++){
    const x=(c+.13)*h.width/7,y=(r+.13)*h.height()/5,w=h.width/7*.74,hh=h.height()/5*.74;
    const points=Array.from({length:18},(_,i)=>[x+(i%4===0||i%4===3?0:w),y+Math.floor(i/2)*hh/8]);
    starts.push(points[0]);h.stroke(points);
  }
  h.settle();return starts;
}
export function runSuite(html, options={}){
  const results=[];
  function test(id,title,fn){
    try{
      const h=createHarness(html,options);
      const {pass,evidence}=fn(h);
      results.push({id,title,status:pass?'PASS':'FAIL',evidence});
    }catch(error){results.push({id,title,status:'ERROR',evidence:String(error.stack??error)});}
  }
  test('D01','Ink, color and continuous stroke',h=>{
    h.palette(1);const p=[[20,50],[40,70],[80,100],[120,130]];h.stroke(p);h.settle();
    const [s]=h.frame();return {pass:h.frame().length===1&&s?.points.length>=4&&s.color.toLowerCase()==='#f0a6b5'&&s.alpha>.95,evidence:s?{paths:h.frame().length,points:s.points.length,color:s.color,alpha:round(s.alpha)}:{paths:0}};
  });
  test('D02','Sparse drawing does not fade at low density',h=>{
    h.input('capacity',10);const points=[[40,50],[95,70]];h.stroke(points);h.settle();
    return {pass:h.opacityAt(points[0])>.95,evidence:{alpha:round(h.opacityAt(points[0]))}};
  });
  test('D03','Density has a meaningful effect on dense drawing',h=>{
    const p=hatch(h);h.input('capacity',90);h.settle();const high=h.sample(p);
    h.input('capacity',20);h.settle();const low=h.sample(p);
    return {pass:opaque(high)>=p.length*.85&&mean(high)-mean(low)>.2&&visible(low)>0,evidence:{strokes:p.length,high:{visible:visible(high),mean:round(mean(high))},low:{visible:visible(low),mean:round(mean(low))}}};
  });
  test('D04','Reversibility and per-stroke monotonicity at fixed drawing',h=>{
    const p=hatch(h),scans=[];for(const d of [100,80,40,20,10,20,40,80,100]){h.input('capacity',d);h.settle();scans.push(h.sample(p));}
    let violations=0;
    for(let i=1;i<scans.length;i++)for(let j=0;j<p.length;j++){
      if(i<=4?scans[i][j]>scans[i-1][j]+.04:scans[i][j]<scans[i-1][j]-.04)violations++;
    }
    let repeatViolations=0;for(let i=0;i<4;i++)for(let j=0;j<p.length;j++)if(!almost(scans[i][j],scans[8-i][j]))repeatViolations++;
    return {pass:violations===0&&repeatViolations===0&&opaque(scans[8])===p.length,evidence:{visible:scans.map(visible),mean:scans.map(a=>round(mean(a))),violations,repeatViolations,restored:opaque(scans[8]),strokes:p.length}};
  });
  test('D05','Oldest strokes fade first; newest drawing remains',h=>{
    const p=hatch(h);h.input('capacity',20);h.settle();const a=h.sample(p);
    const oldest=mean(a.slice(0,7)),newest=mean(a.slice(-7));
    return {pass:newest>.85&&oldest<newest-.2,evidence:{oldest:round(oldest),newest:round(newest),visible:visible(a)}};
  });
  test('D06','Thin diagonal must not erase the entire existing drawing',h=>{
    const p=circles(h);h.input('capacity',20);h.settle();const before=h.sample(p);
    h.input('width',1);
    const start=[5,5];h.stroke(Array.from({length:45},(_,i)=>[5+(h.width-10)*i/44,5+(h.height()-10)*i/44]));h.settle();
    const after=h.sample(p),diag=h.opacityAt(start);
    return {pass:visible(before)>0&&visible(after)>=Math.ceil(visible(before)*.5)&&diag>.95,evidence:{before:visible(before),after:visible(after),diagonal:round(diag)}};
  });
  test('D07','Density changes during an active stroke; final state matches same completed strokes',h=>{
    const p=hatch(h),path=[[10,20],[50,35],[90,50],[130,68],[170,85]];
    h.input('capacity',80);h.settle();h.stroke(path.slice(0,2),{release:false});
    const alphas=[];
    for(const [i,d] of [15,90,20].entries()){h.input('capacity',d);h.pointer('move',path[i+2]);h.settle();alphas.push(h.opacityAt(path[0]));}
    h.pointer('up',path.at(-1));h.settle();const completed=h.sample([...p,path[0]]);
    // Same geometry, colors, order, and final density, without moving the slider mid-stroke.
    const ref=createHarness(html,options);const q=hatch(ref);ref.input('capacity',20);ref.settle();ref.stroke(path);ref.settle();const expected=ref.sample([...q,path[0]]);
    const maxDiff=Math.max(...completed.map((a,i)=>Math.abs(a-expected[i])));
    return {pass:alphas.every(a=>a>.95)&&h.opacityAt(path[0])>.95&&maxDiff<.05,evidence:{active:alphas.map(round),released:round(h.opacityAt(path[0])),maxDiff:round(maxDiff),visible:visible(completed),referenceVisible:visible(expected)}};
  });
  test('D08','Undo removes only the newest stroke even after fading; restore recovers the rest',h=>{
    const p=hatch(h);h.input('capacity',10);h.settle();h.click('undo');h.settle();h.click('restore');h.settle();const a=h.sample(p);
    return {pass:opaque(a.slice(0,-1))===p.length-1&&a.at(-1)<.01,evidence:{restored:opaque(a.slice(0,-1)),expected:p.length-1,undoneAlpha:round(a.at(-1))}};
  });
  test('D09','Idle density mode is stable after animation settles',h=>{
    const p=hatch(h);h.input('capacity',20);h.settle();const a=h.sample(p);h.settle(10000);const b=h.sample(p);
    const diff=Math.max(...a.map((v,i)=>Math.abs(v-b[i])));
    return {pass:diff<.01,evidence:{maxDiff:round(diff)}};
  });
  test('D10','Drawing stops before toolbar (pointer crosses lower boundary)',h=>{
    const end=h.height();h.stroke([[20,end-30],[50,end-10],[65,end+15],[85,end+30]]);h.settle();
    const maxY=Math.max(0,...h.frame().flatMap(s=>s.points.map(p=>p[1])));
    return {pass:h.frame().length>0&&maxY<end,evidence:{canvasBottom:end,maxY:round(maxY)}};
  });
  test('D11','Clear removes both visible and faded history',h=>{
    const p=hatch(h);h.input('capacity',10);h.settle();h.click('clear');h.click('restore');h.settle();
    return {pass:h.frame().length===0&&visible(h.sample(p))===0,evidence:{paths:h.frame().length}};
  });
  test('D12','Fade is gradual and does not oscillate once settled',h=>{
    const p=hatch(h);h.input('capacity',10);h.step(50);const early=mean(h.sample(p));h.settle(400);const middle=mean(h.sample(p));h.settle(1000);const final=mean(h.sample(p));h.settle(1000);const late=mean(h.sample(p));
    return {pass:early>middle+.02&&middle>final+.02&&almost(final,late,.01),evidence:{early:round(early),middle:round(middle),final:round(final),late:round(late)}};
  });
  test('D13','Distinct strokes must not all fade together at low density',h=>{
    const p=hatch(h);h.input('capacity',10);h.settle();const a=h.sample(p);
    return {pass:opaque(a)>0&&a.some(v=>v<.05),evidence:{fullyVisible:opaque(a),hidden:a.filter(v=>v<.05).length,partial:a.filter(v=>v>=.05&&v<=.95).length}};
  });
  test('D14','Moving density during a long thin stroke does not wipe previous drawing',h=>{
    const p=circles(h);h.input('capacity',20);h.settle();const before=visible(h.sample(p));
    h.input('width',1);
    const start=[5,5],end=[h.width-5,h.height()-5];
    h.stroke([start,[end[0]*.3,end[1]*.3]],{release:false});
    h.input('capacity',80);h.pointer('move',[end[0]*.7,end[1]*.7]);h.settle();
    h.input('capacity',20);h.pointer('move',end);h.settle();
    const active=visible(h.sample(p));const ink=h.opacityAt(start);
    h.pointer('up',end);h.settle();const released=visible(h.sample(p));
    return {pass:before>0&&active>=Math.ceil(before*.5)&&released>=Math.ceil(before*.5)&&ink>.95,evidence:{before,active,released,activeInk:round(ink)}};
  });
  return results;
}
