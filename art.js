// Exposure and contour tuning. Only glyphs are painted on screen.
const sleeves = {
  zephyr: {extra:12, gamma:.87, contrast:1.1, threshold:24},
  moonchild: {extra:15, gamma:.82, contrast:.94, threshold:18, shadow:[88,153,206]},
  nicole: {extra:8, gamma:.88, contrast:1.25, threshold:21},
  'live-at-the-wiltern': {extra:24, gamma:.70, contrast:.85, threshold:9, shadow:[214,168,138]},
  buzz: {extra:11, gamma:.90, contrast:1.22, threshold:23}
};

const clamp = v => Math.min(1, Math.max(0, v));
const glyphCache = new Map();
const alphabet = ".,:;'-~=+*!?/iltruvxznoakpqbdh0O8964&%$#MBW@";
let master;

function drawAlphabet() {
  const source = document.createElement('canvas');
  source.width = 40*alphabet.length;
  source.height = 54;
  const pen = source.getContext('2d');
  pen.font = '500 62px Plex,monospace';
  pen.textAlign = 'center';
  pen.fillStyle = pen.strokeStyle = 'white';
  pen.lineWidth = 1.6;
  for (let i=0;i<alphabet.length;i++) {
    pen.fillText(alphabet[i],i*40+20,47);
    pen.strokeText(alphabet[i],i*40+20,47);
  }
  return source;
}

// Sort by measured ink coverage. The same symbol has a different weight
// at 4px and 10px. Cache only the non-empty pixels of each glyph.
function glyphs(w,h,size) {
  const key = w+'x'+h+'@'+size;
  if (glyphCache.has(key)) return glyphCache.get(key);
  master ??= drawAlphabet();
  const strip = document.createElement('canvas');
  strip.width = alphabet.length*w;
  strip.height = h;
  const ctx = strip.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(master,0,0,strip.width,h);
  const data = ctx.getImageData(0,0,strip.width,h).data;
  const tiles = Array.from(alphabet,(char,i)=>{
    const mask = [];
    let total=0;
    for (let y=0;y<h;y++) {
      for (let x=0;x<w;x++) {
        const alpha = data[4*(y*strip.width+i*w+x)+3];
        const v = Math.min(255,Math.max(0,Math.round(alpha*1.18-7)));
        // Store the pixel offset above the low byte of opacity.
        if (v) mask.push(((y*size+x)<<8)|v);
        total+=v;
      }
    }
    return {char,mask:new Uint32Array(mask),coverage:total/(255*w*h)};
  }).sort((a,b)=>a.coverage-b.coverage);
  const font={w,h,tiles,star:tiles.find(g=>g.char==='*')};
  // Bound the cache as the user changes density or rotates a device.
  if (glyphCache.size>=48) glyphCache.delete(glyphCache.keys().next().value);
  glyphCache.set(key,font);
  return font;
}

function sideInset(image) {
  const ratio=image.width/image.height;
  return ratio<.95 ? (1-ratio)/2 : 0;
}

function sample(image,cols,rows) {
  const canvas = document.createElement('canvas');
  canvas.width=cols;
  canvas.height=rows;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality='high';
  // Preserve the aspect ratio of a portrait cover on the square stage.
  const inset=sideInset(image);
  const width=Math.round(cols*(1-2*inset));
  ctx.drawImage(image,Math.floor((cols-width)/2),0,width,rows);
  const rgb=ctx.getImageData(0,0,cols,rows).data;
  const light = new Float32Array(cols*rows);
  for (let k=0;k<light.length;k++) {
    light[k]=rgb[k*4]*.3+rgb[k*4+1]*.6+rgb[k*4+2]*.1;
  }
  return {rgb,light,cols,rows};
}

// A local, two-scale unsharp mask preserves contours without lifting the
// black point of the entire sleeve.
function detailAt(grid,k,step) {
  const {cols,rows,light}=grid;
  const x=k%cols, y=Math.floor(k/cols);
  const l=Math.min(x,step),r=Math.min(cols-1-x,step);
  const t=Math.min(y,step)*cols,b=Math.min(rows-1-y,step)*cols;
  return light[k]-(light[k-l]+light[k+r]+light[k-t]+light[k+b])*.25;
}

