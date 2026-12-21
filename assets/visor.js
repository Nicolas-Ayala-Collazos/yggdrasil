"use strict";
const $ = id=>document.getElementById(id);
const [state, events, session, reportData] = JSON.parse($("dataset").textContent);
const inquiry=!!state.consultas;
function bookLink(u=uid,step=at){
  return (session?"/"+state.corrida+"/":"")+"consultas.html#u="+u+"&h="+(step+1);
}
const bulk=state.modo==="lote", n=state.universos;
const format=new Intl.NumberFormat("es-CO",{useGrouping:"always",maximumFractionDigits:1});
const num=x=>format.format(x);
const day=x=>num(x)+(x===1?" día":" días");
const when=d=>inquiry?"Reloj virtual":new Intl.DateTimeFormat("es-CO",{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"}).format(new Date(d+"T00:00:00Z"));
const plural=(x,a,b)=>num(x)+" "+(x===1?a:b);
const uName=x=>"U"+num(x);
const weights=[[35,30,25,10],[20,55,15,10],[20,15,55,10]];
const ranks=["Equilibrio","Afinidad","Viabilidad"];
const tabs=["Cronología","Preguntas","Decisiones","Restricciones",inquiry?"Recomendaciones":"Aprendizajes"];
function add(el,tag,txt,cls) {
  const child=document.createElement(tag);
  if(cls)child.className=cls;
  if(txt!==undefined)child.textContent=txt;
  el.append(child);
  return child;
}
function btn(el,txt,action,cls) {
  const b=add(el,"button",txt,cls); b.type="button"; b.onclick=action;return b;
}
function resolve(uid) {
  let e=events[0], left=1,right=n;
  const path=[],totals=[0,0,0,0];let recent=0, pending=!!state.condicional_previa;
  while(e) {
    const opts=e.opciones;
    let choice=0, alt=null;
    if(opts.length===2){
      let split=bulk?(left+right-1)/2:opts[0].ultimo;
      choice=uid>split?1:0;
      const a=choice?left:split+1,b=choice?split:right;
      const first=choice?split+1:left;
      // Fixed calendars retain later choices. Unequal live subtrees use a matching leaf offset.
      alt={first:a,last:b,count:b-a+1,uid:Math.min(b,a+uid-first),opt:opts[1-choice]};
      if(choice)left=split+1;else right=split;
    }
    const o=opts[choice], i=path.length;
    o.valores.forEach((v,k)=>totals[k]+=10*v);
    recent=i?Math.floor((3*recent+10*o.valores[1]+2)/4):10*o.valores[1];
    totals[3]=bulk?recent*(i+1):totals[3]+o.similitud;
    pending ||= o.condicional;
    const scores=weights.map(row=>Math.floor((row.reduce((sum,x,k)=>sum+x*totals[k],0)+5*(i+1))/(10*(i+1)))/10);
    path.push({e,o,alt,choice,left,right,scores,pending});
    e=bulk?events[i+1]:events[o.siguiente-1];
  }
  return path;
}
const params=new URLSearchParams(location.hash.slice(1));
const bound=(v,lo,hi,f)=>Number.isInteger(v)&&v>=lo&&v<=hi?v:f;
let uid=bound(Number(params.get("u")),1,n,state.ganadores[0]);
let route=resolve(uid);
const firstFork=route.findIndex(p=>p.alt);
const initial=inquiry?0:bulk&&route.length>10?route.findIndex((r,i)=>i>=Math.floor(route.length/3)&&r.alt&&r.choice):firstFork;
let at=bound(Number(params.get("h"))-1,0,route.length-1,Math.max(0,initial<0?firstFork:initial));
let allRoutes=false;
const initialView=params.get("vista");
let dimension=bound(Number((params.get("modo")||initialView||"").replace("d","")),2,4,["linea","arbol"].includes(initialView)?2:3);
let tree=initialView!=="linea", tab=0, timer=null, speed=1, frame;
const orbit=createOrbit();
const last=()=>route[route.length-1];
const elapsed=e=>(state.dias_previos||0)+e.dias;
// Count the actual population at each horizon without materialising its members.
let population=1;
const populationByPeriod=state.periodos.map((_,i)=>{
  const splits=events.filter(e=>e.nivel===i&&e.opciones.length===2).length;
  const born=bulk?splits*population:splits;
  population+=born;
  return {population,born};
});
function age(start,finish){
  const base=new Date(start+"T00:00:00Z"), end=new Date(finish+"T00:00:00Z");
  const fromOffset=m=>{
    const day0=new Date(Date.UTC(base.getUTCFullYear(),base.getUTCMonth()+m+1,0));
    day0.setUTCDate(Math.min(base.getUTCDate(),day0.getUTCDate()));
    return day0;
  };
  let m=(end.getUTCFullYear()-base.getUTCFullYear())*12+end.getUTCMonth()-base.getUTCMonth();
  if(fromOffset(m)>end)m--;
  const y=Math.floor(m/12), a=m%12, d=(end-fromOffset(m))/86400000;
  return [y&&plural(y,"año","años"),a&&plural(a,"mes","meses"),d&&day(d)].filter(Boolean).join(" · ")||"0 días";
}
const fullDate=e=>when(e.fecha)+" · "+day(elapsed(e))+(elapsed(e)===1?" transcurrido":" transcurridos");
const pressed=(btn,on)=>btn.setAttribute("aria-pressed",String(on));
function showStats(){
  const root=$("stats");root.replaceChildren();
  const items=[[num(n),n===1?"Universo":"Universos"],[num(state.restricciones),state.restricciones===1?"Restricción":"Restricciones"],
               [age(state.inicio,last().e.fecha).replaceAll(" · "," "),"Horizonte simulado"]];
  items.forEach(([x,y])=>{const item=add(root,"div");add(item,"strong",x);add(item,"span",y);});
  $("modeLabel").textContent=inquiry?"Conversación simulada":bulk?"Simulación por lotes":"Diálogo local · Qwen";
  $("goal").textContent=state.meta;
  $("method").textContent=state.metodo;
  const warnings=[];
  if(state.origen)warnings.push("Continuación de "+uName(state.universo_origen)+" · hito "+state.hito_origen+". Se heredan "+day(state.dias_previos)+".");
  if(state.pendientes?.length)warnings.push("Límite de intercambios alcanzado. Quedaron sin simular "+state.pendientes.join(", ")+".");
  if(!state.viables&&!inquiry)warnings.push("Todas las rutas dependen de alguna condición. Las puntuaciones solo sirven para comparar hipótesis.");
  if(inquiry){
    document.querySelector(".headline h1").textContent="Tiempo de conversación";
    warnings.push(state.caso_fijo+" "+num(state.preguntas)+" preguntas. La referencia aplica los supuestos iniciales y deja el resto en sí hipotético. ");
  }
  $("warning").hidden=!warnings.length;
  $("warning").textContent=warnings.join(" ");
  if(inquiry)btn($("warning"),"Consultas y recomendaciones ↗",()=>location.assign(bookLink()),"outlined");
}
function hash(){
  try {history.replaceState(null,"","#u="+uid+"&h="+(at+1)+"&vista="+(tree?"arbol":"linea")+"&modo="+dimension+"d");}
  catch(_) { /* The file may be inside a sandboxed preview. */ }
}
function openUniverse(id,index=at){
  stop();
  uid=id;route=resolve(id);
  at=Math.min(index,route.length-1);
  render(true);
}
function go(index,manual=true){
  if(manual)stop();
  at=Math.max(0,Math.min(index,route.length-1));
  render(false);
}
function updateView(toTree){
  tree=toTree;
  pressed($("line"),!tree);pressed($("tree"),tree);
  redraw();hash();
}
function tipOff(){$("tooltip").hidden=true;}
function tipOn(p,text){
  const tip=$("tooltip");tip.textContent=text;tip.hidden=false;
  const half=tip.offsetWidth/2+7;
  tip.style.left=Math.max(half,Math.min($("sky").clientWidth-half,p.x))+"px";
  tip.style.top=(p.y>tip.offsetHeight+30?p.y-tip.offsetHeight-21:p.y+21)+"px";
}
function paint(){
  tipOff();
  if(dimension>2){orbit.update(dimension);return;}
  const map=$("targets");map.replaceChildren();
  const points=drawCosmos($("cosmos"),route,at,tree);
  const w=$("sky").clientWidth,h=$("sky").clientHeight, labels=[];
  const compact=x=>num(x);
  // Reserve an unobstructed label for the current fork before placing other counts.
  const ordered=[...points].sort((a,b)=>{
    const priority=p=>p.i===at?3:p.i%5===1?2:p.i%3===0?1:0;
    return priority(b)-priority(a);
  });
  const put=new Map();
  for (const p of ordered){
    if(!p.alt)continue;
    const count=route[p.i].alt.count;
    const label=(count===1?uName(route[p.i].alt.uid):compact(count));
    const width=Math.max(33,label.length*7.4+15);
    if(p.i!==at&&labels.length>=(w<550?3:6))continue;
    const placements=tree?[[0,-24],[0,24],[p.side*width*.78,0]]:
      [[0,p.side*24],[0,-p.side*24],[width*.8,0],[-width*.8,0]];
    for(let [dx,dy] of placements){
      const x=p.x+dx,y=p.y+dy;
      if(x<width/2+6||x>w-width/2-6||y<14||y>h-14)continue;
      if((x<220||x>w-150)&&y<114)continue;
      if(labels.some(l=>Math.abs(x-l.x)<(width+l.width)/2+12&&Math.abs(y-l.y)<33))continue;
      if(points.some(v=>v!==p&&Math.abs(v.x-x)<width/2+11&&Math.abs(v.y-y)<17))continue;
      labels.push({x,y,width});put.set(p,{dx,dy,label});break;
    }
  }
  for(const p of points){
    const item=route[p.i], alt=item.alt;
    const t=p.alt?(item.e.periodo+" · "+alt.opt.accion+" · "+plural(alt.count,"universo","universos")+" · Comparar"):
      item.e.periodo+" · "+item.e.titulo+(alt?" · "+item.e.tipo:"");
    const target=btn(map,undefined,()=>{
      go(p.i);
      if(p.alt)compare();
    },"target"+(p.alt?" alt":p.i===at?" active":""));
    target.style.left=p.x+"px";target.style.top=p.y+"px";
    if(!p.alt&&p.i!==at){
      const size=Math.max(14,Math.min(26,(tree?.697*h:.89*w)/Math.max(1,route.length-1)));
      target.style.width=target.style.height=size+"px";
    }
    target.dataset.index=p.i;target.setAttribute("aria-label",t);
    if(!p.alt&&p.i===at)target.setAttribute("aria-current","step");
    if(put.has(p)){
      const l=put.get(p);
      const badge=add(target,"span",l.label,"count");
      badge.style.transform="translate("+l.dx+"px,"+l.dy+"px)";
    }
    target.onmouseenter=target.onfocus=()=>tipOn(p,t);
    target.onmouseleave=target.onblur=tipOff;
  }
}
function redraw(){
  cancelAnimationFrame(frame);
  frame=requestAnimationFrame(paint);
}
function ticks(){
  const parent=$("tickLabels");parent.replaceChildren();
  const n=route.length,shown=Math.min(n,Math.max(2,Math.floor(parent.clientWidth/77)));
  for(let i=0;i<shown;i++){
    let idx=shown===1?0:Math.round(i*(n-1)/(shown-1));
    const b=btn(parent,route[idx].e.periodo,()=>go(idx));
    b.style.left=100*idx/Math.max(1,n-1)+"%";
  }
}
function renderFocus(){
  const {e,o,alt,choice,pending}=route[at];
  const box=$("focus");box.replaceChildren();
  $("position").replaceChildren();
  add($("position"),"span","Hito "+String(at+1).padStart(2,"0")+" / "+route.length);
  add($("position"),"span",e.periodo+"  ·  +"+day(e.salto));
  add(box,"h2",e.titulo);
  add(box,"p",e.pregunta,"question");
  const response=add(box,"details",undefined,"response");
  add(response,"summary",inquiry?"Respuesta del asistente":"Ver respuesta simulada");add(response,"p",e.reaccion);
  const block=add(box,"div",undefined,"block"+(alt?"":" free"));
  add(block,"div",alt?"Restricción · "+e.tipo:"Sin restricción","eyebrow");
  add(block,"p",alt?e.restriccion:"El recorrido continúa sin abrir otra línea.");
  block.title=e.origen;
  const head=add(box,"div",undefined,"choiceHead eyebrow");
  add(head,"span",alt?"Decisión simulada":"Decisión");
  if(alt)add(head,"small","Cambia de ruta");
  if(alt){
    const choices=add(box,"div",undefined,"choiceButtons");
    e.opciones.forEach((option,k)=>{
      const b=btn(choices,(k===choice?"✓  ":"")+option.accion,()=>{
        if(k!==choice)openUniverse(alt.uid);
      });
      pressed(b,k===choice);
      b.title=option.decision;
    });
  }
  add(box,"p",o.decision,"decision");
  if(!inquiry||alt)add(box,"p",o.efecto,"effect");
  if(inquiry&&alt)add(box,"p",e.origen,"effect");
  if(pending)add(box,"span",o.condicional?"Supuesto pendiente. No concede autorización.":"Esta ruta hereda una condición pendiente.","caution");
  const learn=add(box,"div",undefined,"learn");
  if(inquiry){
    add(learn,"div","Pregunta "+num(e.turno)+" · "+num(e.adicionales+1)+" en este hito","eyebrow");
    btn(learn,"Abrir recomendaciones de esta ruta ↗",()=>location.assign(bookLink()),"outlined");
  }else{
    add(learn,"div","Lo que aprende el agente","eyebrow");
    add(learn,"p",o.aprendizaje);
  }
  $("compare").hidden=!alt;
  $("compare").querySelector("span").textContent=inquiry?(choice?"¿Y si sí?":"¿Y si no?"):choice?"¿Y si aceptamos?":"¿Y si adaptamos?";
}
function render(rebuild){
  document.title="Yggdrasil · "+uName(uid)+" · "+route[at].e.periodo;
  const {e}=route[at];
  $("elapsedLabel").textContent="Tiempo simulado";
  $("currentTime").textContent=e.periodo;
  $("dateText").textContent=when(e.fecha)+" · "+day(elapsed(e));
  const duration=age(state.inicio,e.fecha);
  $("age").textContent=duration.includes("·")?duration:"";
  const {population,born}=populationByPeriod[at];
  $("life").textContent=plural(population,"universo","universos")+" · "+e.periodo;
  $("born").textContent=born?"+"+plural(born,"línea nueva","líneas nuevas"):"Sin nuevas bifurcaciones";
  $("universe").textContent=uName(uid);
  $("jump").title="Explorar "+num(n)+" universos";
  const scored=dimension===4?route[at]:last();
  $("scoreLabel").textContent=scored.pending?"Condicional":dimension===4?"Equilibrio actual":"Equilibrio final";
  $("score").textContent=num(scored.scores[0])+" / 100";
  if(inquiry){
    $("elapsedLabel").textContent="Conversación simulada";
    $("dateText").textContent=day(elapsed(e))+" virtuales";
    $("scoreLabel").textContent="Preguntas acumuladas";
    $("score").textContent=num(e.turno+e.adicionales);
  }
  $("slider").max=Math.max(1,route.length-1);$("slider").value=at;
  $("slider").setAttribute("aria-valuetext",fullDate(e));
  $("slider").style.setProperty("--progress",(100*at/Math.max(1,route.length-1))+"%");
  $("slider").disabled=$("play").disabled=route.length===1;
  $("prev").disabled=!at;$("next").disabled=at===route.length-1;
  renderFocus();
  if(rebuild){ticks();renderBook();}
  else document.querySelectorAll(".entry").forEach(el=>el.classList.toggle("selected",Number(el.dataset.i)===at&&(!allRoutes||Number(el.dataset.e)===route[at].e.id)));
  redraw();hash();
}
function renderBook(){
  const entries=$("entries");entries.replaceChildren();
  const forks=allRoutes?state.restricciones:route.filter(item=>item.alt).length;
  const lengths=allRoutes?events.length:route.length;
  pressed($("here"),!allRoutes);pressed($("all"),allRoutes);
  $("search").placeholder=allRoutes?"Buscar en todas las líneas":"Buscar en esta ruta";
  $("search").setAttribute("aria-label",$("search").placeholder);
  $("loguid").textContent="de "+uName(uid);
  $("summary").textContent=plural(route.length,"hito","hitos")+" · "+plural(forks,"restricción","restricciones")+
    " en esta ruta · "+when(route[0].e.fecha)+" — "+when(last().e.fecha);
  if(allRoutes){
    $("loguid").textContent="de todas las líneas";
    $("summary").textContent=plural(n,"ruta","rutas")+" · "+plural(lengths,"pregunta","preguntas")+
      " · "+plural(forks,"restricción","restricciones")+(bulk?" · Los hitos compartidos aparecen una sola vez.":"");
  }
  $("tabs").replaceChildren();
  tabs.forEach((text,i)=>{
    const b=btn($("tabs"),text,()=>{tab=i;renderBook();$("tabs").children[i].focus({preventScroll:true});});
    add(b,"span",i===3?forks:lengths);
    pressed(b,i===tab);
  });
  const clean=s=>s.toLocaleLowerCase("es").normalize("NFD").replace(/[\u0300-\u036f]/g,"");
  const needle=clean($("search").value.trim());
  if(allRoutes){renderAll(entries,clean,needle);return;}
  route.forEach(({e,o,alt},i)=>{
    if(tab===3&&!alt)return;
    const columns=[
      [["Pregunta",e.pregunta,e.reaccion],["Decisión · "+o.accion,o.decision,o.efecto]],
      [[inquiry?"Pregunta del usuario simulado":"Pregunta del agente",e.pregunta],[inquiry?"Respuesta del asistente":"Reacción simulada",e.reaccion]],
      [["Decisión · "+o.accion,o.decision],["Efecto estimado",o.efecto,o.condicional?"Condición pendiente":""]],
      [["Restricción · "+e.tipo,e.restriccion,e.origen],["¿Y si cambiamos?",alt?.opt.decision,alt?.opt.efecto]],
      [["Retroalimentación",o.aprendizaje],["Siguiente hito",route[i+1]?.e.pregunta||"Fin del horizonte simulado.",route[i+1]?.e.periodo]]
    ][tab];
    if(needle&&!clean([e.periodo,e.fecha,e.titulo,...columns.flat()].join(" ")).includes(needle))return;
    const row=add(entries,"div",undefined,"entry"+(i===at?" selected":""));
    row.dataset.i=i;
    const dt=add(row,"div");
    add(dt,"b",e.periodo);add(dt,"small",when(e.fecha));add(dt,"small","+"+day(e.salto));
    for(let [head,body,sub] of columns){
      const cell=add(row,"div");add(cell,"div",head,"eyebrow");add(cell,"p",body);if(sub)add(cell,"span",sub,"sub");
    }
    btn(row,tab===3?"Comparar ↗":"Ver hito ↑",()=>{
      go(i);
      if(tab===3)compare();else $("map").scrollIntoView({block:"start"});
    },"outlined");
  });
  if(!entries.children.length)add(entries,"p",tab===3&&!forks?"No se detectaron restricciones en este recorrido.":"No hay coincidencias en esta pestaña.","empty");
}


function renderAll(entries,clean,needle){
  for(const e of events){
    const opts=e.opciones;
    if(tab===3&&opts.length===1)continue;
    const optText=key=>opts.map(o=>o.accion+" — "+o[key]).join("\n");
    const area=bulk?plural(n,"universo","universos"):
      (opts[0].primero===opts.at(-1).ultimo?uName(opts[0].primero):uName(opts[0].primero)+" – "+uName(opts.at(-1).ultimo));
    const columns=[
      ["Pregunta",e.pregunta,"Decisiones",optText("decision")],
      [inquiry?"Pregunta del usuario simulado":"Pregunta del agente",e.pregunta,inquiry?"Respuesta del asistente":"Reacción simulada",e.reaccion],
      ["Decisiones",optText("decision"),"Consecuencias",optText("efecto")],
      ["Restricción · "+e.tipo,e.restriccion,"Opciones",optText("decision")],
      ["Pregunta",e.pregunta,"Retroalimentación",optText("aprendizaje")]
    ][tab];
    if(needle&&!clean([e.periodo,e.fecha,e.titulo,area,...columns].join(" ")).includes(needle))continue;
    const row=add(entries,"div",undefined,"entry"+(e.id===route[at].e.id?" selected":""));
    row.dataset.i=e.nivel;row.dataset.e=e.id;
    const dt=add(row,"div");
    add(dt,"b",e.periodo);add(dt,"small",when(e.fecha));add(dt,"small",area);
    for(const k of [0,2]){
      const cell=add(row,"div");add(cell,"div",columns[k],"eyebrow");add(cell,"p",columns[k+1],"multiple");
    }
    btn(row,opts.length===2?"Comparar ↗":"Ver hito ↑",()=>{
      const id=bulk||route[e.nivel].e.id===e.id?uid:opts[0].primero;
      openUniverse(id,e.nivel);
      if(opts.length===2)compare();else $("map").scrollIntoView({block:"start"});
    },"outlined");
  }
  if(!entries.children.length)add(entries,"p",needle?"No hay coincidencias.":"No hay restricciones en este escenario.","empty");
}
function dialog(title){
  stop();
  $("dialogTitle").textContent=title;
  const body=$("body");body.replaceChildren();
  if(!$("modal").open)$("modal").showModal();
  $("modal").scrollTop=0;
  return body;
}
function bestFamily(id,level) {
  const path=resolve(id);
  const prefix=path[level];
  let viable=0, bestId=prefix.left, best=-1;
  if(!bulk){
    // Unequal live subtrees have at most 512 leaves.
    for(let u=prefix.left;u<=prefix.right;u++){
      const end=resolve(u).at(-1);
      if(!end.pending){if(!viable)best=-1;viable++;}
      if(end.pending&&viable)continue;
      if(end.scores[0]>best){best=end.scores[0];bestId=u;}
    }
    return {id:bestId,best,viable};
  }
  const start=level+1, length=path.length;
  viable=prefix.pending?0:events.slice(start).reduce((n,e)=>n*e.opciones.filter(o=>!o.condicional).length,1);
  const allowed=o=>!viable||!o.condicional;
  const gain=o=>10*o.valores.reduce((s,x,k)=>s+x*weights[0][k],0);
  const after=(prev,o)=>Math.floor((3*prev+10*o.valores[1]+2)/4);
  const rounded=x=>Math.floor((x+5*length)/(10*length));
  // Only the running fit (0..100) affects future gains. Cache the optimal suffix
  // once per (horizon, fit), instead of expanding up to 2^24 leaves.
  const memo=new Map();
  function suffix(i,prev){
    if(i===length)return weights[0][3]*length*prev;
    const key=101*i+prev;
    if(memo.has(key))return memo.get(key);
    let result=-Infinity;
    for(const o of events[i].opciones){
      if(allowed(o))result=Math.max(result,gain(o)+suffix(i+1,after(prev,o)));
    }
    memo.set(key,result);return result;
  }
  let sum=0,recent=0;
  for(let i=0;i<start;i++){
    const o=path[i].o;sum+=gain(o);recent=i?after(recent,o):10*o.valores[1];
  }
  const target=rounded(sum+suffix(start,recent));
  let width=prefix.right-prefix.left+1;
  // When different raw scores round to the same tenth, preserve the smallest ID.
  for(let i=start;i<length;i++){
    const opts=events[i].opciones;
    width/=opts.length;
    for(const [j,o] of opts.entries()){
      if(!allowed(o))continue;
      const value=sum+gain(o),next=after(recent,o);
      if(rounded(value+suffix(i+1,next))===target){
        sum=value;recent=next;bestId+=j*width;break;
      }
    }
  }
  return {id:bestId,best:target/10,viable};
}
function compare(){
  const curr=route[at];
  if(!curr.alt)return;
  const {e,alt}=curr;
  const body=dialog("¿Qué habría pasado si…?");
  add(body,"div",e.periodo+" · "+when(e.fecha)+" · "+e.tipo,"eyebrow");
  add(body,"h3",e.pregunta);
  add(body,"p",e.restriccion);
  add(body,"p",(inquiry?"Respuesta — ":"Reacción simulada — ")+e.reaccion);
  if(inquiry){
    add(body,"p",e.origen);
    const grid=add(body,"div",undefined,"comparegrid");
    for(const [id,opt] of (curr.choice?[[alt.uid,alt.opt],[uid,curr.o]]:[[uid,curr.o],[alt.uid,alt.opt]])){
      const card=add(grid,"div",undefined,"comparison"+(id===uid?" current":""));
      add(card,"h3",opt.accion+" · "+uName(id));add(card,"p",opt.decision);add(card,"p",opt.efecto);
      btn(card,"Ver rama",()=>{$("modal").close();openUniverse(id);},"outlined");
      btn(card,"Ver planes ↗",()=>location.assign(bookLink(id)),"primary");
    }
    return;
  }
  const optim=add(body,"details");
  add(optim,"summary","Mejor continuación de cada rama");
  add(optim,"p","Aquí se fija esta decisión y se permite cambiar las posteriores para maximizar el equilibrio. Se priorizan las rutas sin condiciones pendientes.");
  const grid=add(body,"div",undefined,"comparegrid");
  const other=resolve(alt.uid);
  const sides=curr.choice?[[alt.uid,other],[uid,route]]:[[uid,route],[alt.uid,other]];
  for(const [id,items] of sides){
    const row=items[at],o=row.o, end=items.at(-1);
    const best=bestFamily(id,at);
    const optimal=btn(optim,o.accion+" → "+uName(best.id),()=>{$("modal").close();openUniverse(best.id);},"rank");
    add(optimal,"span",num(best.best)+" / 100 · "+(best.viable?num(best.viable)+" sin condiciones":"Solo condicionales"));
    const card=add(grid,"div",undefined,"comparison"+(id===uid?" current":""));
    add(card,"h3",o.accion);
    add(card,"div",uName(id)+(id===uid?" · actual":"")+" · "+plural(row.right-row.left+1,"ruta","rutas"),"tag");
    add(card,"p",o.decision);
    add(card,"div","Consecuencia simulada","eyebrow");add(card,"p",o.efecto);
    add(card,"div","Retroalimentación","eyebrow");add(card,"p",o.aprendizaje);
    if(items[at+1]){
      add(card,"div","Después · "+items[at+1].e.periodo,"eyebrow");add(card,"p",items[at+1].o.decision);
    }
    add(card,"div","Equilibrio · ahora → final","eyebrow");
    add(card,"p",num(row.scores[0])+" → "+num(end.scores[0])+" / 100");
    if(end.pending)add(card,"p",o.alerta||"Ruta condicional. Solo para explorar supuestos.","error");
    btn(card,id===uid?"Conservar esta ruta":"Explorar "+uName(id),()=>{$("modal").close();openUniverse(id);},id===uid?"outlined":"primary");
  }
  add(body,"p",bulk?"Solo cambia esta decisión. El resto de las elecciones se mantiene para aislar el efecto.":
    "Las conversaciones posteriores pueden diferir. Se compara un recorrido de cada familia, no el promedio de todas.");
  const details=add(body,"details");add(details,"summary","Seguir ambos recorridos hasta "+last().e.periodo);
  for(let j=at;j<route.length;j++){
    const row=add(details,"div",undefined,"diff");add(row,"b",route[j].e.periodo);
    for(const [,path] of sides)add(row,"span",path[j].o.accion+" · "+num(path[j].scores[0])+" — "+path[j].o.decision);
  }
}
function browse(){
  const body=dialog("Explorar universos");
  add(body,"p",plural(n,"ruta calculada","rutas calculadas")+" · "+num(state.viables)+" sin condiciones pendientes.");
  add(body,"p",state.metodo);
  const row=add(body,"div",undefined,"menuline");
  const field=add(row,"input");field.inputMode="numeric";field.value=uid;field.placeholder="1 – "+num(n);
  field.setAttribute("aria-label","Número de universo");
  const error=add(body,"p","","error");
  function navigate(){
    const value=field.value.trim().replace(/^U/i,"").replace(/[.\s,]/g,"");
    if(!/^\d+$/.test(value)||+value<1||+value>n){error.textContent="Escribe un número entre 1 y "+num(n)+".";return;}
    $("modal").close();openUniverse(+value);
  }
  btn(row,"Ir a la ruta",navigate,"primary");
  field.onkeydown=event=>{if(event.key==="Enter"){event.preventDefault();navigate();}};
  btn(row,"Al azar",()=>{field.value=Math.floor(Math.random()*n)+1;navigate();},"outlined");
  if(!inquiry){
  add(body,"h3",state.viables?"Rutas mejor puntuadas":"Escenarios para revisar");
  state.ganadores.forEach((id,k)=>{
    const b=btn(body,ranks[k],()=>{$("modal").close();openUniverse(id);},"rank");
    add(b,"span",uName(id)+" · "+num(resolve(id).at(-1).scores[k])+" / 100");
  });
  }else btn(body,"Consultar planes de este universo",()=>location.assign(bookLink()),"outlined");
  add(body,"h3","Decisiones de "+uName(uid));
  add(body,"p","Cada bifurcación divide la familia actual. Pulsa una fila para comparar la opción elegida con la alternativa.");
  for (const [i,r] of route.entries())if(r.alt){
    const b=btn(body,r.e.periodo+" · "+r.e.titulo,()=>{go(i);compare();},"rank");
    add(b,"span",r.o.accion+" · "+num(r.right-r.left+1));
  }
  if(!route.some(r=>r.alt))add(body,"p","Este recorrido no contiene bifurcaciones.");
  field.focus();field.select();
}
function download(filename,text,type){
  const blob=new Blob([text],{type:type+";charset=utf-8"});
  const a=document.createElement("a");a.download=filename;a.href=URL.createObjectURL(blob);
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
}
function exportRoute(){
  const out=["# "+state.meta,"",uName(uid)+" · "+state.corrida,"",state.metodo,"",
    "Las decisiones, respuestas y efectos de esta ruta son simulados. No cambian el perfil real.",
    "",inquiry?state.caso_fijo:ranks.map((name,i)=>name+" "+num(last().scores[i])).join(" · "),"",
    last().pending?"Contiene supuestos pendientes.":"Sin condiciones pendientes detectadas."];
  for(const {e,o,alt} of route){
    out.push("","## "+e.periodo+" · "+e.titulo,"",fullDate(e)+" · +"+day(e.salto),"",
      "**Pregunta** — "+e.pregunta,"","**Respuesta simulada** — "+e.reaccion,"",
      "**Restricción** — "+(e.restriccion||"Ninguna"),"","**"+o.accion+"** — "+o.decision,"",
      "**Efecto** — "+o.efecto,"","**Retroalimentación** — "+o.aprendizaje);
    if(o.condicional)out.push("","Esta decisión es condicional.");
    if(alt)out.push("","**Alternativa "+uName(alt.uid)+"** — "+alt.opt.decision+" → "+alt.opt.efecto);
  }
  download("Yggdrasil-"+state.corrida+"-U"+uid+".md",out.join("\n")+"\n","text/markdown");
}
let running=false;
function horizon(parent){
  const label=add(parent,"label","Próximos hitos","eyebrow");
  label.htmlFor="horizon";
  const select=add(parent,"select");select.id="horizon";
  session.dates.forEach((dates,i)=>{
    const option=add(select,"option",dates.join(" → "));option.value=i;
  });
  select.value=1;return select;
}
function submission(parent,action,getData){
  const select=horizon(parent);
  const tip=add(parent,"p","Qwen, Nomic y tu perfil se usan localmente. La simulación se guarda como una corrida nueva.");
  const button=btn(parent,action,async()=>{
    if(running)return;
    try {
      const data=getData();data.horizonte=Number(select.value);
      running=true;button.disabled=true;
      $("close").disabled=true;
      tip.textContent="Simulando… Deja esta pestaña abierta. Puede tardar varios minutos según las bifurcaciones.";
      const res=await fetch("/simular",{method:"POST",headers:{"Content-Type":"application/json","X-Yggdrasil":session.token},body:JSON.stringify(data)});
      const answer=await res.json();
      if(!res.ok)throw Error(answer.error||"No se pudo simular.");
      if(!/^\d{8}-\d{6}-\d{6}$/.test(answer.corrida))throw Error("Identificador de resultado inesperado.");
      location.assign("/"+answer.corrida);
    }catch(err){
      tip.className="error";
      tip.textContent=err instanceof TypeError?"La sesión local terminó. Vuelve a abrir Yggdrasil.":err.message;
    }finally{
      button.disabled=false;
      $("close").disabled=false;
      running=false;
    }
  },"primary");
}
function library(){
  const body=dialog("Mis simulaciones");
  const actions=add(body,"div",undefined,"menuline");
  btn(actions,"+ Nueva simulación con Qwen",newRun,"primary");
  btn(actions,"Diseñar un lote",()=>editBatch(),"outlined");
  if(state.origen){
    add(body,"h3","Punto de partida");
    btn(body,"Volver a "+uName(state.universo_origen)+" · Hito "+state.hito_origen,()=>{
      location.assign("/"+state.origen+"#u="+state.universo_origen+"&h="+state.hito_origen);
    },"outlined");
  }
  add(body,"h3","Guardadas en este equipo");
  for(const s of session.runs){
    const r=btn(body,s.meta,()=>location.assign("/"+s.corrida),"rank");
    add(r,"span",(s.consultas?"Consultas":s.modo==="lote"?"Lote":"Qwen")+" · "+plural(s.universos,"ruta","rutas")+" · "+s.periodos.at(-1));
    r.title=s.corrida;
  }
}
function newRun(){
  const body=dialog("Nueva simulación");
  const fields={};
  for(const [id,title,example] of [["meta","Objetivo","Ajustar el nivel de detalle de mis respuestas"],["plan","Propuesta inicial","Entrevista diaria de 15 minutos"],["contexto","Contexto opcional","Solo guardar correcciones confirmadas"],["minutos","Máximo semanal en minutos, si existe","5"]]){
    const label=add(body,"label",title,"eyebrow");label.htmlFor="field-"+id;
    const el=add(body,"input");el.id=label.htmlFor;el.placeholder=example;
    el.maxLength=id==="contexto"?1800:600;
    if(id==="minutos"){el.type="number";el.min=0;el.step="any";}
    fields[id]=el;
  }
  submission(body,"Iniciar simulación",()=>{
    const data={accion:"nuevo"};
    for(const [id,el] of Object.entries(fields))data[id]=el.value.trim();
    if(!data.meta||!data.plan)throw Error("Indica el objetivo y la propuesta inicial.");
    if(!data.minutos)data.minutos=null;
    return data;
  });
}
function feedback(){
  const body=dialog("Retroalimentar al agente");
  const {e,o}=route[at];
  add(body,"div",uName(uid)+" · "+e.periodo+" · "+when(e.fecha),"eyebrow");
  add(body,"h3",e.pregunta);
  add(body,"p","Decisión simulada — "+o.decision);
  add(body,"p","¿Qué habrías elegido tú? Escribe qué debe conservar o corregir el agente en la próxima conversación.");
  const note=add(body,"textarea");
  note.maxLength=1000;note.placeholder="Por ejemplo, prefiero una revisión semanal y quiero decidir qué se guarda.";
  note.setAttribute("aria-label","Mi corrección para este hito");
  if(session&&!inquiry){
    submission(body,"Continuar desde este hito con Qwen",()=>{
      if(!note.value.trim())throw Error("Escribe qué debe cambiar el agente.");
      return {accion:"continuar",corrida:state.corrida,hito:at+1,universo:uid,nota:note.value.trim()};
    });
    add(body,"h3","Guardar la corrección aparte");
  }
  const filename="Yggdrasil-U"+uid+"-H"+(at+1)+"-"+state.corrida+".toml";
  const error=add(body,"p","","error");
  btn(body,"Descargar nota para continuar",()=>{
    if(!note.value.trim()){error.textContent="Escribe una corrección antes de descargar la nota.";return;}
    const quote=v=>JSON.stringify(v).replace(/\u007f/g,"\\u007f");
    const text=["corrida = "+quote(state.corrida),"universo = "+uid,"hito = "+(at+1),
                "nota = "+quote(note.value.trim()),""].join("\n");
    download(filename,text,"application/toml");
    error.textContent="Nota preparada. Continúa desde la descarga en Codex.";
  },session?"outlined":"primary");
  if(inquiry){
    add(body,"p","Entrega la nota a Codex para revisar el caso fijo y abrir una nueva corrida de consultas.");
    return;
  }
  if(session)return;
  add(body,"h3","Cómo continuar");
  add(body,"p","Entrega la nota descargada a Codex con esta indicación. El archivo conserva el punto exacto del que parte tu corrección.");
  add(body,"code","$yggdrasil continúa desde "+filename+" con mi corrección.");
  add(body,"p","En tu equipo también puedes abrir «Abrir Yggdrasil.cmd» desde Documentos / Yggdrasil y elegir la simulación para continuar directamente con Qwen.");
  add(body,"p","El visor funciona sin conexión. Descargar la nota no inicia Qwen ni modifica tu perfil. Mantén la carpeta de la simulación original.");
  note.focus();
}
function guide(){
  const body=dialog("Cómo leer el mapa");
  if(bulk&&!inquiry)btn(body,"Descargar hitos editables (.toml)",()=>download("Yggdrasil-"+state.corrida+".toml",caseToml(caseFromMap()),"application/toml"),"outlined");
  const section=(title,txt)=>{add(body,"h3",title);add(body,"p",txt);};
  section("Navegar en 3D y 4D","En 3D se muestra toda la historia. En 4D el tiempo es la cuarta dimensión. Reproduce desde el inicio y observa las ramas que nacen con cada restricción. Las etiquetas numéricas en 4D cuentan las líneas que existen en la fecha elegida. Los escenarios futuros permanecen consultables en la bitácora y la comparación.");
  section("Cámara","Arrastra para girar o usa W, A, S y D. La rueda y los botones + y − controlan la distancia. Desplaza la vista con Mayús y arrastre o con dos dedos. Pellizca para acercar. F sigue el hito seleccionado, G gira automáticamente y R devuelve la cámara a su posición inicial. En el mapa ampliado, pulsa un hito para ver su pregunta y dar feedback.");
  section("Una ruta, dos formas","El hilo dorado es la historia del universo seleccionado. En la línea se lee de izquierda a derecha. En el árbol, de las raíces a la copa. Cambia la vista sin perder la fecha.");
  section("Solo se divide ante un bloqueo","Los rombos indican restricciones y los círculos, pasos sin bifurcación. Cada punta de color agrupa las rutas que tomaron la decisión opuesta. Sus números indican cuántas son. Las hebras finas son decorativas. En pantallas pequeñas se muestran menos puntas. La bitácora conserva todos los hitos.");
  if(inquiry){
    section("Dos tiempos","El tiempo avanza con tus preguntas hipotéticas. El caso conserva sus fechas. Abre el cuaderno para consultar el histórico, cambiar supuestos y guardar recomendaciones.");
    section("Límites","Cada rombo plantea una pregunta que necesita observación, verificación o una acción externa. Sí y No son respuestas hipotéticas. No implican preferencias ni permisos.");
    return;
  }
  section("¿Y si hubiéramos aceptado?","Aceptar explora la propuesta original bajo sus supuestos. Adaptar busca otra forma de cumplir el objetivo. Ninguna opción ejecuta acciones ni sustituye permisos. Elige una punta para comparar ambas respuestas o cambia la decisión en el panel. Despliega Mejor continuación de cada rama para buscar el mejor desenlace tras esa decisión.");
  section("Reloj simulado","Los pasos del control representan hitos, no intervalos de igual duración. Las flechas recorren preguntas y decisiones. Reproducir avanza un hito cada tres segundos a 1×. En cada paso se muestra la fecha, el total transcurrido y el salto desde la fecha previa.");
  section("Universos y restricciones",state.metodo+" Hay "+num(n)+" rutas finales y "+num(state.bifurcaciones)+" divisiones en el árbol completo. "+(bulk?"Cada restricción del caso se aplica a todas las familias que llegan a su fecha.":"Cada rama genera sus propios intercambios después de la decisión.")+" Pulsa el número de universo para abrir cualquier recorrido.");
  section("Puntuaciones","Cada decisión tiene valores supuestos de avance, ajuste y viabilidad. Se usa la media de la ruta. El cuarto criterio es "+(bulk?"el ajuste reciente, que conserva el 75 % del valor anterior y añade el 25 % del nuevo.":"la similitud media entre las decisiones y el objetivo, calculada por Nomic.")+" Las puntuaciones no son probabilidades ni miden fidelidad real.");
  weights.forEach((row,i)=>add(body,"p",ranks[i]+" — "+row.join(" / ")+" % respectivamente."));
  section("Bitácora","Esta ruta lista sus preguntas y decisiones por fecha. Todas las líneas agrupa los intercambios comunes de todos los universos y permite comparar cualquier restricción detectada, incluso si pertenece a otra rama.");
  if(session)section("Diseñar un lote","En Simulaciones puedes editar los hitos, preguntas y restricciones del caso, o empezar desde cero. Revisa el número de rutas y el horizonte antes de calcular.");
  section("Señales reales","Usa Dar feedback para descargar una nota vinculada al hito y continuarla en Codex. Los hechos y las preferencias confirmadas se mantienen separados de las hipótesis.");
}
function stop(){
  clearInterval(timer);timer=null;
  $("play").querySelector("use").setAttribute("href","#i-play");
  $("play").setAttribute("aria-label","Reproducir");
}
function play(){
  stop();
  if(route.length<2)return;
  if(at===route.length-1)go(0,false);
  $("play").querySelector("use").setAttribute("href","#i-pause");
  $("play").setAttribute("aria-label","Pausar");
  timer=setInterval(()=>{go(at+1,false);if(at===route.length-1)stop();},3000/speed);
}
function full(){
  const on=$("map").classList.toggle("enlarged");
  $("full").title=on?"Reducir el mapa":"Ampliar el mapa";$("full").setAttribute("aria-label",$("full").title);
  pressed($("full"),on);redraw();
}
$("library").hidden=!session;
$("library").onclick=library;
$("modal").addEventListener("cancel",e=>{if(running)e.preventDefault();});
$("feedback").onclick=feedback;
$("guide").onclick=$("about").onclick=guide;
$("export").onclick=exportRoute;
$("jump").onclick=browse;
$("compare").onclick=compare;
$("close").onclick=()=>$("modal").close();
$("modal").addEventListener("click",ev=>{
  if(running||ev.target!==$("modal"))return;
  const r=$("modal").getBoundingClientRect();
  if(ev.clientX<r.left||ev.clientX>r.right||ev.clientY<r.top||ev.clientY>r.bottom)$("modal").close();
});
function setDimension(value){
  const wasFlat=dimension===2;
  dimension=value;
  const spatial=value>2;
  for(const k of [2,3,4])pressed($("dim"+k),value===k);
  $("sky").classList.toggle("spatial",spatial);
  $("sky").tabIndex=spatial?0:-1;
  $("cosmos").hidden=spatial;
  for(const id of ["orbitCanvas","cameraTools","orientation","mapHint"])$(id).hidden=!spatial;
  if(!spatial)orbit.suspend();
  if(wasFlat&&spatial)$("targets").replaceChildren();
  render(false);
}
for(const v of [2,3,4])$("dim"+v).onclick=()=>setDimension(v);
$("line").onclick=()=>updateView(false);$("tree").onclick=()=>updateView(true);
$("full").onclick=full;
$("slider").oninput=()=>go(Number($("slider").value));
$("prev").onclick=()=>go(at-1);$("next").onclick=()=>go(at+1);
$("play").onclick=()=>timer?stop():play();
$("speed").onclick=()=>{speed=speed===1?2:speed===2?4:1;$("speed").textContent=speed+"×";if(timer)play();};
$("here").onclick=()=>{allRoutes=false;renderBook();};
$("all").onclick=()=>{allRoutes=true;renderBook();};
$("search").oninput=renderBook;
document.addEventListener("keydown",e=>{
  if($("modal").open||e.altKey||e.ctrlKey||e.metaKey||/INPUT|TEXTAREA|SELECT/.test(e.target.tagName))return;
  if((e.key==="Home"||e.key==="End")&&$("map").contains(e.target)){e.preventDefault();go(e.key==="Home"?0:route.length-1);}
  if(e.key==="Escape"&&$("map").classList.contains("enlarged"))full();
  if(e.key==="ArrowLeft"||e.key==="ArrowRight"){e.preventDefault();go(at+(e.key==="ArrowLeft"?-1:1));}
});
document.addEventListener("visibilitychange",()=>{if(document.hidden)stop();});
new ResizeObserver(()=>{redraw();ticks();}).observe($("sky"));
showStats();setDimension(dimension);updateView(tree);render(true);
