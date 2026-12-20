/* The same projected coordinates drive the scene, hit targets and camera focus. */
function createOrbit(){
  const {geometry,camera,gpu,software,plus,diff,mix,times}=YggVolume;
  const root=$("sky"),targets=$("targets"),tools=$("cameraTools");
  const mini=$("orientation").querySelector("canvas").getContext("2d");
  const reduced=matchMedia("(prefers-reduced-motion: reduce)");
  const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
  let canvas=$("orbitCanvas"),renderer=null,model,active=false,shape,items,level=-1,mode;
  let view,cam,raf=0,lastFrame=0,hovered=-1,spin=false,follow=false,centering=null;
  let travel=null,phase=0,marks=[],gesture,dragged=false,paused=false,time=0;
  const fingers=new Map();
  function fallback(){
    const replacement=canvas.cloneNode(false);
    canvas.replaceWith(replacement);canvas=replacement;
    renderer=software(canvas);canvas.dataset.backend=renderer.name;request();
  }
  function init(){
    try{renderer=gpu(canvas);}catch(err){console.warn("WebGL no disponible",err.message);}
    if(!renderer){fallback();return;}
    canvas.dataset.backend=renderer.name;
    canvas.addEventListener("webglcontextlost",event=>{event.preventDefault();fallback();},{once:true});
  }
  function fitCamera(){
    return {yaw:tree?-.21:-.28,pitch:tree?.172:.28,zoom:1,center:[0,tree?-.095:0,0]};
  }
  function request(){
    if(active&&!raf&&!paused&&!document.hidden)raf=requestAnimationFrame(paintScene);
  }
  function suspend(){
    active=false;
    if(raf)cancelAnimationFrame(raf);
    raf=0;lastFrame=0;spin=false;hovered=-1;
    pressed($("spin"),false);fingers.clear();gesture=null;
    root.classList.remove("is-dragging");
  }
  function aim(goal){
    if(reduced.matches){view=goal;centering=null;}
    else centering={from:view,to:goal,start:performance.now()};
    request();
  }
  function pivot(){
    const p=model.markers.find(m=>m.i===at&&!m.alt).p;
    aim({...view,center:[...p],zoom:Math.max(view.zoom,2.55)});
  }
  function setFollow(value){
    follow=value;pressed($("follow"),follow);
    if(follow)pivot();
  }
  function toggleSpin(rotate){
    spin=rotate;pressed($("spin"),spin);request();
  }
  function reset(){
    setFollow(false);toggleSpin(false);aim(fitCamera());
  }
  function moveAnchor(v,dx,dy,scale){
    return plus(v,plus(times(cam.right,-dx*scale),times(cam.up,dy*scale))).map(x=>clamp(x,-5,5));
  }
  function zoomBy(factor,x=cam.width/2,y=cam.height/2){
    centering=null;
    const zoom=clamp(view.zoom*factor,.52,10);
    const change=cam.distance*(1-view.zoom/zoom)/cam.focal;
    const center=follow?view.center:moveAnchor(view.center,cam.width/2-x,cam.height/2-y,change);
    view={...view,center,zoom};request();
  }
  function gestureStart(){
    const pair=[...fingers.values()],a=pair[0],b=pair[1];
    if(!a){gesture=null;return;}
    gesture={...a,from:view};
    if(b){
      gesture.x=(a.x+b.x)/2;gesture.y=(a.y+b.y)/2;
      gesture.dist=Math.max(2,Math.hypot(a.x-b.x,a.y-b.y));
      dragged=true;
    }
  }
  root.addEventListener("pointerdown",e=>{
    if(!active||!cam||tools.contains(e.target)||e.button>2)return;
    if(fingers.size===0)dragged=false;
    const target=e.target.closest(".target");
    fingers.set(e.pointerId,{x:e.clientX,y:e.clientY,pan:e.shiftKey||e.button!==0,marker:target?.mark});
    root.setPointerCapture(e.pointerId);
    toggleSpin(false);centering=null;tipOff();hovered=-1;
    gestureStart();
  });
  root.addEventListener("pointermove",e=>{
    if(!active||!gesture||!fingers.has(e.pointerId))return;
    const p=fingers.get(e.pointerId);p.x=e.clientX;p.y=e.clientY;
    const [a,b]=fingers.values(),base=gesture.from;
    const dx=(b?(a.x+b.x)/2:a.x)-gesture.x,dy=(b?(a.y+b.y)/2:a.y)-gesture.y;
    if(!dragged&&Math.hypot(dx,dy)<4)return;
    dragged=true;root.classList.add("is-dragging");
    if(b||gesture.pan){
      setFollow(false);
      const zoom=b?clamp(base.zoom*Math.hypot(a.x-b.x,a.y-b.y)/gesture.dist,.52,10):base.zoom;
      view={...base,zoom,center:moveAnchor(base.center,dx,dy,cam.distance/cam.focal)};
    }else{
      view={...base,yaw:base.yaw-dx*.008,pitch:clamp(base.pitch+dy*.008,-1.48,1.48)};
    }
    request();
  });
  function choose(m){
    if(!m)return;
    hovered=-1;tipOff();go(m.i);
    if(m.alt)compare();
    else if($("map").classList.contains("enlarged"))inspect(m.i);
  }
  function endGesture(e){
    if(!fingers.has(e.pointerId))return;
    const p=fingers.get(e.pointerId);
    fingers.delete(e.pointerId);
    if(!dragged&&e.type==="pointerup"&&e.button===0&&Math.hypot(e.clientX-p.x,e.clientY-p.y)<5)choose(p.marker);
    if(!fingers.size)root.classList.remove("is-dragging");
    gestureStart();
  }
  for(const name of ["pointerup","pointercancel","lostpointercapture"])root.addEventListener(name,endGesture);
  root.addEventListener("contextmenu",e=>{if(active)e.preventDefault();});
  root.addEventListener("dblclick",e=>{
    if(active&&!tools.contains(e.target)&&!e.target.closest(".target"))setFollow(true);
  });
  root.addEventListener("wheel",e=>{
    if(!active||!cam||e.ctrlKey||e.metaKey||tools.contains(e.target))return;
    e.preventDefault();
    const b=root.getBoundingClientRect();
    zoomBy(Math.exp(-clamp(e.deltaY*(e.deltaMode===1?16:1),-200,200)*.0015),e.clientX-b.left,e.clientY-b.top);
  },{passive:false});
  $("magnify").onclick=()=>zoomBy(1.28);
  $("shrink").onclick=()=>zoomBy(1/1.28);
  $("fit").onclick=reset;
  $("spin").onclick=()=>toggleSpin(!spin);
  $("follow").onclick=()=>{if(follow)reset();else setFollow(true);};
  $("replayStart").onclick=()=>go(0);
  document.addEventListener("keydown",e=>{
    if(!active||$("modal").open||e.ctrlKey||e.altKey||e.metaKey||/INPUT|TEXTAREA|SELECT/.test(e.target.tagName))return;
    if(!root.matches(":hover")&&!$("map").contains(document.activeElement)&&!$("map").classList.contains("enlarged"))return;
    const k=e.key.toLowerCase();
    if(k==="r")reset();
    else if(k==="g")toggleSpin(!spin);
    else if(k==="f")follow?reset():setFollow(true);
    else if(k==="+"||k==="="||k==="-")zoomBy(k==="-"?.82:1.22);
    else if(["w","a","s","d"].includes(k)){
      toggleSpin(false);centering=null;
      view={...view,yaw:view.yaw+(k==="a"?-.13:k==="d"?.13:0),pitch:clamp(view.pitch+(k==="w"?.1:k==="s"?-.1:0),-1.48,1.48)};
      request();
    }else return;
    e.preventDefault();
  });
  document.addEventListener("visibilitychange",()=>{if(!document.hidden)request();});
  new IntersectionObserver(entries=>{paused=!entries[0].isIntersecting;if(!paused)request();}).observe(root);
  $("modal").addEventListener("close",request);
  function compass(){
    mini.clearRect(0,0,120,120);
    const axes=["X","Y","Z"],colors=["#f0c18b","#a0ead4","#85bffb"];
    mini.textAlign="center";mini.textBaseline="middle";mini.lineWidth=2.1;mini.font="bold 17px Consolas,monospace";
    [0,1,2].sort((a,b)=>cam.front[a]-cam.front[b]).forEach(i=>{
      const dx=cam.right[i],dy=-cam.up[i];
      mini.strokeStyle=colors[i];mini.fillStyle=colors[i];mini.globalAlpha=.77+.22*cam.front[i];
      mini.beginPath();mini.moveTo(60,60);mini.lineTo(60+dx*33,60+dy*33);mini.stroke();
      if(Math.hypot(dx,dy)>.37)mini.fillText(axes[i],60+dx*47,60+dy*47);
    });
    $("zoomReadout").textContent=view.zoom.toFixed(2).replace(".",",")+"×";
  }
  function inspect(i){
    const item=route[i],body=dialog(item.e.periodo+" · "+item.e.titulo);
    add(body,"div",fullDate(item.e),"eyebrow");
    add(body,"h3",item.e.pregunta);
    add(body,"p",item.e.reaccion);
    if(item.alt)add(body,"p","Restricción — "+item.e.restriccion,"error");
    add(body,"div",item.o.accion,"eyebrow");
    add(body,"p",item.o.decision);add(body,"p",item.o.efecto);
    add(body,"div","Aprendizaje","eyebrow");add(body,"p",item.o.aprendizaje);
    const line=add(body,"div",undefined,"menuline");
    if(item.alt)btn(line,"Comparar caminos",compare,"primary");
    btn(line,"Dar feedback",feedback,"outlined");
  }
  function currentCount(i){
    const alt=route[i].alt;
    if(mode!==4)return alt.count;
    if(i>at)return 0;
    if(bulk)return populationByPeriod[at].population/populationByPeriod[i].population;
    return events.filter(e=>e.nivel===at).reduce((sum,e)=>sum+
      e.opciones.filter(o=>o.primero>=alt.first&&o.ultimo<=alt.last).length,0);
  }
  function makeMarks(){
    targets.replaceChildren();
    marks=model.markers.map(m=>{
      const target=btn(targets,"",e=>{if(!e.detail)choose(m);},"target spatial-dot");
      target.mark=m;target.dataset.index=m.i;
      const core=add(target,"span",undefined,"orb-core");
      const badge=add(target,"span",undefined,"count");
      if(m.alt)core.style.setProperty("--tint","rgb("+m.col.map(c=>Math.round(c*255)).join(",")+")");
      const marker={...m,target,badge};
      target.onmouseenter=target.onfocus=()=>{
        if(!active||gesture||spin||timer)return;
        hovered=m.i;tipOn(marker,marker.text);request();
      };
      target.onmouseleave=target.onblur=()=>{hovered=-1;tipOff();request();};
      return marker;
    });
  }
  function refreshMarks(){
    for(const m of marks){
      const item=route[m.i],{target}=m;
      m.count=m.alt?currentCount(m.i):0;
      m.text=m.alt?item.e.periodo+" · "+item.alt.opt.accion+" · "+plural(m.count,"universo","universos")+" · Comparar":
        item.e.periodo+" · "+item.e.titulo+(item.alt?" · "+item.e.tipo:"");
      target.setAttribute("aria-label",m.text);
      target.classList.toggle("fork",!!item.alt&&!m.alt);
      if(m.i===at&&!m.alt)target.setAttribute("aria-current","step");else target.removeAttribute("aria-current");
      m.badge.textContent=m.alt?num(m.count):item.e.periodo;
    }
  }
  function layout(){
    const {width:w,height:h}=cam;
    const blocked=[],accepted=[],labels=[];
    const compact=w<560;
    blocked.push([0,0,compact?142:193,95],[w-(compact?104:145),0,w,76],[0,h-80,75,h]);
    if(w>600)blocked.push([w-57,h*.5-95,w,h*.5+95]);
    for(const m of marks){
      const v=cam.project(m.p);
      Object.assign(m,v);
      m.isCurrent=!m.alt&&m.i===at;
      m.hide=v.d<=.18||v.x<10||v.x>w-10||v.y<10||v.y>h-10||
        (mode===4&&(m.i>at||phase<m.i+(m.alt?.34:0)));
      m.priority=(m.isCurrent?1000:m.i===at?500:m.alt?10:0)-v.d;
    }
    const sorted=[...marks].sort((a,b)=>b.priority-a.priority);
    for(const m of sorted){
      const {target,x,y,alt,badge,isCurrent}=m;
      const collision=accepted.some(a=>Math.hypot(x-a.x,y-a.y)<(a.isCurrent?16:compact?14:11));
      const underTools=w>600 && x>w-59 && Math.abs(y-h/2)<100;
      const hidden=m.hide||collision||underTools;
      target.hidden=hidden;
      target.classList.toggle("active",isCurrent&&!hidden);
      target.classList.toggle("alt",alt&&!hidden);
      if(hidden)continue;
      accepted.push(m);
      const size=clamp((alt?10:8)*Math.sqrt(m.size/110),5,19);
      target.style.transform="translate3d("+x.toFixed(2)+"px,"+y.toFixed(2)+"px,0) translate(-50%,-50%)";
      target.style.setProperty("--size",size.toFixed(1)+"px");
      target.style.zIndex=String(140-accepted.length);
      target.style.opacity=isCurrent?1:clamp(cam.distance/m.d,.51,1);
      badge.hidden=true;
    }
    for(const m of accepted){
      if(!m.alt&&!m.isCurrent)continue;
      if(labels.length>=(compact?3:7))break;
      const {x,y,badge}=m;
      const width=badge.textContent.length*7.2+17;
      const d=x>w*.5?-1:1;
      const a=y>h*.5?1:-1;
      const sides=[[d*(width/2+17),0],[0,a*23],[0,-a*23],[-d*(width/2+17),0]];
      for(const [dx,dy] of sides){
        const cx=x+dx,cy=y+dy,x0=cx-width/2,y0=cy-11,x1=cx+width/2,y1=cy+11;
        if(x0<6||x1>w-6||y0<5||y1>h-5)continue;
        if(blocked.concat(labels).some(([l,t,r,b])=>x1+5>l&&x0-5<r&&y0-5<b&&y1+5>t))continue;
        if(accepted.some(k=>k!==m&&Math.abs(k.x-cx)<width/2+10&&Math.abs(k.y-cy)<19))continue;
        badge.style.transform="translate("+dx+"px,"+dy+"px)";
        badge.hidden=false;
        labels.push([x0,y0,x1,y1]);break;
      }
    }
  }
  function paintScene(now){
    raf=0;
    if(!active||paused||document.hidden||!model)return;
    const width=canvas.clientWidth,height=canvas.clientHeight;
    if(!width||!height)return;
    const dt=Math.min(.078,(now-lastFrame)/1000);
    lastFrame=now;time+=dt;
    const dpr=Math.min(renderer.slow?1:1.75,window.devicePixelRatio||1,Math.sqrt(3600000/(width*height)));
    const w=Math.round(width*dpr),h=Math.round(height*dpr);
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
    if(centering){
      const {from,to,start}=centering;
      const u=clamp((now-start)/600,0,1),v=u*u*(3-2*u);
      const dy=to.yaw-from.yaw;
      view={center:mix(from.center,to.center,v),pitch:from.pitch+(to.pitch-from.pitch)*v,
            yaw:from.yaw+Math.atan2(Math.sin(dy),Math.cos(dy))*v,zoom:from.zoom*(to.zoom/from.zoom)**v};
      if(u>=1)centering=null;
    }else if(spin&&!$("modal").open)view={...view,yaw:view.yaw+dt*.22};
    if(travel){
      const u=clamp((now-travel.start)/travel.duration,0,1);
      phase=travel.from+(travel.end-travel.from)*u;
      if(u>=1)travel=null;
    }
    cam=camera(view,width,height,shape);
    renderer.draw(model,cam,phase,hovered<0?at:hovered,time,dpr);
    layout();compass();
    if(centering||travel||spin&&!$("modal").open)request();
  }
  function update(dimension){
    if(!renderer)init();
    const change=shape!==tree||!model;
    const rebuild=change||items!==route;
    const was=active;
    active=true;shape=tree;items=route;
    if(change){
      view=fitCamera();centering=null;setFollow(false);
    }
    if(rebuild)model=geometry(route,tree);
    if(rebuild||!was){hovered=-1;makeMarks();}
    if(level!==at||mode!==dimension||!was||rebuild){
      const end=dimension===4?at+.65:route.length+1;
      if(was&&!rebuild&&dimension===4&&mode===4&&at===level+1&&!reduced.matches){
        travel={from:phase,end,start:performance.now(),duration:timer?Math.min(1150,2500/speed):575};
      }else{travel=null;phase=end;}
      mode=dimension;level=at;
      refreshMarks();if(follow)pivot();
    }
    $("navHint").textContent=(dimension===4?"4D · El tiempo revela las ramas":"3D · Arrastra para girar")+
      (root.clientWidth>550?"  ·  Rueda para acercar  ·  Mayús + arrastre para mover":"  ·  Pellizca para acercar");
    $("navHint").title=renderer.name;
    request();
  }
  return {update,suspend,reset,inspect,currentCount};
}