// Correct exposure in the scalar ink value only. The RGB proportions of
// each character come from the JPEG, including in shadows and highlights.
function toneAt(id,grid,k,x,y,peak) {
  const {gamma,contrast}=sleeves[id];
  const local=detailAt(grid,k,1)*.68+detailAt(grid,k,4)*.30;
  // Keep the darkest blue grain close to black. Raise only the shaft of light.
  const luma=grid.light[k];
  const level=(peak*.62+luma*.38)/255;
  if (id==='moonchild') {
    const beam=clamp((peak-16)/44)*clamp((160-peak)/70);
    return Math.pow(Math.max(0,level-.028)/.972,gamma)+beam*.065+local/255;
  }
  if (id==='live-at-the-wiltern') {
    // Lift the singer and guitar in the low midtones, preserving the black stage.
    const mic=clamp((.045-Math.abs(y-.375))*35)*clamp((.51-x)*40);
    const lift=(.09+.12*mic)*clamp((peak-4)/30)*clamp((170-peak)/100);
    return Math.pow(level,gamma)+lift+contrast*local/255;
  }
  return Math.pow(level,gamma)+contrast*local/255;
}

function edgeThreshold(id,x,y) {
  if (id==='zephyr') {
    if (x>.78 && y>.87) return 7; // signature
    if (x>.30 && x<.69 && y>.36 && y<.66) return 11;
  }
  if (id==='moonchild' && x>.29 && x<.70 && y>.31 && y<.68) return 6;
  if (id==='live-at-the-wiltern' && ((x>.29 && x<.62 && y>.26 && y<.53) || (x>.72 && y>.83))) return 4;
  if (id==='buzz' && x<.34 && y>.20 && y<.60) return 9;
  return sleeves[id].threshold;
}

class AlbumArt {
  constructor(canvas,id) {
    this.id=id;
    this.canvas=canvas;
    this.ctx=canvas.getContext('2d',{alpha:false});
    this.running=false;
    this.time=0;
    this.playing=false;
    this.energy=0;
    this.pointer=null;
    this.density=6;
    this.frame=this.frame.bind(this);
    this.onVisibility=()=>{
      cancelAnimationFrame(this.raf);
      this.last=0;
      if (!document.hidden) this.frame(performance.now());
    };
    document.addEventListener('visibilitychange',this.onVisibility);
  }

  async load(url) {
    const image=new Image();
    image.src=url;
    await Promise.all([image.decode(),document.fonts.load('500 30px Plex')]);
    this.image=image;
    // Keep just the visible canvas and its neighbours in memory. The decoded
    // source and the seeded grid let a returning album rebuild identically.
    this.proximity=new IntersectionObserver(([entry])=>{
      this.near=entry.isIntersecting;
      if (this.near) this.build();
      else if (this.cells) {
        this.cells=this.buffer=this.pixels=null;
        this.canvas.width=this.canvas.height=1;
      }
    },{root:this.canvas.closest('main'),rootMargin:'100% 0px'});
    this.proximity.observe(this.canvas);
    this.observer=new ResizeObserver(()=>this.build());
    this.observer.observe(this.canvas);
  }

