// ====================================================================
// BARRIER-FILM.JS — animated cross-section on the home page
// Water molecules (H–O–H) travel towards a bonded three-layer film; with
// the barrier on, most stop at it and a few pass; with it off, all pass.
// BarrierFilm.mount(section) starts it; it stops when off-screen, when the
// tab is hidden, with prefers-reduced-motion, and when the home is left.
// ====================================================================
var BarrierFilm = (function () {
 'use strict';
 const mix=(a,b,t)=>a+(b-a)*t;
 function makeFilmRenderer(canvas,variant){
  const ctx=canvas.getContext('2d');let w=0,h=0,barrierTarget=1,bv=1;
  function setBarrier(on,now){barrierTarget=on?1:0;if(now)bv=barrierTarget;}
  function resize(width,height,dpr=1){w=width;h=height;const d=Math.min(dpr,1.5);canvas.width=Math.round(w*d);canvas.height=Math.round(h*d);ctx.setTransform(d,0,0,d,0,0);}
  function draw(t){
   if(!w||!h)return;
   bv+=(barrierTarget-bv)*.06;if(Math.abs(barrierTarget-bv)<.002)bv=barrierTarget;
   ctx.clearRect(0,0,w,h);ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);
   const mobile=w<500,unit=Math.min(w/560,h/300),cx=w*.50,cy=h*.50;
   // One calm continuous camera movement, keeping the cross-section legible.
   const breath=1+Math.sin(t*.17)*.012;
   const scale=unit*breath;
   const vertical=Math.min(h/300,1.15)*breath;
   const p=(x,y)=>[cx+x*scale,cy+y*vertical];
   function polygon(vertices,fill,stroke){ctx.beginPath();vertices.forEach((v,i)=>{const a=p(...v);i?ctx.lineTo(...a):ctx.moveTo(...a);});ctx.closePath();ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=.65;ctx.stroke();}}
   const lengths=[[-80,-14],[-14,18],[18,82]],base=['#d9e8f3','#82aacb','#d3e6e7'];
   const depth=variant===2?24:variant===3?40:32,dy=-23;
   // The three layers are bonded, not floating apart.
   const shadow=ctx.createRadialGradient(cx+15*scale,cy+112*scale,1,cx+15*scale,cy+112*scale,130*scale);shadow.addColorStop(0,'rgba(39,70,100,.07)');shadow.addColorStop(1,'rgba(39,70,100,0)');ctx.fillStyle=shadow;ctx.fillRect(cx-160*scale,cy+70*scale,340*scale,70*scale);
   // Layer k drawn with the look of layer `look` (the middle one fades to the
   // outer layer's look when the barrier is switched off).
   function layer(k,look){
    const [left,right]=lengths[k];const a=p(left,-95),b=p(right,95);const fill=ctx.createLinearGradient(a[0],a[1],b[0]+25*scale,b[1]);
    fill.addColorStop(0,look===1?'#739ec0':'#eaf3f8');fill.addColorStop(.47,base[look]);fill.addColorStop(1,look===1?'#4d83ae':look===2?'#b3cfd1':'#bdd4e5');
    polygon([[left,-95],[right,-95],[right,95],[left,95]],fill,'rgba(106,144,177,.30)');
    polygon([[left,-95],[left+depth,-95+dy],[right+depth,-95+dy],[right,-95]],look===1?'#a2c2da':look===2?'#e1eef0':'#f1f7fb','rgba(114,151,180,.28)');
   }
   for(let k=0;k<3;k++){
    if(k!==1){layer(k,k);continue;}
    if(bv<1)layer(1,0);
    if(bv>0){ctx.save();ctx.globalAlpha=bv;layer(1,1);ctx.restore();}
   }
   polygon([[82,-95],[82+depth,-95+dy],[82+depth,95+dy],[82,95]],'#afcccf','rgba(106,144,177,.30)');
   // A narrow light reflection drifts softly across the barrier face.
   const sheenX=-70+(Math.sin(t*.13)*.5+.5)*140;
   ctx.save();const r=p(-80,-95);ctx.beginPath();ctx.rect(r[0],r[1],162*scale,190*vertical);ctx.clip();const grad=ctx.createLinearGradient(...p(sheenX-30,-95),...p(sheenX+30,95));grad.addColorStop(0,'rgba(255,255,255,0)');grad.addColorStop(.5,'rgba(255,255,255,.16)');grad.addColorStop(1,'rgba(255,255,255,0)');ctx.fillStyle=grad;ctx.fillRect(r[0],r[1],162*scale,190*vertical);ctx.restore();
   const fract=n=>n-Math.floor(n);
   const hash=n=>fract(Math.sin(n*127.1+311.7)*43758.5453);
   function noise(time,seed){const i=Math.floor(time),q=time-i,u=q*q*(3-2*q);return mix(hash(i+seed),hash(i+1+seed),u)*2-1;}
   function molecule(x,y,z,alpha,seed){
    const center=p(x,y),perspective=1+z*.13;
    const radius=Math.max(mobile?3.6:5,6*scale)*perspective;
    const rx=t*(.31+hash(seed)*.35)+seed,ry=t*(.24+hash(seed+4)*.26)+seed*.71,rz=t*.22+noise(t*.31,seed)*.40;
    const sx=Math.sin(rx),cx=Math.cos(rx),sy=Math.sin(ry),cy=Math.cos(ry),sz=Math.sin(rz),cz=Math.cos(rz);
    function rotate(v){let yy=v[1]*cx-v[2]*sx,zz=v[1]*sx+v[2]*cx;let xx=v[0]*cy+zz*sy;zz=-v[0]*sy+zz*cy;return [xx*cz-yy*sz,xx*sz+yy*cz,zz];}
    // A rigid bent H–O–H model, rather than a flat sprite. 104.5 degree bond angle.
    const angle=52.25*Math.PI/180,bond=1.68;
    const atoms=[{v:[0,0,0],r:1,type:'O'},{v:rotate([-Math.sin(angle)*bond,Math.cos(angle)*bond,0]),r:.57,type:'H'},{v:rotate([Math.sin(angle)*bond,Math.cos(angle)*bond,0]),r:.57,type:'H'}];
    ctx.save();ctx.globalAlpha=alpha;
    function atom(a){
     const x=center[0]+a.v[0]*radius,y=center[1]+a.v[1]*radius,r=a.r*radius*(1+a.v[2]*.045);
     const g=ctx.createRadialGradient(x-r*.36,y-r*.42,r*.04,x,y,r);
     if(a.type==='O'){g.addColorStop(0,'#f8d3cd');g.addColorStop(.24,'#d9877c');g.addColorStop(.65,'#ac514c');g.addColorStop(1,'#76383c');}
     else{g.addColorStop(0,'#ffffff');g.addColorStop(.35,'#f3f6fa');g.addColorStop(.76,'#c7d3de');g.addColorStop(1,'#8297aa');}
     ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=g;ctx.fill();
     ctx.beginPath();ctx.ellipse(x-r*.27,y-r*.34,r*.19,r*.12,-.4,0,Math.PI*2);ctx.fillStyle=a.type==='O'?'rgba(255,255,255,.48)':'rgba(255,255,255,.75)';ctx.fill();
    }
    function connector(a){const end=[center[0]+a.v[0]*radius,center[1]+a.v[1]*radius];const g=ctx.createLinearGradient(center[0]-radius*.15,center[1]-radius*.15,center[0]+radius*.2,center[1]+radius*.2);g.addColorStop(0,'#a0afbd');g.addColorStop(.45,'#f0f3f7');g.addColorStop(1,'#98a9b9');ctx.beginPath();ctx.moveTo(...center);ctx.lineTo(...end);ctx.strokeStyle=g;ctx.lineWidth=radius*.48;ctx.lineCap='round';ctx.stroke();}
    const hydrogens=atoms.slice(1).sort((a,b)=>a.v[2]-b.v[2]);
    hydrogens.filter(a=>a.v[2]<0).forEach(a=>{connector(a);atom(a);});atom(atoms[0]);hydrogens.filter(a=>a.v[2]>=0).forEach(a=>{connector(a);atom(a);});
    ctx.restore();
   }
   const molecules=[];
   for(let i=0;i<29;i++){
    const duration=14+hash(i+55)*5,q=(t/duration+hash(i*1.937+1))%1,always=i%7===0;
    const baseY=-65+hash(i*3.721+9)*130;
    const y=baseY+noise(t*.55,i*17+2)*16+noise(t*1.17,i*23+4)*3.2;
    const z=noise(t*.27,i*29+6);
    // Path through the film, and path of a molecule stopped by the barrier;
    // the toggle blends between them so nothing jumps.
    let xp,ap,xs,as=1;
    if(q<.38)xp=mix(-305,-29,q/.38)+noise(t*.77,i+80)*9;
    else if(q<.76)xp=mix(-29,91,(q-.38)/.38)+noise(t*.83,i+80)*3.8;
    else xp=mix(91,305,(q-.76)/.24)+noise(t*.68,i+80)*10;
    ap=Math.min(1,q*14,(1-q)*12);
    if(q<.54)xs=mix(-305,-28,1-Math.pow(1-q/.54,1.3))+noise(t*.68,i+80)*9;
    else if(q<.78)xs=-28-Math.abs(noise(t*.9,i+80))*7;
    else{xs=-28-((q-.78)/.22)*24+noise(t*.9,i+80)*4;as=1-(q-.78)/.22;}
    xs=Math.min(-23,xs);as*=Math.min(1,q*14);
    const s=always?0:bv;
    const x=mix(xp,xs,s),alpha=mix(ap,as,s);
    molecules.push({x,y,z,alpha:Math.max(0,alpha)*(.86+z*.08),seed:i+1});
   }
   molecules.sort((a,b)=>a.z-b.z).forEach(m=>molecule(m.x,m.y,m.z,m.alpha,m.seed));
   ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#526c82';ctx.font=`500 ${mobile?11:12}px -apple-system,BlinkMacSystemFont,Arial,sans-serif`;
   const lw=ctx.measureText('Protected side').width/2+8;ctx.fillText('Moisture side',Math.max(lw,cx-220*scale),cy-117*vertical);ctx.fillText('Protected side',Math.min(w-lw,cx+225*scale),cy-117*vertical);
   // Delicate leaders align labels to the actual section, independent of molecule motion.
   for(let k=0;k<3;k++){const x=(lengths[k][0]+lengths[k][1])/2;ctx.beginPath();ctx.moveTo(...p(x,99));ctx.lineTo(...p(x,113));ctx.strokeStyle='#afc4d5';ctx.lineWidth=.7;ctx.stroke();}
  }
  return {resize,draw,setBarrier};
 }


 var current = null, barrierOn = true;   // kept across re-renders of the home

 function mount(section) {
  if (current) current.destroy();
  if (!section) return null;
  var canvas = section.querySelector('canvas');
  if (!canvas || !canvas.getContext) return null;
  var renderer = makeFilmRenderer(canvas, 1);
  var reduced = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false, addEventListener: function () {} };
  var visible = true, raf = 0, last = 0, time = 3, dead = false;

  function frame(now) {
   raf = 0;
   if (dead) return;
   if (!canvas.isConnected) { destroy(); return; }
   if (reduced.matches || !visible || document.hidden) return;
   if (now - last >= 33) { time += Math.min((now - last) / 1000, .06); last = now; renderer.draw(time); }
   raf = requestAnimationFrame(frame);
  }
  function start() { if (!raf && !dead && !reduced.matches && visible && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(frame); } }
  function stop() { cancelAnimationFrame(raf); raf = 0; }
  function redraw() { var r = canvas.getBoundingClientRect(); if (r.width && r.height) { renderer.resize(r.width, r.height, window.devicePixelRatio || 1); renderer.draw(time); } }
  function onVis() { document.hidden ? stop() : start(); }
  function onMotion() { reduced.matches ? (stop(), redraw()) : start(); }

  var ro = window.ResizeObserver ? new ResizeObserver(redraw) : null;
  if (ro) ro.observe(canvas); else redraw();
  var io = window.IntersectionObserver ? new IntersectionObserver(function (e) { visible = e[0].isIntersecting; visible ? start() : stop(); }) : null;
  if (io) io.observe(section);
  document.addEventListener('visibilitychange', onVis);
  if (reduced.addEventListener) reduced.addEventListener('change', onMotion);

  // Without / with barrier toggle
  var btns = section.querySelectorAll('[data-barrier]');
  function setBarrier(on, instant) {
   barrierOn = on;
   renderer.setBarrier(on, instant);
   for (var i = 0; i < btns.length; i++) btns[i].setAttribute('aria-pressed', String((btns[i].getAttribute('data-barrier') === '1') === on));
   if (reduced.matches) { for (var k = 0; k < 60; k++) renderer.draw(time); }
  }
  for (var i = 0; i < btns.length; i++) btns[i].addEventListener('click', function () { setBarrier(this.getAttribute('data-barrier') === '1'); });

  function destroy() {
   dead = true; stop();
   if (ro) ro.disconnect(); if (io) io.disconnect();
   document.removeEventListener('visibilitychange', onVis);
   if (reduced.removeEventListener) reduced.removeEventListener('change', onMotion);
   if (current && current.destroy === destroy) current = null;
  }
  setBarrier(barrierOn, true);
  redraw(); start();
  current = { destroy: destroy, setBarrier: setBarrier };
  return current;
 }

 return { mount: mount, makeFilmRenderer: makeFilmRenderer };
})();
