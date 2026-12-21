"use strict";
const $=id=>document.getElementById(id);
const {caso:c,estado:s,hechos:f,hitos:events,planes:plans,turnos}=JSON.parse($("data").textContent);
const params=new URLSearchParams(location.hash.slice(1));
const inRange=(x,n)=>Number.isInteger(+x)&&+x>0&&+x<=n;
const fmt=n=>Math.round(n).toLocaleString("es-CO");
const money=n=>(c.simbolo??"$")+fmt(n);
const groups=c.grupo||[],base=c.base||[], choices=Object.fromEntries(groups.flatMap(g=>g.opcion.map(o=>[o.id,o])));
const clean=t=>String(t).toLocaleLowerCase("es").normalize("NFD").replace(/[\u0300-\u036f]/g,"");
const gates=events.filter(e=>e.restriccion), index=new Map(gates.map((e,i)=>[e.clave,i]));
const questions=Array(s.preguntas);
for(const e of events)questions[e.turno-1]=[e.id,0,0,"consulta",e.turno];
for(const t of turnos)questions[t[4]-1]=t;

const defaults=gates.map(e=>s.descartar.includes(e.clave)?"no":"?");
const states=defaults.slice();
let follow=false;
function atTime(k,level=h){
  const i=index.get(k);
  return i===undefined?"?":gates[i].id<=level?states[i]:defaults[i];
}
function answer(k){return atTime(k,follow?h:events.length)}
let h=inRange(params.get("h"),events.length)?+params.get("h"):1;
let current=inRange(params.get("t"),s.preguntas)?+params.get("t"):events[h-1].turno;
h=questions[current-1][0];
let chosen=inRange(params.get("p"),plans.length)?+params.get("p"):0;
let page=0,listPage=0,filtered=[],hits=[],cost=new Map(),margin=c.margen??0;
const storeKey="Yggdrasil:"+s.corrida;
let saved=[],storage=true;
try{saved=JSON.parse(localStorage.getItem(storeKey)||"[]");if(!Array.isArray(saved))saved=[]}
catch{storage=false}
function add(root,tag,label,cls){
  const el=document.createElement(tag);
  if(label!==undefined)el.textContent=label;
  if(cls)el.className=cls;root.append(el);return el;
}
function button(root,label,fn,cls){
  const el=add(root,"button",label,cls);el.onclick=fn;return el;
}
function amount(item){return cost.get(item)??item.importe}
function recalc(){
  const fixed=base.reduce((t,i)=>t+amount(i),0);
  for(const p of plans){
    p.subtotal=fixed+p.opciones.reduce((t,k)=>t+amount(choices[k]),0);
    p.total=Math.floor((p.subtotal*(100+margin)+50)/100);
  }
}
function names(p){return p.opciones.map(x=>choices[x].nombre).join(" · ")}
function idWorld(){return 1+states.reduce((a,x)=>2*a+Number(x==="no"),0)}
function setWorld(id){states.forEach((_,i)=>states[i]=((id-1)>>(gates.length-i-1))&1?"no":"si")}
function pending(p){return p.requisitos.filter(k=>index.has(k)&&answer(k)==="?")}
function problems(p){return p.requisitos.filter(k=>f[k]?.valor===false||answer(k)==="no")}
function titles(keys){return keys.map(k=>events.find(e=>e.clave===k).titulo).join(" · ")}
function selectState(i,v){states[i]=v;chosen=0;refresh()}
function drawGates(){
  const root=$("gates");root.replaceChildren();
  const n=states.filter(x=>x==="?").length;
  $("world").textContent=n?fmt(2**n)+" universos abiertos · "+n+" respuestas pendientes":"U"+fmt(idWorld())+" · supuestos seleccionados";
  $("universe").value=n?"":idWorld();
  gates.forEach((e,i)=>{
    const row=add(root,"div",undefined,"gate");
    add(row,"b",e.pregunta);
    const line=add(row,"div",undefined,"row");
    for(const [v,label] of [["si","Sí"],["no","No"],["?","?"]]){
      const b=button(line,label,()=>selectState(i,v));
      b.setAttribute("aria-pressed",states[i]===v);b.setAttribute("aria-label",e.titulo+" · "+label);
    }
    button(line,"Ver pregunta",()=>go(e.turno,true),"link");
    if(states[i]!=="?")add(row,"p",e.opciones[states[i]==="si"?0:1].decision,"minor");
  });
  if(!gates.length)add(root,"p","Sin límites pendientes.");
}
function go(n,scroll=false){
  if(!inRange(n,s.preguntas))return;
  const before=h;current=+n;h=questions[current-1][0];
  if(follow&&h!==before){chosen=0;refresh()}else{drawQuestion();links()}
  if(scroll)$("questions").scrollIntoView({block:"start"});
}
function rowText(row){
  const [id,pid,ref,key]=row,e=events[id-1];
  if(!pid)return e.pregunta;
  if(!ref)return "¿Cuánto necesito para P"+pid+" con todo lo elegido?";
  const i=groups.findIndex(g=>g.id===key);
  return "En P"+ref+", ¿qué cambia si paso de "+choices[plans[ref-1].opciones[i]].nombre+" a "+choices[plans[pid-1].opciones[i]].nombre+"?";
}
function drawQuestion(){
  const e=events[h-1],q=questions[current-1],root=$("current");root.replaceChildren();
  $("period").value=h;$("time").value=h;
  $("counter").textContent="Pregunta "+fmt(current)+" / "+fmt(s.preguntas);
  $("prev").disabled=h===1;$("next").disabled=h===events.length;
  $("turn").value=current;
  const span=events[h]?.salto||0;
  const days=e.dias+Math.floor((current-e.turno)*span/(e.adicionales+1));
  const virtual=new Date(Date.parse(s.inicio+"T00:00:00Z")+days*86400000).toISOString().slice(0,10);
  $("topics").textContent="Reloj virtual · "+fmt(days)+" días desde el inicio ("+virtual+") · "+fmt(e.adicionales+1)+" pregunta"+(e.adicionales?"s":"")+" en este tema";
  $("scrub").value=current;
  add(root,"h2",rowText(q));
  if(q[1]){
    const p=plans[q[1]-1],other=plans[q[2]-1];
    add(root,"p","P"+p.plan+" · "+names(p));
    add(root,"p",money(p.total)+" con margen. "+(other?
      "Diferencia frente a P"+q[2]+" de "+(p.total>other.total?"+":"")+money(p.total-other.total)+". "+
      choices[p.opciones[groups.findIndex(g=>g.id===q[3])]].detalle:
      "Subtotal de "+money(p.subtotal)+" y reserva de "+money(p.total-p.subtotal)+"."),"answer");
    for(const candidate of [p,other].filter(Boolean)){
      const fail=problems(candidate),needs=pending(candidate);
      if(fail.length)add(root,"p","P"+candidate.plan+" queda fuera por "+titles(fail)+".","hint warn");
      else if(needs.length)add(root,"p","P"+candidate.plan+" requiere confirmar "+titles(needs)+".","minor");
    }
    const line=add(root,"div",undefined,"row");
    for(const candidate of [p,other].filter(Boolean))button(line,"Ver P"+candidate.plan,()=>openPlan(candidate.plan,true));
    button(line,"Volver al tema",()=>go(e.turno));
  }else{
    add(root,"p",e.reaccion);
    if(e.restriccion){
      add(root,"p",e.restriccion+" "+e.origen,"hint warn");
      const grid=add(root,"div",undefined,"cols");
      e.opciones.forEach((o,j)=>{
        const i=index.get(e.clave),v=j?"no":"si",active=states[i]===v;
        const col=add(grid,"div",undefined,"opt"+(active?" active":""));
        button(col,(active?"✓ ":"")+"Si es "+(j?"no":"sí"),()=>selectState(i,active?"?":v)).setAttribute("aria-pressed",active);
        add(col,"p",o.decision);add(col,"div",o.efecto,"minor");
      });
    }else add(root,"p",e.opciones[0].decision,"answer");
  }
  const hist=$("history");hist.replaceChildren();
  if(plans.length){
    const subtotal=level=>ordered.find(p=>p.requisitos.every(k=>f[k]?.valor!==false&&atTime(k,level)!=="no"));
    const prior=subtotal(h-1),now=subtotal(h);
    const display=p=>p?"P"+p.plan+" · "+money(p.total):"sin plan compatible";
    add(hist,"b","Al llegar a "+e.periodo+" · "+display(now));
    if(prior?.plan!==now?.plan)add(hist,"p","Antes de esta respuesta · "+display(prior));
    if(e.restriccion){
      const other=ordered.find(p=>!p.requisitos.includes(e.clave)&&p.requisitos.every(k=>f[k]?.valor!==false&&atTime(k,h-1)!=="no"));

      const yes=ordered.find(p=>p.requisitos.every(k=>f[k]?.valor!==false&&(k===e.clave||atTime(k,h-1)!=="no")));
      add(hist,"p","Si se confirma · "+display(yes)+"  /  Si falla · "+display(other));
    }
    add(hist,"span","Se mantienen filtros y descartes de partida. Los datos futuros siguen abiertos. ","minor");
    button(hist,"Ver este momento ↓",()=>{follow=true;chosen=0;refresh();$("results").scrollIntoView()},"link");
  }else{
    add(hist,"span","Preguntas y recomendaciones conservadas en esta conversación.");
  }
  const controls=add(root,"div",undefined,"row noPrint");controls.style.marginTop="14px";
  button(controls,"← Pregunta",()=>go(current-1)).disabled=current===1;
  button(controls,"Pregunta →",()=>go(current+1)).disabled=current===questions.length;
  if(e.adicionales)button(controls,"Comparaciones de este hito",()=>{ $("archive").open=true;$("query").value="";hits=questions.slice(e.turno,e.turno+e.adicionales);page=0;showList()});
}
function search(){
  const term=clean($("query").value).trim();
  hits=term?questions.filter(t=>{
    const e=events[t[0]-1];
    return clean([e.titulo,e.periodo,rowText(t),t[1]?"P"+t[1]+" "+names(plans[t[1]-1]):[e.reaccion,e.restriccion,...e.opciones.map(o=>o.decision)].join(" ")].join(" ")).includes(term)
  }):questions;
  page=0;showList();
}
function showList(){
  const list=$("listing");list.replaceChildren();
  for(const t of hits.slice(page,page+6)){
    const b=button(list,"",()=>go(t[4],true));
    add(b,"b",fmt(t[4])+" · "+events[t[0]-1].periodo+"  ");add(b,"span",rowText(t));
  }
  $("pages").textContent=(hits.length?fmt(page+1)+"–"+fmt(Math.min(page+6,hits.length)):"0")+" / "+fmt(hits.length);
  $("before").disabled=page===0;$("after").disabled=page+6>=hits.length;
}
function inputs(){
  const el=$("costs");el.replaceChildren();
  function field(name,v,fn,max=1e12){
    const input=add(add(el,"label",name),"input");input.type="number";input.min=0;input.max=max;input.value=v;
    input.onchange=()=>{if(!input.value||!input.validity.valid){input.value=v;return} v=+input.value;fn(v);recalc();refresh()};
  }
  field("Margen (%)",margin,x=>margin=x,100);
  for(const o of base)field(o.nombre,amount(o),x=>cost.set(o,x));
  for(const g of groups)for(const o of g.opcion)field(g.nombre+" · "+o.nombre,amount(o),x=>cost.set(o,x));
}
const filters=groups.map(g=>{
  const select=add(add($("filters"),"label",g.nombre),"select");add(select,"option","Cualquiera").value="";
  for(const o of g.opcion)add(select,"option",o.nombre).value=o.id;
  select.onchange=()=>{chosen=0;refresh()};return select;
});
function openPlan(id,scroll=false){
  if(!inRange(id,plans.length))return;
  chosen=+id;refresh();if(scroll)$("results").scrollIntoView();
}
function allowed(p){
  return !problems(p).length&&filters.every((el,i)=>!el.value||el.value===p.opciones[i]);
}
let ordered=[];
function rank(){
  const key=$("rank").value;
  const rating=p=>p.total-(c.unidad||1)*(p[key]||0);
  ordered=plans.filter(p=>filters.every((el,i)=>!el.value||el.value===p.opciones[i])).sort((a,b)=>rating(a)-rating(b)||a.total-b.total||a.plan-b.plan);
  filtered=ordered.filter(p=>!problems(p).length);
  $("past").setAttribute("aria-pressed",follow);$("end").setAttribute("aria-pressed",!follow);
  $("available").textContent=(follow?"Hasta "+events[h-1].periodo+" · ":"Todas las respuestas · ")+fmt(filtered.length)+" planes compatibles con los filtros y supuestos. Los «?» pueden requerir confirmación.";
  listPage=0;showOptions();
}
function showOptions(){
  const box=$("options");box.replaceChildren();
  for(const p of filtered.slice(listPage,listPage+5)){
    const b=button(box,"",()=>openPlan(p.plan,true));add(b,"b","P"+p.plan+" · "+money(p.total)+"  ");add(b,"span",names(p));
  }
  $("less").disabled=!listPage;$("more").disabled=listPage+5>=filtered.length;
  $("count").textContent=fmt(filtered.length?listPage+1:0)+"–"+fmt(Math.min(listPage+5,filtered.length))+" / "+fmt(filtered.length);
}
function selection(){return chosen?plans[chosen-1]:filtered[0]}
function changes(p){
  const box=$("neighbors");box.replaceChildren();
  if(!p)return;
  for(let i=0;i<groups.length;i++){
    const others=plans.filter(t=>t.plan!==p.plan&&t.opciones.every((v,j)=>j===i||v===p.opciones[j])&&
      !problems(t).length).sort((a,b)=>a.total-b.total);
    if(!others.length)continue;
    add(box,"b",groups[i].nombre+" · "+choices[p.opciones[i]].nombre);
    for(const other of others){
      const delta=other.total-p.total;
      const label=choices[other.opciones[i]].nombre+" · "+money(other.total)+" · "+
        (delta===0?"mismo coste":(delta<0?"ahorras ":"sumas ")+money(Math.abs(delta)));
      const row=button(box,label,()=>{filters[i].value="";openPlan(other.plan);$("diffs").scrollIntoView()});
      row.title="P"+other.plan;
      if(pending(other).length)add(row,"div","Por verificar · "+titles(pending(other)),"minor");
    }
  }
  if(!box.children.length)add(box,"p","Con estos supuestos, prueba cambiar más de una opción desde los filtros.");
}
function showPlan(){
  const p=selection(),box=$("chosen");box.replaceChildren();
  $("estimate").textContent=p?("P"+p.plan+" · "+money(p.total)+" "+(c.moneda||"")+(allowed(p)?"":" · Fuera de selección")):"Sin plan compatible";
  $("save").disabled=$("export").disabled=$("showDiffs").disabled=!p;
  $("diffs").hidden=!p;
  if($("diffs").open)changes(p);
  if(!p){
    add(box,"p","Ningún plan coincide. Revisa los filtros o amplía el catálogo antes de comprometer dinero. Un precio sin confirmar no sustituye una opción disponible.","hint warn");
    return;
  }
  add(box,"hr");
  const needs=pending(p),fail=problems(p),picked=allowed(p);
  const match=filtered[0]?.plan===p.plan;
  add(box,"div",(match?"Sugerencia":"Plan consultado")+" · P"+p.plan,"eyebrow");
  add(box,"div",money(p.total)+" "+(c.moneda||""),"big");
  add(box,"p","Subtotal "+money(p.subtotal)+" + "+margin+" % de margen ("+money(p.total-p.subtotal)+")."+(c.personas?" Por persona ≈ "+money(p.total/c.personas)+".":""),"note");
  if(!picked)add(box,"p",fail.length?"Incompatible con "+titles(fail)+".":"Queda fuera de los filtros actuales.","hint warn");
  if(needs.length)add(box,"p","Pendiente de comprobar · "+titles(needs)+".","hint");
  if(!match&&filtered.length){
    const alt=filtered[0],diff=p.total-alt.total;
    button(box,"Ver P"+alt.plan+" · "+(diff>0?"ahorra "+money(diff):diff<0?"suma "+money(-diff):"mismo precio"),()=>openPlan(alt.plan),"solid");
  }
  function line(item,label){
    const row=add(box,"div",undefined,"plan"),cell=add(row,"div");
    add(cell,"b",(label?label+" · ":"")+item.nombre);
    if(item.detalle)add(cell,"p",item.detalle);
    add(row,"span",money(amount(item)),"price");
  }
  for(const o of base)line(o);
  p.opciones.forEach((id,i)=>line(choices[id],groups[i].nombre));
  $("pid").value=p.plan;
  $("save").textContent=saved.includes(p.plan)?"★ Quitar de guardados":"☆ Guardar plan";
  const fallbacks=add(box,"details");add(fallbacks,"summary","¿Qué haría si falla algo de este plan?");
  for(const key of p.requisitos){
    const gate=events.find(e=>e.clave===key);
    if(!gate.restriccion)continue;
    const alt=filtered.find(t=>!t.requisitos.includes(key));
    add(fallbacks,"b",gate.titulo);add(fallbacks,"p",gate.opciones[1].decision);
    if(alt)button(fallbacks,"Alternativa P"+alt.plan+" · "+money(alt.total),()=>openPlan(alt.plan),"link");
    else add(fallbacks,"p","Sin alternativa con estos filtros.","minor");
  }
  if(fallbacks.children.length===1)add(fallbacks,"p","No hay otras condiciones específicas en el catálogo.");
}

