// Neverending Doodle: deterministic regression suite.
// Executes the application's inline JS against simulated DOM, pointer and Canvas APIs.
// It does not simulate browser layout, GPU rendering, or real touch hardware.
export function createHarness(html, { width = 1024, height = 768, footer = 88, canvasFactory = null, injectOverdraw = false, audit = false } = {}) {
  const script = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map(m=>m[1]).join('\n');
  if (!script.trim()) throw new Error('No inline script was found');
  let now = 0, pending = [], viewportW=width, viewportH=height, footerH=footer, dpr=2;
  const resizeListeners=[],resizeObservers=[];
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
    getBoundingClientRect() { return {x:0,y:0,left:0,top:viewportH-footerH,width:viewportW,height:footerH,right:viewportW,bottom:viewportH}; }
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
  ids.art.getBoundingClientRect=()=>({x:0,y:0,left:0,top:0,width:viewportW,height:parseFloat(ids.art.style.height)||viewportH});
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
    addEventListener(kind,cb){if(kind==='resize')resizeListeners.push(cb)},ResizeObserver:class {constructor(cb){this.cb=cb} observe(){resizeObservers.push(this.cb)} disconnect(){}}
  };
  // Ordinary tests use only UI callbacks. Opt-in audit reads a snapshot of
  // engine invariants and simulates a real viewport/ResizeObserver event.
  const auditCode=audit?`
  return {
    viewport(w,h,d){innerWidth=w;innerHeight=h;devicePixelRatio=d;},
    snapshot(){
      const union=new Set(),mismatches=[],mh=manualHidden();
      let sum=0;
      for(let i=history.length-1;i>=0;i--){
        const s=history[i];let n=0;
        for(const k of s.cells)if(!union.has(k)){union.add(k);n++;if(owners[k]!==s)mismatches.push(k)}
        if(n!==s.cost)mismatches.push('cost:'+s.id);sum+=s.cost;
      }
      return {W,H,gridW,gridH,mode:mode.value,capacity:+capacity.value,
        union:union.size,sum,mismatches,active:active?.id??null,
        alpha:history.map(s=>s.alpha),target:history.map(s=>s.target),
        ids:history.map(s=>s.id),gestures:history.map(s=>s.gesture),
        points:history.map(s=>s.points.length),zones:zones.length,
        manual:history.map(s=>mh.get(s.id)||0),layerBytes,
        costs:history.map(s=>s.cost),cutoff:autoCutoff};
    }
  };`:'';
  const inspect=Function(...Object.keys(globals),script+auditCode)(...Object.values(globals));
  function step(ms=50){now+=ms;const q=pending;pending=[];for(const f of q)f(now);}
  function settle(ms=1300){for(let left=ms;left>0;left-=50)step(Math.min(50,left));}
  function input(id,value){ids[id].value=String(value);ids[id].dispatch('input');ids[id].dispatch('change');}
  function click(id){ids[id].dispatch('click');}
  function pointer(type,p,extra={}){now+=2;ids.art.dispatch(type==='lostpointercapture'?type:'pointer'+type,{pointerId:7,pointerType:'touch',clientX:p[0],clientY:p[1],...extra});}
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
  function resizeViewport(w,h,f=footerH,d=dpr){
    if(!inspect)throw Error('Viewport simulation requires audit mode');
    viewportW=w;viewportH=h;footerH=f;dpr=d;inspect.viewport(w,h,d);
    for(const cb of resizeListeners)cb();
    for(const cb of resizeObservers)cb();
    step(16);
  }
  return {get width(){return viewportW},height:()=>parseFloat(ids.art.style.height),input,click,pointer,stroke,step,settle,opacityAt,sample,
    palette:i=>swatches[i].dispatch('click'), frame:()=>getDrawn().map(s=>({...s,points:s.points.slice()})),
    resizeViewport, inspect:()=>inspect?.snapshot(),value:id=>ids[id]?.value,
    readPixel:(x,y)=>ids.art.readPixel(Math.floor(x*Math.min(2,dpr)),Math.floor(y*Math.min(2,dpr))),readPixels:()=>ids.art.readPixels()};
}

