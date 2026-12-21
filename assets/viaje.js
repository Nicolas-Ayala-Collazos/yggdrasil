(()=>{
"use strict";
const $=id=>document.getElementById(id);
const {c,s,f,p,w,model,dim,evidencia}=JSON.parse($("data").textContent), v=c.viaje;
const groups=c.grupo, opts=groups.flatMap(g=>g.opcion), gid=k=>groups.findIndex(g=>g.id===k);
const keys=s.claves, size=2**keys.length, num=x=>x.toLocaleString('es-CO'), money=x=>'$'+num(x), diff=x=>x===0?'Mismo total':(x>0?'+':'−')+money(Math.abs(x));
const bit=k=>keys.includes(k)?2**(keys.length-1-keys.indexOf(k)):0;
const options=Object.fromEntries(opts.map((o,i)=>[o.id,i]));
const title=i=>v.etiquetas?.[opts[i].id]||opts[i].nombre;
const question=k=>c.consulta.find(q=>q.clave===k);
const hito=q=>c.consulta.indexOf(q)+1;
const bday=d=>new Date(d.fecha+'T12:00:00Z').toLocaleDateString('es-CO',{timeZone:'UTC',weekday:'short',day:'numeric',month:'short'}).replaceAll('.','');
const cap=x=>x[0].toUpperCase()+x.slice(1);
const labels=['Mejor precio','Para ustedes','Experiencia'], pool=p.map(([a,m,e],i)=>({a,m,e,id:i+1}));
const tagList=v.interes.map(x=>x.nombre);
const initial=()=>({mode:1,gate:keys.map(k=>s.descartar.includes(k)?'0':'x'),locks:{},tags:v.interes.filter(t=>t.activo).map(t=>t.nombre),limit:0,amounts:{},margin:c.margen??0});
/* guia */
const guide=v.guia?createTravelGuide(v.guia):null;
const memory='Ygg:viaje:'+s.corrida, clone=x=>JSON.parse(JSON.stringify(x));
let state=initial(), saved=[], prev=null, historyOK=true, top=[], plan, routes=[],openCount=0,coverage=0;
let feasible=0, universe=0,weights=[];
const url=new URLSearchParams(location.hash.slice(1));
function add(el,tag,msg='',cls=''){const t=document.createElement(tag);t.textContent=msg;if(cls)t.className=cls;el.append(t);return t}
function btn(el,name,fn,cls=''){const t=add(el,'button',name,cls);t.type='button';t.onclick=fn;return t}
function link(el,name,href,cls=''){const t=add(el,'a',name,cls);t.href=href;return t}
function toggle(t,on){t.setAttribute('aria-pressed',String(on));return t}
function icon(el,k,n=21){
 const paths={plane:'M3 15 20 5q2-1 1 2l-6 13-3-7-9 2Z M12 13l8-7 M2 20h7',return:'M2 20h20 M2 7l3-1 4 4 6 1-3-8 3 1 5 9q3 2 0 3L7 13Z',mask:'M2 10q0-3 3-3h12q3 0 3 3v4q0 2-2 2h-3l-4-3-4 3H4q-2 0-2-2Z M22 3v14q0 4-5 4h-5v-2 M5 11l2-1 M14 11l2-1',sun:'M6 14a6 6 0 1 1 12 0 M2 16q3-2 6 0t6 0t7 0 M3 20q3-2 6 0t6 0t6 0 M12 2V1 M4 5 3 4 M20 5l1-1',price:'M3 3h9l10 10-9 9L3 12Z M8 7a1 1 0 1 0 .01 2A1 1 0 1 0 8 7',spark:'M10 3q0 8 8 9-8 1-8 9-1-8-8-9Q9 11 10 3ZM19 2v6M16 5h6',star:'m12 2 3 7 7 .6-5.5 5 1.5 7-6-3.8L6 21.6l1.5-7-5.5-5L9 9Z',save:'M6 3h12v18l-6-4-6 4Z',download:'M12 3v12M7 10l5 5 5-5M3 16v5h18v-5',lock:'M6 11h12v10H6z M8 11V8a4 4 0 0 1 8 0v3',plus:'M12 4v16 M4 12h16'};
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');for(const [a,b] of Object.entries({viewBox:'0 0 24 24',width:n,height:n,fill:'none',stroke:'currentColor','stroke-width':1.7,'stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':true}))svg.setAttribute(a,b);
 const shape=document.createElementNS(svg.namespaceURI,'path');shape.setAttribute('d',paths[k]||paths.sun);svg.append(shape);el.prepend(svg);
}
function store(){
 try{localStorage.setItem(memory,JSON.stringify({state,saved}))}catch{historyOK=false}
}
function fromURL(){
 const u=Number(url.get('u')),sel=url.get('sel');
 if(v.ejemplo&&url.has('ejemplo')){
  const ex=url.get('ejemplo'), group=gid('dia_2');
  if(ex==='si'||ex==='no')state.gate[keys.indexOf('buceo')]=ex==='si'?'1':'0';
  if(ex==='uno'||ex==='libre')state.locks[group]=options[ex==='uno'?'uno':'libre_s'];
 }
 if(sel&&sel.length===keys.length&&/^[x01]+$/.test(sel))state.gate=[...sel];
 if(Number.isInteger(u)&&u>=1&&u<=size)state.gate=keys.map(k=>(u-1)&bit(k)?'0':'1');
 const fixed=pool[Number(url.get('p'))-1];
 if(fixed&&fixed.m>=0)state.locks=Object.fromEntries(fixed.a.map((idx,g)=>[g,idx]));
}
try{
 const old=JSON.parse(localStorage.getItem(memory)||(v.guia?.anterior&&localStorage.getItem('Ygg:viaje:'+v.guia.anterior))||'null');
 if(old&&Array.isArray(old.saved)&&old.state?.gate?.length===keys.length){saved=old.saved;if(!["sel","u","p","ejemplo"].some(k=>url.has(k)))state=old.state}
}catch{historyOK=false}
fromURL();
const amount=i=>state.amounts[i]??opts[i].importe;
const common=()=>c.base.reduce((n,b,i)=>n+(state.amounts['b'+i]??b.importe),0);
const total=x=>Math.floor((x*(100+state.margin)+50)/100);
const match=(r,locks)=>Object.entries(locks).every(([g,i])=>r.a[g]===i);
const gate=k=>k in f?(f[k].valor?'1':'0'):state.gate[keys.indexOf(k)];
const conflicts=r=>r.m<0||state.gate.some((val,j)=>val==='0'&&(r.m&bit(keys[j])));
const pending=r=>keys.filter(k=>(r.m&bit(k))&&gate(k)==='x');
function better(a,b,mode){
 if(!b)return true;
 const delta=mode===0?b.total-a.total||a.e-b.e:mode===2?a.e-b.e:a.rating-b.rating;
 return (delta||b.total-a.total||b.id-a.id)>0;
}
function worldCounts(rows){
 // A plan that needs mask M works for every superset of M. Union by subset DP.
 const ok=new Uint8Array(size);
 for(const row of rows)ok[row.m]=1;
 for(let b=1;b<size;b*=2)for(let i=0;i<size;i+=2*b)for(let j=i;j<i+b;j++)ok[j+b]|=ok[j];
 const yes=keys.reduce((m,k)=>gate(k)==='1'?m|bit(k):m,0);
 const no=keys.reduce((m,k)=>gate(k)==='0'?m|bit(k):m,0);
 let n=0;
 for(let m=0;m<size;m++)if((m&yes)===yes&&!(m&no))n+=ok[m];
 return n;
}
function evaluate(){
 guide?.reset();
 weights=opts.map(o=>Math.max(0,...state.tags.map(t=>w[t]?.[o.id]||0)));
 const fixed=common(),costs=opts.map((_,i)=>amount(i));
 const locks=Object.entries(state.locks);
 const no=keys.reduce((m,k)=>gate(k)==='0'?m|bit(k):m,0);
 top=[null,null,null];routes=[];
 for(const r of pool){
  r.sub=fixed;r.b=0;
  for(const i of r.a){r.sub+=costs[i];r.b+=weights[i]}
  if(guide){r.menu=guide.cost(r);r.sub+=r.menu.extra}
  r.total=total(r.sub);r.rating=(r.e+r.b)*c.unidad-100*r.total;
  if(r.m<0||(r.m&no)||(state.limit&&r.total>state.limit)||!locks.every(([g,i])=>r.a[g]===i))continue;
  routes.push(r);
  for(let j=0;j<3;j++)if(better(r,top[j],j))top[j]=r;
 }
 plan=top[state.mode];openCount=2**state.gate.filter(x=>x==='x').length;
 feasible=worldCounts(routes);
 universe=1+no;
 coverage=plan?openCount/2**pending(plan).length:0;
}
function pick(locks,exclude=0){
 let best=null;
 for(const r of pool){
  if(conflicts(r)||r.m&exclude||(state.limit&&r.total>state.limit)||!match(r,locks))continue;
  if(better(r,best,state.mode))best=r;
 }
 return best;
}
const sheet=$('sheet'), modal=$('modal');
function dialog(name){
 $('modalTitle').textContent=name;sheet.replaceChildren();
 if(!modal.open)modal.showModal();
 modal.scrollTop=0;return sheet;
}
$('close').onclick=()=>modal.close();
modal.addEventListener('click',e=>{if(e.target===modal){const b=modal.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)modal.close()}});
function change(fn,note='',close=true){
 prev=clone(state);const old=plan?.total;
 const before=plan?plan.a.map(i=>[i,amount(i)]):[];
 const fees=plan?plan.total-plan.sub:0,base=common(),over=plan?.menu?.extra||0;
 fn();if(close)modal.close();draw();store();
 if(location.hash)try{history.replaceState(null,'',location.pathname+location.search)}catch{}
 const a=$('message');a.replaceChildren();a.hidden=false;
 add(a,'span',note.replace(/\.$/,'')+(old!==undefined&&plan?' · '+diff(plan.total-old)+' para dos. ':' '));
 btn(a,'Deshacer',()=>{state=prev;prev=null;draw();store();a.hidden=true},'link');
 if(plan&&before.length){
  const changes=[];
  if(common()!==base)changes.push(['Gastos de base',common()-base]);
  plan.a.forEach((i,g)=>{
   const [j,price]=before[g];
   if(i!==j||price!==amount(i))changes.push([groups[g].nombre+' · '+title(i),amount(i)-price]);
  });
  if(plan.menu&&plan.menu.extra!==over)changes.push(['Exceso sobre comidas y cena',plan.menu.extra-over]);
  if(plan.total-plan.sub!==fees)changes.push(['Margen de reserva',plan.total-plan.sub-fees]);
  if(changes.length){
   const list=add(a,'details');list.open=changes.length<=3;
   add(list,'summary','Qué cambió en la ruta');
   for(const [key,cost] of changes){
    const line=add(list,'div','','pair');add(line,'span',key);add(line,'b',cost?diff(cost):'Sin diferencia')
   }
  }
 }
 if(a.getBoundingClientRect().top<0)a.scrollIntoView({block:'start'});
}
function errorMsg(msg){
 const t=add(sheet,'p',msg,'warn');t.scrollIntoView({block:'nearest'})
}
function labelTag(t){return /^Q\d+$/.test(t)?c.consulta[+t.slice(1)-1].titulo:t}
function setTag(t){
 const selected=state.tags.includes(t);
 change(()=>{state.mode=1;state.tags=selected?state.tags.filter(k=>k!==t):[...state.tags,t]},(selected?'Se quitó ':'Se priorizó ')+labelTag(t)+'.')
}
function gatesText(a){return a.map(k=>question(k).titulo).join(' · ')}
function showDialogForGroup(g){
 const group=groups[g],ix=plan?.a[g];dialog(group.nombre);
 add(sheet,'p','Elijan una opción para fijarla. El resto de la ruta se ajusta sin mover lo que ya fijaron.','muted');
 if(g in state.locks)btn(sheet,'Dejar esta elección libre',()=>change(()=>delete state.locks[g],'Elección liberada.'),'ghost');
 for(const o of group.opcion){
  const i=options[o.id],yes=i===ix,locked=state.locks[g]===i;
  const item=add(sheet,'div','',yes?'box on':'box'),line=add(item,'div','','pair');
  add(line,'b',title(i));add(line,'strong',money(amount(i)));
  add(item,'p',o.detalle,'mini');
  guide?.option(item,i);
  const best=pick({...state.locks,[g]:i}), blocked=(o.requiere||[]).filter(k=>gate(k)==='0');
  if(best){
   const alt=plan?best.a.map((x,j)=>x!==plan.a[j]&&j!==g?title(x):'').filter(Boolean):[];
   add(item,'div',money(best.total)+' en total'+(plan?' · '+diff(best.total-plan.total):''),'delta');
   if(alt.length)add(item,'p','También cambia · '+alt.join(' / '),'mini');
   if(pending(best).length)add(item,'p',pending(best).length+' comprobaciones pendientes en la ruta.','mini');
   const line=add(item,'div','','actions');
   if(locked)add(line,'span','Elección fijada','locked');
   else btn(line,yes?'Fijar esta elección':'Elegir y fijar',()=>change(()=>state.locks[g]=i,'Se fijó '+title(i)+'.'),'btn');
   if(o.requiere?.length)btn(line,'Ver requisitos',()=>assumptions(o.requiere),'link');
  }else{
   add(item,'p',blocked.length?'Descartado por · '+gatesText(blocked):'No encaja con las otras decisiones o el tope.','warn');
   if(blocked.length)btn(item,'Revisar supuestos',()=>assumptions(blocked),'link');
   else if(Object.keys(state.locks).length)btn(item,'Revisar decisiones fijas',pinDialog,'link');
  }
 }
}
function pinDialog(){
 dialog('Decisiones fijas');
 for(const [g,i] of Object.entries(state.locks)){
  const r=add(sheet,'div','','basic');add(r,'span',title(i));btn(r,'Liberar',()=>change(()=>delete state.locks[g],'Elección liberada.'),'link')
 }
 btn(sheet,'Liberar todas',()=>change(()=>state.locks={},"Ruta flexible."),'ghost');
}
function assumptions(subset){
 dialog('Supuestos del viaje');
 add(sheet,'p','«Quizá» mantiene las dos ramas. Un sí aquí es una hipótesis. Ningún botón confirma una reserva, una tarifa ni la aptitud para bucear.','muted');
 const choices=state.gate.slice();
 const toolbar=add(sheet,'div','','actions');
 const boxes=[];
 const apply=()=>change(()=>state.gate=choices.slice(),'Se actualizaron los supuestos.');
 for(const key of subset||c.consulta.filter(q=>q.clave).map(q=>q.clave)){
  const q=question(key),i=keys.indexOf(key),b=add(sheet,'div','','box');
  add(b,'span','Pregunta '+hito(q),'tag');add(b,'h4',q.pregunta);
  add(b,'p',q.respuesta,'mini');
  if(i<0){add(b,'p','Dato registrado · '+(f[key]?.valor?'Sí':'No'));continue}
  const line=add(b,'div','','toggle'),desc=add(b,'p','','mini');
  const ref=()=>{line.replaceChildren();for(const [x,label] of [['x','Quizá'],['1','Sí'],['0','No']])toggle(btn(line,label,()=>{choices[i]=x;ref();refresh()}),choices[i]===x);
    desc.textContent=choices[i]==='x'?q.comprobar:q[choices[i]==='1'?'si':'no']};
  boxes.push(ref);ref();
 }
 function refresh(){toolbar.firstChild.textContent='Aplicar · '+num(2**choices.filter(x=>x==='x').length)+' universos'}
 btn(toolbar,'Aplicar',apply,'btn');refresh();
 if(!subset){
  btn(toolbar,'Abrir todo',()=>{choices.fill('x');boxes.forEach(fn=>fn());refresh()},'ghost');
  const form=add(sheet,'form','','box');const input=field(form,'Ir a un universo concreto · 1 a '+num(size),'',1,size);
  const go=add(form,'button','Abrir universo','ghost');go.type='submit';input.required=true;
  form.onsubmit=e=>{e.preventDefault();change(()=>state.gate=keys.map(k=>((+input.value-1)&bit(k))?'0':'1'),'Universo U'+input.value+'.')};
 }
 btn(sheet,'Aplicar supuestos',apply,'btn');
}
function field(root,label,value,min,max){
 const x=add(root,'label',label);const t=add(x,'input');t.type='number';t.step='1';t.min=min;t.max=max;t.value=value;
 return t;
}
function budgetEditor(){
 dialog('Precios para dos · COP');const form=add(sheet,'form');
 add(form,'p','La cifra de cada opción cubre a quienes participan. Escribe pesos enteros sin separadores. Los cambios solo afectan a esta simulación.','muted');
 const cap=field(form,'Tope del viaje con margen · vacío para quitarlo',state.limit||'',0,1e12);
 const margin=field(form,'Margen de reserva (%)',state.margin,0,100);margin.required=true;
 const fields=[];
 const cost=(parent,t,k,val)=>{const a=field(parent,t,state.amounts[k]??val,0,1e12);a.required=true;fields.push([k,a,val])};
 c.base.forEach((b,i)=>cost(form,b.nombre,'b'+i,b.importe));
 const controls=add(form,'div','','actions');
 add(controls,'button','Recalcular','btn').type='submit';
 btn(controls,'Usar precios iniciales',()=>change(()=>{state.amounts={};state.limit=0;state.margin=c.margen;state.foodPrices={};delete state.water},'Precios restablecidos.'),'link');
 for(const group of groups){
  const d=add(form,'details');add(d,'summary',group.nombre);
  for(const o of group.opcion)cost(d,title(options[o.id]),options[o.id],o.importe)
 }
 form.addEventListener('invalid',e=>{const d=e.target.closest('details');if(d)d.open=true},true);
 form.onsubmit=e=>{e.preventDefault();change(()=>{state.limit=+cap.value;state.margin=+margin.value;state.amounts=Object.fromEntries(fields.filter(([k,a,x])=>+a.value!==x).map(([k,a])=>[k,+a.value]))},'Presupuesto actualizado.')};
 add(form,'button','Aplicar precios','btn').type='submit'
}
function conversation(focus){
 dialog('De la conversación al viaje');
 add(sheet,'p','Resumen de su conversación · '+v.consulta);
 add(sheet,'p','Los '+s.eventos+' temas son preguntas simuladas. Elijan una prioridad para recalcular la ruta o abran una pregunta para revisar sus supuestos.','muted');
 const bar=add(sheet,'div','','actions');
 for(const name of tagList)toggle(btn(bar,(state.tags.includes(name)?'✓ ':'+ ')+name,()=>setTag(name),'pill'),state.tags.includes(name));
 const find=add(sheet,'input');find.placeholder='Buscar entre los '+s.eventos+' temas';find.setAttribute('aria-label',find.placeholder);
 const list=add(sheet,'div');
 const clean=x=>x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
 function display(){
  list.replaceChildren();
  const qs=c.consulta.filter(q=>clean(q.pregunta+' '+q.respuesta+' '+q.titulo).includes(clean(find.value)));
  if(!qs.length)add(list,'p','Prueba con una palabra como «hotel», «vuelo» o «buceo».');
  for(const q of qs){
   const n=hito(q),d=add(list,'details');d.open=n===focus;
   add(d,'summary',n+' · '+q.titulo);
   add(d,'b',q.pregunta);add(d,'p',q.respuesta,'mini');
   if(q.comprobar)add(d,'p',q.comprobar,'warn');
   const line=add(d,'div','','actions');
   if(q.clave)btn(line,'Cambiar supuesto',()=>assumptions([q.clave]),'ghost');
   if(w['Q'+n])btn(line,state.tags.includes('Q'+n)?'Quitar prioridad':'Priorizar este tema',()=>setTag('Q'+n),'link');
   if(q.revisar&&gid(q.revisar)>=0)btn(line,'Elegir una opción',()=>showDialogForGroup(gid(q.revisar)),'link');
   link(line,'Cuaderno ↗','consultas.html#h='+n,'textlink');
  }
 }
 find.oninput=display;display();
 if(focus)list.querySelector('details[open]')?.scrollIntoView({block:'center'})
}
function explain(){
 dialog('Cómo se elige el camino');
 add(sheet,'p','Primero se descartan los planes incompatibles con los supuestos, las decisiones fijas y el tope. Se vuelve a elegir entre los planes completos restantes cada vez que hacen un cambio.');
 add(sheet,'h3','Mejor precio');add(sheet,'p','Menor total con margen. Si hay empate, se elige la experiencia con mayor puntuación y después el identificador menor.');
 add(sheet,'h3','Experiencia');add(sheet,'p','El índice suma el 80 % de los puntos de equilibrio y el 20 % de comodidad del catálogo. Gana el índice más alto. Es una valoración del ejemplo, no una calificación de viajeros.');
 add(sheet,'h3','Para ustedes');add(sheet,'p','El modelo local '+model+' convirtió su consulta, los temas y las actividades en embeddings de '+dim+' dimensiones. Comparamos los vectores por similitud coseno dentro de cada grupo. Para un interés usamos 75 % de su descripción y 25 % de la consulta inicial. Una pregunta priorizada usa directamente su vector.');
 add(sheet,'p','La mejor coincidencia con sus prioridades aporta hasta 14 puntos por grupo. Se resta el valor mínimo del grupo y se divide por el rango, con un mínimo de 0,085. No se acumulan puntos por repetir intereses.');
 add(sheet,'p','Ordenamos por experiencia más afinidad, valorando cada punto en '+money(c.unidad)+' COP, y restamos el costo total. Es un criterio de ordenación editable mediante las prioridades y el tope. Los puntos nunca cambian el precio. Los empates se resuelven por menor costo y luego por número de plan.');
 if(plan){
  const b=add(sheet,'div','','box on');add(b,'b','P'+plan.id+' · '+num(plan.e/100)+' puntos de experiencia + '+num(plan.b/100)+' de afinidad');
  for(const i of plan.a)if(weights[i])add(b,'p',title(i)+' · +'+num(weights[i]/100)+' por '+labelTag(state.tags.find(k=>w[k]?.[opts[i].id]===weights[i])),'mini');
 }
 add(sheet,'p','La cobertura cuenta combinaciones de respuestas. No representa una probabilidad de éxito ni reemplaza ninguna verificación personal.','warn');
}
function drawDays(){
 const box=$('days'),commonBox=$('common');box.replaceChildren();commonBox.replaceChildren();
 const nFixed=Object.keys(state.locks).length;
 $('clearPins').textContent=nFixed?(nFixed===1?'1 fija':nFixed+' fijas')+' · Revisar':'';
 $('clearPins').onclick=pinDialog;$('clearPins').hidden=!Object.keys(state.locks).length;
 if(!plan)return;
 function segment(t,k,slot){
  const g=gid(k),i=plan.a[g],x=btn(t,'',()=>showDialogForGroup(g),'act');
  const info=guide?.dinner(g,v.dia.findIndex(d=>d.grupos.includes(k)));
  add(x,'span',slot,'time');add(x,'b',info?.label||title(i));
  add(x,'span',info?.value||(amount(i)?money(amount(i)):'Sin costo adicional'),'value');
  if(g in state.locks)add(x,'span','✓ Elección fija','locked');
 }
 for(const [n,day] of v.dia.entries()){
  const d=add(box,'section','','day'),head=add(d,'div','','daytop');
  add(head,'span',n+1,'circle');add(head,'span',cap(bday(day)));
  const card=add(d,'div','','card');
  icon(add(card,'div','','cardIcon'),day.icono,25);
  day.grupos.forEach((k,j)=>segment(card,k,day.franjas[j]));
  guide?.day(card,n);
  btn(card,'Ver día y cambiar →',()=>dayDialog(n),'link change');
 }
 for(const k of v.generales){
  const g=gid(k),i=plan.a[g],b=btn(commonBox,'',()=>showDialogForGroup(g),'basic');
  const col=add(b,'span');add(col,'span',groups[g].nombre+(g in state.locks?' · Fijo':''),'muted');add(col,'b',title(i));
  add(b,'strong',money(amount(i))+'  ›')
 }
}
function dayDialog(n){
 const day=v.dia[n];dialog(cap(bday(day))+' · '+day.titulo);add(sheet,'p',day.nota,'muted');
 const links=new Set();
 for(const [j,k] of day.grupos.entries()){
  const g=gid(k),i=plan.a[g],o=opts[i],b=add(sheet,'div','','box');
  const info=guide?.dinner(g,n);
  add(b,'span',day.franjas[j],'tag');add(b,'h3',info?.label||title(i));add(b,'b',info?.value||money(amount(i))+' COP');
  add(b,'p',o.detalle);
  const line=add(b,'div','','actions');btn(line,'Comparar opciones',()=>showDialogForGroup(g),'btn');
  btn(line,g in state.locks?'Liberar esta elección':'Fijar esta elección',()=>{
   const pin=g in state.locks;change(()=>{if(pin)delete state.locks[g];else state.locks[g]=i},pin?'Se liberó la decisión.':'Se fijó '+title(i)+'.')
  },'ghost');
  for(const key of o.requiere||[])links.add(key);
  const q=c.consulta.find(q=>q.revisar===k);
  if(q)btn(line,'Ver conversación',()=>conversation(hito(q)),'link')
 }
 guide?.day(sheet,n,true);
 for(const key of links){
  const q=question(key),b=add(sheet,'div','','box');
  add(b,'b',q.pregunta);add(b,'p',q.comprobar,'mini');
  btn(b,'Si cambia esta respuesta →',()=>assumptions([key]),'link')
 }
}
function budget(){
 const b=$('budget');b.replaceChildren();if(!plan)return;
 add(b,'h3','Estimado para '+c.personas+' · '+c.moneda);
 add(b,'div',money(plan.total),'amount');add(b,'span',money(Math.round(plan.total/c.personas))+' por persona · sin vuelos','mini');
 add(b,'hr');
 function line(k,val){const r=add(b,'div','','pair');add(r,'span',k);add(r,'b',money(val))}
 c.base.forEach((o,j)=>line(o.nombre,state.amounts['b'+j]??o.importe));
 for(const key of v.generales){const g=gid(key);line(groups[g].nombre,amount(plan.a[g]))}
 line('Actividades y extras',v.dia.flatMap(d=>d.grupos).reduce((a,k)=>a+amount(plan.a[gid(k)]),0));
 if(plan.menu?.extra)line('Exceso de comidas',plan.menu.extra);
 line('Margen del '+state.margin+' %',plan.total-plan.sub);
 if(state.limit)line('Disponible del tope',state.limit-plan.total);
 const save=btn(b,saved.some(r=>r.id===plan.id&&r.total===plan.total)?'Guardar otra versión':'Guardar esta ruta',savePlan,'btn');icon(save,'save',18);
 btn(b,'Editar precios y tope',budgetEditor,'link');
}
function savePlan(){
 const newSave={id:plan.id,total:plan.total,when:new Date().toLocaleString("es-CO"),state:clone(state)};
 if(!saved.some(x=>JSON.stringify(x.state)===JSON.stringify(state)))saved.unshift(newSave);
 store();savedDialog();$('saved').textContent='Guardados ('+saved.length+')';
}
function savedDialog(){
 dialog('Rutas guardadas');
 add(sheet,'p',historyOK?'Se guardan en este navegador. Descarguen una copia para conservarla fuera de aquí.':'El navegador no permite almacenamiento local. Descarguen el plan para conservarlo.','muted');
 if(!saved.length)add(sheet,'p','Elijan «Guardar esta ruta» para comparar decisiones y recuperar sus supuestos.','box');
 saved.forEach((r,j)=>{
  const b=add(sheet,'div','','box'),a=pool[r.id-1];
  add(b,'span',labels[r.state.mode]+' · P'+r.id+' · '+r.when,'tag');
  add(b,'h3',money(r.total)+(plan?' · '+diff(r.total-plan.total):''));
  add(b,'p',a.a.map(i=>title(i)).join(' / '),'mini');
  const line=add(b,'div','','actions');btn(line,'Recuperar ruta',()=>change(()=>state=clone(r.state),'Ruta recuperada.'),'btn');
  btn(line,'Quitar de guardados',()=>{saved.splice(j,1);store();savedDialog();draw()},'link')
 })
}
function preferenceSummary(){
 if(!state.tags.length)return 'Se comparan los puntos de experiencia y el precio de cada ruta.';
 const feasible=new Set(routes.flatMap(r=>r.a));
 const facts=[];
 for(const tag of state.tags){
  const row=w[tag]||{}, best=Math.max(0,...Object.values(row));
  if(!best)continue;
  const preferred=opts.map((o,i)=>row[o.id]===best?i:-1).filter(i=>i>=0);
  const picked=preferred.find(i=>plan.a.includes(i));
  if(picked!==undefined){
   facts.push('«'+title(picked)+'» coincide con la prioridad «'+labelTag(tag)+'».');
   continue;
  }
  const wanted=preferred.find(i=>feasible.has(i))??preferred[0];
  const group=groups.findIndex(g=>g.opcion.some(o=>o.id===opts[wanted].id));
  const other='«'+title(plan.a[group])+'»';
  const why=feasible.has(wanted)?'Se eligió '+other+' al ponderar precio y experiencia.':
   '«'+title(wanted)+'» no encaja con las condiciones actuales. La alternativa es '+other+'.';
  facts.push('Prioridad «'+labelTag(tag)+'». '+why);
 }
 return facts.slice(0,2).join(' ')||'Se comparan los puntos de experiencia y el precio de cada ruta.';
}
function advice(){
 const x=$('advice'),audit=$('audit');x.replaceChildren();audit.replaceChildren();if(!plan)return;
 const need=pending(plan);
 add(x,'span','P'+plan.id+' · '+labels[state.mode],'tag');
 const delta=plan.total-top[0].total;
 const rec=state.mode===0?'El menor total compatible con sus elecciones.':
  state.mode===2?'La mayor puntuación de experiencia dentro de los supuestos actuales.':preferenceSummary();
 if(state.mode===1&&state.tags.length)add(x,'div','Afinidad · +'+num(plan.b/100)+' puntos','match');
 add(x,'p',rec+(delta?' Esta ruta cuesta '+money(delta)+' más que la más económica.':''));
 btn(x,'Ver por qué →',explain,'link');
 add(x,'p',num(coverage)+' de '+num(openCount)+' universos abiertos admiten esta ruta. Es un recuento, no una probabilidad.','mini');
 if(need.length)btn(x,'Revisar '+need.length+(need.length===1?' pendiente':' pendientes'),()=>assumptions(need),'ghost');
 for(const [k,note] of Object.entries(v.alertas||{}))if(plan.a.some(i=>opts[i].requiere?.includes(k)))add(x,'p',note,'warn');
 const a=add(audit,'details');a.open=true;
 add(a,'summary','Si algo falla · '+need.length+(need.length===1?' condición por comprobar':' condiciones por comprobar'));
 if(!need.length)add(a,'p','No quedan incógnitas abiertas para este plan. Las respuestas simuladas no prueban disponibilidad ni confirman reservas.','mini');
 for(const k of need){
  const q=question(k),b=add(a,'div','','basic'),left=add(b,'div');add(left,'b',q.pregunta);add(left,'p',q.comprobar,'mini');
  const alt=pick(state.locks,bit(k));
  add(left,'p',alt?'Si no · '+alt.a.filter((i,j)=>plan.a[j]!==i).map(i=>title(i)).join(' / ')+' · '+money(alt.total)+' ('+diff(alt.total-plan.total)+')':'Si no · no queda una ruta compatible. Revisen las decisiones fijas o el tope.','delta');
  const actions=add(b,'div','','actions');
  btn(actions,'Simular que no',()=>change(()=>state.gate[keys.indexOf(k)]='0','Respuesta «No» en '+q.titulo+'.'),'ghost');
  btn(actions,'Revisar',()=>assumptions([k]),'link');
 }
 const trace=add(audit,'details');add(trace,'summary','Del árbol a este viaje · U'+universe+' · P'+plan.id);
 add(trace,'p',num(s.universos)+' universos originales. Hay '+num(openCount)+' bajo estos supuestos y '+num(feasible)+' con al menos un plan compatible. El número de planes cuenta combinaciones distintas, aunque sirvan en varios universos.');
 add(trace,'p','Para abrir el árbol se toma un ejemplo con las incógnitas restantes en «sí». Los precios editados y las decisiones fijas se conservan en este plan. El cuaderno y el árbol muestran los valores del catálogo original.','mini');
 const line=add(trace,'div','','actions');link(line,'Ver árbol ↗',$('tree').href,'link');link(line,'Ver plan en el cuaderno ↗',$('archive').href,'link');
}
function download(){
 if(!plan)return;
 const lines=['# '+v.destino+' · P'+plan.id,'',s.caso_fijo,'',labels[state.mode]+' · '+money(plan.total)+' '+c.moneda+' para '+c.personas+' · margen '+state.margin+' % ('+money(plan.total-plan.sub)+').','',
 'Prioridades · '+(state.tags.map(labelTag).join(' / ')||'Sin temas seleccionados'),
 'Experiencia · '+num(plan.e/100)+' puntos. Afinidad · '+num(plan.b/100)+' puntos. Modelo '+model+'.',
 'Supuestos · '+num(coverage)+' de '+num(openCount)+' universos admiten esta ruta. No indica probabilidad.','',
 '## Gastos comunes'];
 function append(k){const g=gid(k),i=plan.a[g];lines.push('- '+groups[g].nombre+' · '+title(i)+' · '+money(amount(i))+(g in state.locks?' · Fijo':''),'  '+opts[i].detalle)}
 c.base.forEach((b,i)=>lines.push('- '+b.nombre+' · '+money(state.amounts['b'+i]??b.importe)));
 v.generales.forEach(append);
 v.dia.forEach(d=>{lines.push('','## '+d.fecha+' · '+d.titulo,'',d.nota,'');d.grupos.forEach(append)});
 guide?.exportGuide(lines);
 lines.push('','## Comprobar antes de reservar','');
 for(const k of keys){
  if(!(plan.m&bit(k)))continue;
  const q=question(k),alt=pick(state.locks,bit(k));
  lines.push('- '+q.titulo+' · '+(gate(k)==='1'?'Sí supuesto':'Pendiente')+'. '+q.comprobar);
  lines.push('  Alternativa si falla · '+(alt?alt.a.filter((i,j)=>plan.a[j]!==i).map(i=>title(i)).join(' / ')+' · '+money(alt.total)+' ('+diff(alt.total-plan.total)+')':'Revisar las decisiones fijas y el tope.'));
 }
 for(const [k,note] of Object.entries(v.alertas||{}))if(plan.a.some(i=>opts[i].requiere?.includes(k)))lines.push('',note);
 lines.push('','## Supuestos de la simulación','');
 for(const k of keys)lines.push('- '+question(k).titulo+' · '+({'0':'No','1':'Sí',x:'Quizá'})[gate(k)]);
 lines.push('','Los importes del desglose son los usados en esta versión. Los detalles describen la referencia inicial. Ninguna reserva ha sido realizada.','',c.contexto,'','## Fuentes',...(c.fuente||[]).map(x=>'- '+x.nombre+' · '+x.url));
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([lines.join('\n')],{type:'text/markdown;charset=utf-8'}));a.download='Viaje-'+v.inicio+'-P'+plan.id+'.md';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
function draw(){
 evaluate();
 $('saved').textContent='Guardados'+(saved.length?' ('+saved.length+')':'');
 const live=location.hostname==='127.0.0.1'&&location.pathname==='/'+s.corrida+'/viaje.html';
 $('tree').href=(live?'/'+s.corrida:'arbol.html')+'#u='+universe+'&h='+(+url.get('h')||s.eventos)+'&vista=arbol&modo=4d';
 $('archive').href='consultas.html#'+(location.hash&&url.has('sel')?'':'desde=viaje&')+'sel='+state.gate.join('')+'&u='+universe+'&h='+(+url.get('h')||s.eventos)+(plan?'&p='+plan.id:'');
 const stat=$('stats');stat.replaceChildren();
 add(stat,'strong',num(routes.length)+(routes.length===1?' plan':' planes'));add(stat,'span',' · '+num(openCount)+' de '+num(size)+' universos'+(openCount===1?' · U'+universe:''));
 const all=state.gate.every(x=>x==='x'),reference=state.gate.join('')===initial().gate.join('');
 toggle($('all'),all);toggle($('evidence'),reference);toggle($('assume'),!all&&!reference);
 $('assume').textContent=(!all&&!reference?'Supuestos personalizados':'Ajustar supuestos')+' ↗';
 const modes=$('modes');modes.replaceChildren();
 labels.forEach((name,i)=>{
  const r=top[i],b=toggle(btn(modes,'',()=>change(()=>state.mode=i,'Criterio · '+name+'.'),'mode'),state.mode===i);b.disabled=!r;
  const line=add(b,'span',name,'row');icon(line,['price','spark','star'][i],18);
  add(b,'strong',r?money(r.total):'—');
  add(b,'small',i===0?'Menor costo total':i===1?(state.tags.length?'Según la conversación':'Equilibra costo y experiencia'):'Prioriza actividades y confort');
 });
 const prefs=$('prefs');prefs.replaceChildren();
 add(prefs,'span','Prioridades','muted');
 for(const tag of state.tags)btn(prefs,labelTag(tag)+' ×',()=>setTag(tag),'pill').setAttribute('aria-pressed','true');
 btn(prefs,'+ Elegir temas',()=>conversation(),'link');
 if(!state.tags.length)add(prefs,'span','Sin prioridades. Se ponderan experiencia y precio.','muted');
 if(state.limit)btn(prefs,'Tope '+money(state.limit)+' ×',()=>change(()=>state.limit=0,'Se quitó el tope.'),'pill');
 const empty=$('empty');empty.replaceChildren();empty.hidden=!!plan;
 $('export').disabled=!plan;
 $('timeline').style.display=plan?'':'none';document.querySelector('.general').style.display=plan?'':'none';
 document.querySelector('aside').style.display=plan?'':'none';
 if(!plan){
  add(empty,'h3','Ningún plan encaja con esta combinación');
  const reason=groups.filter(g=>g.opcion.every(o=>o.requiere?.some(k=>gate(k)==='0'))).map(g=>g.nombre);
  const blocked=Object.entries(state.locks).filter(([g,i])=>opts[i].requiere?.some(k=>gate(k)==='0'));
  for(const [g,i] of blocked){
   const keysOff=opts[i].requiere.filter(k=>gate(k)==='0');
   const b=add(empty,'div','','box');
   add(b,'b','«'+title(i)+'» quedó fijo y requiere un sí en '+gatesText(keysOff)+'.');
   const rest={...state.locks};delete rest[g];const alt=pick(rest);
   if(alt)add(b,'p','Al liberarlo pueden elegir «'+title(alt.a[g])+'» y el total queda en '+money(alt.total)+'.');
   btn(b,'Liberar '+title(i),()=>change(()=>delete state.locks[g],'Elección liberada.'),'link')
  }
  const floor=pool.reduce((cost,r)=>r.total<cost&&!conflicts(r)&&match(r,state.locks)?r.total:cost,Infinity);
  if(reason.length)add(empty,'p','Sin opciones para '+reason.join(', ')+'. Revisen los supuestos pendientes.');
  else if(state.limit&&Number.isFinite(floor)&&floor>state.limit)add(empty,'p','La ruta más económica cuesta '+money(floor)+'. Supera el tope de '+money(state.limit)+' por '+money(floor-state.limit)+'.');
  else if(!blocked.length)add(empty,'p','Las elecciones fijas no se pueden combinar con los supuestos actuales. Pueden liberar una elección o revisar los supuestos.');
  const row=add(empty,'div','','actions');if(Object.keys(state.locks).length)btn(row,'Revisar elecciones',pinDialog,'ghost');
  btn(row,'Cambiar supuestos',()=>assumptions(),'ghost');btn(row,'Editar tope',budgetEditor,'ghost');btn(row,'Restablecer ruta',()=>change(()=>state=initial(),'Se volvió al inicio.'),'btn');
 }
 drawDays();budget();advice();guide?.render();
 if(keys.some(k=>s.descartar.includes(k)&&gate(k)!=='0'))add(stat,'div','Incluye opciones sin tarifa o sin cupo observado para esas fechas.','warn');
}
$('talk').onclick=()=>conversation();
$('sources').onclick=()=>{
 dialog('Fuentes y límites');add(sheet,'p',c.contexto,'muted');
 if(evidencia&&location.pathname!=='/'+s.corrida+'/viaje.html')link(sheet,'Ver comprobaciones originales ↗','comprobaciones.html','textlink');
 for(const source of c.fuente||[]){if(!/^https?:\/\//i.test(source.url))continue;const b=add(sheet,'p');const a=link(b,source.nombre+' ↗',source.url,'textlink');a.target='_blank';a.rel='noopener noreferrer'}
};
$('assume').onclick=()=>assumptions();
$('all').onclick=()=>change(()=>state.gate.fill('x'),'Se abrieron todas las hipótesis. Comprueben las tarifas antes de elegir.');
$('evidence').onclick=()=>change(()=>state.gate=initial().gate,'Se recuperaron los supuestos de las consultas.');
$('method').onclick=explain;$('saved').onclick=savedDialog;$('export').onclick=download;icon($('export'),'download',17);
if(v.portada){
 const home=document.querySelector('.wordmark');
 home.href='index.html';
 home.setAttribute('aria-label','Yggdrasil · Todos los ejemplos');
 document.title='San Andrés · Simulador de Yggdrasil';
 link($('notes').parentElement,'Ver otros ejemplos ↗','index.html','link');
}
if(v.ejemplo&&url.has('ejemplo')){
 const hints=new Map([['si','El sábado hay cupo para dos.'],['no','La escuela no tiene cupo el sábado.'],['uno','Solo bucea una persona.'],['libre','Fijamos una mañana sin buceo.']]);
 if(hints.has(url.get('ejemplo'))){
  $('message').hidden=false;
  add($('message'),'span',hints.get(url.get('ejemplo'))+' Pueden cambiar esta hipótesis. ');
  btn($('message'),'Reiniciar ejemplo',()=>change(()=>state=initial(),'Se recuperó el ejemplo inicial.'),'link');
 }
}
if(url.get('p')||url.get('sel')||url.get('u')){
 $('message').hidden=false;
 add($('message'),'span',url.get('p')?'Plan importado del cuaderno. Las elecciones están fijas. ':'Se muestran los supuestos del cuaderno. ');
 btn($('message'),'Volver a mi ruta',()=>location.replace('viaje.html?volver=1'),'link')
}
const first=new Date(v.inicio+'T12:00:00Z'),last=new Date(v.dia.at(-1).fecha+'T12:00:00Z');
const dates=new Intl.DateTimeFormat('es-CO',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'});
$('when').textContent=dates.formatRange(first,last).replace(' – ',' – ');$('destination').textContent=v.destino;
document.title=v.destino+' · Mi viaje · Yggdrasil';
$('who').textContent=c.personas+' personas   ·   '+v.dia.length+' días y '+v.noches+' noches   ·   '+(v.vuelos||'Vuelos excluidos');
$('notes').textContent='Precios orientativos · '+v.corte+' · Sin reservas';
if($('credit')&&document.querySelector('.cover').style.backgroundImage.includes('data:image')&&v.autor&&/^https:\/\//.test(v.credito)&&/^https:\/\//.test(v.url_licencia)){
 link($('credit'),'Foto · '+v.autor+' ',v.credito);link($('credit'),v.licencia,v.url_licencia)
}
draw();
if(guide&&plan&&v.ejemplo)guide.deepLink(url.get('ver'));
if(url.get('h')&&!url.get('p')&&hito(c.consulta[+url.get('h')-1])>0){
 const q=c.consulta[+url.get('h')-1];if(q.clave)assumptions([q.clave]);else if(q.revisar&&gid(q.revisar)>=0)showDialogForGroup(gid(q.revisar));else conversation(+url.get('h'))
}

})();