function saveList(){
  $("saved").replaceChildren();
  $("storage").textContent=(storage?"Favoritos guardados en este navegador.":"Favoritos de esta sesión.")+" Se guarda el número de plan. Descarga el detalle para conservar también importes y supuestos.";
  for(const id of saved)if(inRange(id,plans.length))button($("saved"),"P"+id+" · "+money(plans[id-1].total),()=>openPlan(id,true));
}
function download(){
  const p=selection();if(!p)return;
  const lines=["# "+s.meta,"",s.caso_fijo,"",s.corrida+" · P"+p.plan+" · "+money(p.total)+" "+(c.moneda||""),
    "Subtotal "+money(p.subtotal)+" · margen "+margin+" %","Perfil · "+$("rank").value+" · "+(follow?"Hasta "+events[h-1].periodo:"Horizonte completo"),allowed(p)?"Condicional según los supuestos.":"Fuera de los filtros o supuestos. Revisar antes de elegir.",""];
  for(const o of base)lines.push("- "+o.nombre+" · "+money(amount(o)));
  p.opciones.forEach((k,i)=>lines.push("- "+groups[i].nombre+" — "+choices[k].nombre+" · "+money(amount(choices[k]))+" · "+choices[k].detalle));
  lines.push("","## Respuestas hipotéticas y recomendaciones","","Hito consultado · "+events[h-1].periodo+" · pregunta "+current+" · "+(follow?"Solo respuestas hasta ese hito":"Todas las respuestas"),"",rowText(questions[current-1]),"");
  for(const e of events){
    lines.push("### "+e.periodo+" · "+e.pregunta,"",e.reaccion);
    if(e.restriccion)lines.push(e.restriccion,e.origen,"Supuesto · "+({si:"Sí",no:"No","?":"Sin decidir"})[answer(e.clave)]);
    for(const o of e.opciones)lines.push("- "+o.accion+" — "+o.decision+(e.restriccion?" "+o.efecto:""));
    lines.push("");
  }
  lines.push("## Referencias originales","",c.contexto||"");
  for(const src of c.fuente||[])lines.push("- ["+src.nombre+"]("+src.url+")");
  const url=URL.createObjectURL(new Blob([lines.join("\n")],{type:"text/markdown;charset=utf-8"}));
  const a=add(document.body,"a");a.href=url;a.download="Yggdrasil-"+s.corrida+"-P"+p.plan+".md";a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function links(){
  const id=idWorld(),live=location.protocol==="http:" && location.hostname==="127.0.0.1" && location.pathname==="/"+s.corrida+"/consultas.html";
  const dest=live?"/"+s.corrida:"arbol.html";
  $("map").href=dest+"#u="+id+"&h="+h+"&vista=arbol&modo=4d";
  $("map").textContent=states.includes("?")?"Árbol 4D · ? como sí":"Árbol 4D · U"+fmt(id);
  const trip=$("viaje");
  if(trip){
    const sel=gates.map(g=>answer(g.clave)==="no"?"0":answer(g.clave)==="si"?"1":"x").join("");
    const args=new URLSearchParams({h,sel});
    if(chosen)args.set("p",chosen);
    const back=params.get("desde")==="viaje"&&params.get("sel")===sel&&chosen===+params.get("p");
    trip.textContent=back?"Volver a mi viaje →":"Mi viaje →";
    trip.href=back?"viaje.html":"viaje.html#"+args;
  }
  $("report").href=live?"/"+s.corrida+"/reporte.html":"reporte.html";
}
function refresh(){drawGates();rank();drawQuestion();showPlan();saveList();links()}
$("past").onclick=()=>{follow=true;chosen=0;refresh()};
$("end").onclick=()=>{follow=false;chosen=0;refresh()};
$("showDetails").onclick=()=>$("chosen").scrollIntoView();
$("showDiffs").onclick=()=>{$("diffs").open=true;changes(selection());$("diffs").scrollIntoView()};
$("diffs").ontoggle=()=>{if($("diffs").open)changes(selection())};
$("showLimits").onclick=()=>$("limits").scrollIntoView();
$("title").textContent=s.meta;$("fixed").textContent=s.caso_fijo;
$("context").textContent=c.contexto||"";$("method").textContent=s.metodo+" Cálculo local · "+s.segundos_calculo+" s.";
$("criteria").textContent="Ahorro ordena por coste. Equilibrio y comodidad descuentan "+money(c.unidad||1)+" por punto de utilidad solo al ordenar. Los puntos son supuestos. Cada plan usa una opción por grupo. Los precios efectivos están arriba y no incluyen ese descuento. "+(c.criterio||"");
for(const src of c.fuente||[]){const a=add(add($("links"),"p"),"a",src.nombre);a.href=src.url;a.target="_blank";a.rel="noopener noreferrer"}
for(const [x,label] of [[events.at(-1).periodo,"Horizonte virtual"],[fmt(s.preguntas),"Preguntas"],[fmt(s.universos),"Universos"],[fmt(s.planes),"Planes distintos"]]){
  const cell=add($("stats"),"div");add(cell,"b",x);add(cell,"small",label);
}
for(const e of events)add($("period"),"option",e.periodo+" · "+e.titulo+" · "+fmt(e.adicionales+1)).value=e.id;
$("scrub").max=questions.length;
$("scrub").oninput=ev=>go(+ev.target.value);
$("firstTurn").onclick=()=>go(1);$("lastTurn").onclick=()=>go(questions.length);
$("time").max=events.length;$("time").oninput=$("period").onchange=ev=>go(events[+ev.target.value-1].turno);
$("prev").onclick=()=>go(events[h-2].turno);$("next").onclick=()=>go(events[h].turno);
$("goto").onclick=()=>go($("turn").value,true);$("turn").max=s.preguntas;
$("turn").onkeydown=e=>{if(e.key==="Enter")$("goto").click()};
$("query").oninput=search;$("before").onclick=()=>{page-=6;showList()};$("after").onclick=()=>{page+=6;showList()};
$("archiveLabel").textContent="Buscar en las "+fmt(s.preguntas)+" preguntas";
$("less").onclick=()=>{listPage-=5;showOptions()};$("more").onclick=()=>{listPage+=5;showOptions()};
$("initial").onclick=()=>{states.splice(0,states.length,...defaults);chosen=0;refresh()};
$("clear").onclick=()=>{states.fill("?");chosen=0;refresh()};
$("yes").onclick=()=>{states.fill("si");chosen=0;refresh()};
$("no").onclick=()=>{states.fill("no");chosen=0;refresh()};
$("rank").onchange=$("best").onclick=()=>{chosen=0;refresh()};
$("resetFilters").onclick=()=>{for(const el of filters)el.value="";chosen=0;refresh()};
$("restore").onclick=()=>{cost.clear();margin=c.margen??0;inputs();recalc();refresh()};
$("pid").max=plans.length;$("universe").max=s.universos;
$("openPlan").onclick=()=>openPlan($("pid").value,true);
$("openWorld").onclick=()=>{if(inRange($("universe").value,s.universos)){setWorld(+$("universe").value);chosen=0;refresh()}};
$("save").onclick=()=>{
  const id=selection().plan;saved=saved.includes(id)?saved.filter(x=>x!==id):[...saved,id];
  try{localStorage.setItem(storeKey,JSON.stringify(saved))}catch{storage=false}
  showPlan();saveList();
};
$("export").onclick=download;
const selectedGates=params.get("sel");
if(selectedGates&&selectedGates.length===states.length&&/^[01x]+$/.test(selectedGates)){
  [...selectedGates].forEach((v,j)=>states[j]=v==="0"?"no":v==="1"?"si":"?");
}else if(inRange(params.get("u"),s.universos))setWorld(+params.get("u"));
if(!plans.length){$("quick").hidden=true;$("quick").style.display="none";$("results").hidden=true;$("saved").closest("section").hidden=true;$("planes").style.display="block"}
inputs();search();refresh();