  build() {
    const width=this.canvas.offsetWidth;
    if (!this.image || !width || !this.near) return;
    const {id}=this;
    const {extra=0,glints=[],shadow}=sleeves[id];
    const compact=width<500;
    const cols=(compact?46:78)+this.density*6+extra;

    // Even tile sizes let four finer glyphs occupy exactly one coarse cell.
    const target=Math.min(1580,Math.max(890,width*Math.max(1.9,devicePixelRatio)));
    const w=compact?8:2*Math.max(4,Math.round(target/(cols*2.4)));
    const h=2*Math.round(w*.68);
    const rows=Math.round(cols*w/h);
    const size=Math.round(w*cols*1.2);
    if (this.columns===cols && this.canvas.width===size) return;
    this.columns=cols;
    this.canvas.width=this.canvas.height=size;
    this.buffer=this.ctx.createImageData(size,size);
    this.pixels=new Uint32Array(this.buffer.data.buffer);
    const cells=[];
    let seed=721;
    const rand=()=> (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
    const base=sample(this.image,cols,rows);
    const sub=sample(this.image,cols*2,rows*2);
    const normal=glyphs(w,h,size);
    const small=glyphs(w/2,h/2,size);
    const inset=sideInset(this.image);
    const points=glints.map(([x,y])=>Math.floor(y*sub.rows)*sub.cols+Math.floor(x*sub.cols));
    const add=(grid,font,k,x,y)=>{
      const {rgb}=grid;
      let r=rgb[4*k],g=rgb[4*k+1],b=rgb[4*k+2];
      const highlight=grid===sub && points.includes(k);
      let peak=Math.max(r,g,b);
      let v=highlight ? 1 : clamp(toneAt(id,grid,k,x,y,peak));
      // In blank parts of the two dark sleeves leave a sparse, invisible field
      // for pointer ripples. No colored veil is added to the resting picture.
      const empty=peak<(shadow?5:10) || v<.018;
      if (empty) {
        if (!shadow || grid!==base || k%3!==0) return;
        [r,g,b]=shadow;
        peak=Math.max(r,g,b);
        v=.36;
      }
      const scatter=clamp(1-Math.min(x-inset,y,1-x-inset,1-y)*22);
      x+=(rand()-.5)*scatter*.041;
      y+=(rand()-.5)*scatter*.041;
      const value=v*(1-scatter*.75);
      // Choose density and intensity separately. Compensate for the actual
      // glyph coverage during shimmer so that midtones keep their shape.
      const targetInk=.5*value;
      const weight=.14+.37*Math.pow(value,.83)+.13*(rand()-.5);
      const {tiles}=font;
      let glyph=0;
      while (glyph<tiles.length-1 && tiles[glyph].coverage<weight) glyph++;
      const gain=255/peak*targetInk;
      const speed=.6+rand()*1.1,phase=rand()*6.28;
      const radius=.14+.22*speed;
      cells.push({x,y,font,glyph,highlight,empty,touch:0,maxLight:1/targetInk,r:r*gain,g:g*gain,b:b*gain,
        speed,phase,dx:0,dy:0,travelX:Math.cos(phase)*radius,travelY:Math.sin(phase)*radius});
    };
    for (let j=0;j<rows;j++) {
      for (let i=0;i<cols;i++) {
        const x=(i+.5)/cols,y=(j+.5)/rows;
        const m=2*j*sub.cols+2*i;
        const {light,cols:stride}=sub;
        const range=Math.max(light[m],light[m+1],light[m+stride],light[m+stride+1])-
          Math.min(light[m],light[m+1],light[m+stride],light[m+stride+1]);
        const edges=range+.4*Math.abs(detailAt(base,j*cols+i,1));
        const threshold=edgeThreshold(id,x,y);
        const focus=points.some(k=>k===m || k===m+1 || k===m+stride || k===m+stride+1);
        if (focus || !threshold || edges>threshold*(.68+rand()*.65)) {
          for (let v=0;v<2;v++) {
            for (let u=0;u<2;u++) {
              const col=2*i+u,row=2*j+v;
              add(sub,small,row*sub.cols+col,(col+.5)/sub.cols,(row+.5)/sub.rows);
            }
          }
        } else add(base,normal,j*cols+i,x,y);
      }
    }
    this.cells=cells;
    this.draw(0);
  }

  setMotion(enabled) {
    this.running = enabled;
    this.pointer = null;
    if (!enabled) {
      this.change=this.flight=null;
      this.spread=0;
      this.energy=0;
      if (this.cells && sleeves[this.id]?.shadow) for (const cell of this.cells) cell.touch=0;
    }
    this.onVisibility();
  }

  assembleFrom(previous) {
    if (!previous.cells) return;
    // The old stage can release its bitmap immediately. Only its glyph
    // positions and colours are needed for the trip to the next grid.
    this.change={cells:previous.cells,width:previous.canvas.width};
  }

  prepareTravel(change) {
    const size=this.buffer.width;
    const fonts=new Map();
    // Remap the source masks to this canvas stride. Adjacent albums can
    // have different resolution, glyph sizes and numbers of characters.
    for (const {font} of change.cells) {
      if (!fonts.has(font)) {
        const ratio=size/change.width;
        fonts.set(font,glyphs(Math.max(3,Math.round(font.w*ratio)),Math.max(4,Math.round(font.h*ratio)),size));
      }
    }
    change.fonts=fonts;
    change.size=size;
    change.start??=performance.now();
  }

  scatter(from,to,duration,finish) {
    this.flight={from,to,duration,finish,start:performance.now()};
  }

  frame(now) {
    const elapsed = Math.min((now-(this.last || now))/1000,.08);
    this.last = now;
    if (this.running) {
      this.time += elapsed;
      this.energy+=((this.playing?1:0)-this.energy)*(1-Math.exp(-elapsed*4));
      if (this.pointer && this.pointer.until < this.time) this.pointer = null;
    }
    const flight=this.flight;
    if (flight) {
      const progress=clamp((now-flight.start)/flight.duration);
      this.spread=flight.from+(flight.to-flight.from)*progress;
      if (progress===1) this.flight=null;
    }
    if (this.cells) this.draw(elapsed);
    if (this.running && !document.hidden) this.raf = requestAnimationFrame(this.frame);
    if (flight && !this.flight) flight.finish?.();
  }

  async exportPNG() {
    const size=3072;
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=size;
    const ctx=canvas.getContext('2d',{alpha:false});
    const buffer=ctx.createImageData(size,size);
    const fonts=new Map();
    const ratio=size/this.buffer.width;
    // Match by character, since sorting by ink at a larger size can
    // change the glyph order. Reuse the original colour and animation time.
    const enlarge=font=>{
      if (!fonts.has(font)) {
        const big=glyphs(Math.round(font.w*ratio),Math.round(font.h*ratio),size);
        const lookup=new Map(big.tiles.map(tile=>[tile.char,tile]));
        fonts.set(font,{...big,tiles:font.tiles.map(tile=>lookup.get(tile.char))});
      }
      return fonts.get(font);
    };
    this.draw(0,{ctx,buffer,pixels:new Uint32Array(buffer.data.buffer),enlarge});
    const png=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
    canvas.width=canvas.height=1;
    return png;
  }

  draw(dt,output=this) {
    const {time:t,pointer:p,running}=this;
    const {buffer,pixels,ctx}=output;
    let change=this.change;
    if (change && change.size!==this.buffer.width) this.prepareTravel(change);
    if (change && output===this) change.progress=(performance.now()-change.start)/980;
    const progress=change ? change.progress || 0 : 1;
    if (change && progress>=1) this.change=change=null;
    const size=buffer.width,scale=size/1.2;
    pixels.fill(0xff000000);
    const lettering=this.id==='intro';
    const relax=1-Math.exp(-dt*(lettering?6:9)),push=1-Math.exp(-dt*24);
    const breath=Math.sin(t*1.12);
    const pulse=this.energy*Math.sin(t*2.4);
    const count=change ? Math.max(change.cells.length,this.cells.length) : this.cells.length;
    for (let i=0;i<count;i++) {
      const target=this.cells[i];
      const source=change && change.cells[i];
      const cell=target || source;
      if (cell.empty && !change && !p && !cell.touch) continue;
      let font=cell.font;
      const {tiles}=font;
      let {x,y,glyph}=cell;
      let light=1;
      // The travel arc drives the entire field during a cover change.
      // Only layer the idle waves over it when the visitor is interacting.
      if (running && (!change || p)) {
        const wave=Math.sin(t*1.55-y*8+x*4);
        const glint=Math.sin(t*cell.speed*2+cell.phase);
        let dx=0,dy=0,power=0;
        if (p) {
          const a=x-p.x,b=y-p.y;
          const d2=a*a+b*b;
          if (d2<.023) {
            const d=Math.sqrt(d2)+.0001;
            power=(1-d/.152)**2;
            const force=power*(.006+cell.speed*.032)*(lettering?2.5:1);
            dx=force*(a/d+glint*.32);
            dy=force*(b/d+wave*.32);
          }
        }
        cell.dx+=(dx-cell.dx)*(power?push:relax);
        cell.dy+=(dy-cell.dy)*(power?push:relax);
        if (cell.empty) {
          cell.touch=cell.touch*(1-relax)+power*relax;
          if (cell.touch<.005) { cell.touch=0; continue; }
        }
        x+=cell.dx+.0016*wave;
        y+=cell.dy+.0023*breath*(y-.5)+.00042*glint;
        light+=.048*wave+.065*glint+.026*breath+.65*power;
        // The signature occupies a narrow strip around y=.5, where the
        // cover's vertical breathing is nearly zero. Lift each glyph along
        // a travelling wave and let the entire line expand with the breath.
        if (lettering) {
          const ripple=Math.sin(t*1.9-x*11);
          x+=(x-.5)*.017*breath+.0011*glint;
          y+=.0037*ripple+.0014*glint+(y-.5)*.037*breath;
          light+=.16*glint+.12*ripple+.056*breath;
        }
        if (this.energy>.001) {
          x+=(x-.5)*pulse*.024+wave*this.energy*.002;
          y+=(y-.5)*pulse*.024+glint*this.energy*.001;
          light+=.095*pulse+.05*wave*this.energy;
        }
        glyph=Math.min(tiles.length-1,Math.max(0,glyph+Math.round(1.6*glint+wave+glint*power*20)));
      } else if (!running) cell.dx=cell.dy=0;
      if (this.spread) {
        const f=clamp(this.spread*(.78+.44*cell.speed));
        const distance=f*f;
        x+=distance*((x-.5)*.7+Math.cos(cell.phase)*.46);
        y+=distance*((y-.5)*.7+Math.sin(cell.phase)*.46);
        light*=1-f*f*f;
      }
      let color=cell,fade=1;
      if (change) {
        // One continuous arc through the scattered state, staggered by
        // character. Extra cells emerge or fade if the grid count changes.
        const q=clamp(progress*1.14-(cell.speed-.6)*.126);
        const mix=q*q*(3-2*q);
        const arc=4*mix*(1-mix);
        if (source && target) {
          x+=(source.x-target.x)*(1-mix);
          y+=(source.y-target.y)*(1-mix);
        } else fade=source ? 1-mix : mix;
        x+=arc*cell.travelX;
        y+=arc*cell.travelY;
        if (source && (!target || q<.5)) {
          font=change.fonts.get(source.font);
          glyph=source.glyph;
          color=source;
        }
        fade*=1-.56*arc;
      }
      if (color.empty) {
        if (!running || change || !cell.touch) continue;
        light*=Math.min(1,cell.touch*2);
      }
      const tile=color.highlight ? font.star : font.tiles[glyph];
      if (output!==this) font=output.enlarge(font);
      const {w,h}=font;
      const left=Math.round((x+.1)*scale-w/2);
      const top=Math.round((y+.1)*scale-h/2);
      if (left<0 || left+w>size || top<0 || top+h>size) continue;
      const {mask}=output===this ? tile : color.highlight ? font.star : font.tiles[glyph];
      light=fade*(color.highlight ? Math.min(1,.86+.1*light)*color.maxLight : Math.min(light/tile.coverage,color.maxLight));
      // Multiply red and blue together, leaving a byte between them for
      // the opacity product. Uint32Array writes little-endian RGBA.
      const rb=(color.b*light<<16) | (color.r*light);
      const green=color.g*light|0;
      const dst=top*size+left;
      for (let i=0;i<mask.length;i++) {
        const stamp=mask[i], a=stamp&255;
        pixels[dst+(stamp>>>8)]=0xff000000 | ((rb*a>>>8)&0xff00ff) | ((green*a)&0xff00);
      }
    }
    ctx.putImageData(buffer,0,0);
  }
}

// Use the same type masks, movement, and interaction as the sleeves. The
// large lettering is only sampled here, never drawn on the visible canvas.
class IntroArt extends AlbumArt {
  async start() {
    await Promise.allSettled([document.fonts.load('700 100px Space'),document.fonts.load('500 30px Plex')]);
    if (!this.canvas.isConnected) return;
    this.build();
    this.observer=new ResizeObserver(()=>this.build());
    this.observer.observe(this.canvas);
  }

  build() {
    const width=this.canvas.offsetWidth;
    const cols=Math.max(106,Math.min(186,Math.round(width/7)));
    if (this.columns===cols) return;
    this.columns=cols;
    const rows=Math.round(cols*.76);
    const w=width<600?8:7;
    const size=Math.round(cols*w*1.2);
    this.canvas.width=this.canvas.height=size;
    this.buffer=this.ctx.createImageData(size,size);
    this.pixels=new Uint32Array(this.buffer.data.buffer);
    const font=glyphs(w,Math.round(w*cols/rows),size);
    const stencil=document.createElement('canvas');
    stencil.width=cols*4;
    stencil.height=rows*4;
    const c=stencil.getContext('2d');
    c.scale(cols,rows);
    c.font='700 1px Space,sans-serif';
    c.textAlign='center';
    c.fillStyle='white';
    const text='by tempura';
    const scale=3.96/c.measureText(text).width;
    c.translate(2,2+.23*scale);
    c.scale(scale,scale);
    c.fillText(text,0,0);
    const data=c.getImageData(0,0,cols*4,rows*4).data;
    const cells=[];
    for (let j=0;j<rows;j++) {
      for (let i=0;i<cols;i++) {
        let ink=0;
        for (let v=0;v<4;v++) for (let u=0;u<4;u++) {
          ink+=data[((4*j+v)*cols*4+4*i+u)*4+3];
        }
        if (ink<120) continue;
        const x=(i+.5)/cols, y=(j+.5)/rows;
        const phase=Math.random()*Math.PI*2;
        const depth=clamp((y-.425)*7+.14*Math.sin(phase));
        const level=.48*Math.sqrt(ink/4080);
        const glyph=Math.floor((.42+.55*Math.random())*font.tiles.length);
        cells.push({x,y,font,glyph,phase,dx:0,dy:0,speed:.6+1.1*Math.random(),
          r:255*level,g:(239-depth*110)*level,b:(229-depth*78)*level,maxLight:1/level});
      }
    }
    this.cells=cells;
    this.draw(0);
  }

  dispose() {
    this.running=false;
    cancelAnimationFrame(this.raf);
    document.removeEventListener('visibilitychange',this.onVisibility);
    this.observer?.disconnect();
    this.canvas.width=this.canvas.height=1;
    this.cells=this.buffer=this.pixels=null;
  }
}

