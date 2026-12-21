/* Parte del visor autónomo. Todas las decisiones y los borradores viven en este navegador. */
function createTravelGuide(config){
 const index=list=>new Map(list.map(row=>[row.id,row]));
 const places=index(config.lugar), dishes=index(config.plato), slots=index(config.turno);
 const stayId=gid(config.alojamiento), mealId=gid(config.comidas), dinnerId=gid(config.cena);
 const placeFor=i=>places.get(config.vinculos[opts[i].id]);
 const byDay=n=>plan.menu.rows.filter(r=>r.slot.dia===n+1);
 const selected=()=>plan.a.map(i=>opts[i].id);
 const stay=()=>placeFor(plan.a[stayId]);
 const local=()=>config.plantilla==='san_andres';
 const matches=code=>plan.a.some(i=>config.vinculos[opts[i].id]===code);
 const ruleKeys=new Set(config.regla.flatMap(r=>r.alguna));
 const affected=groups.flatMap((g,j)=>g.opcion.some(o=>ruleKeys.has(o.id))||[stayId,mealId,dinnerId].includes(j)?[j]:[]);
 const cache=new Map();
 const spec=config.turno.map(slot=>({slot,rules:config.regla.filter(r=>r.turnos.includes(slot.id))}));
 const keyFor=(slot,choice)=>slot.id+'/'+choice;
 const foodPrice=(slot,choice)=>state.foodPrices?.[keyFor(slot,choice)]??dishes.get(choice).importe;
 const shown=(row)=>places.get(row.dish.lugar)?.nombre||row.dish.plato;
 const formatDay=day=>cap(bday(v.dia[day-1]));
 const reserve=()=>state.water??config.agua;
 const guideTotal=(sum,allocation)=>Math.max(0,sum-allocation);
 function reset(){cache.clear()}
 function cost(route){
  const key=affected.map(g=>route.a[g]).join('-');
  if(cache.has(key))return cache.get(key);
  const picked=new Set(route.a.map(i=>opts[i].id));
  const allocation=amount(route.a[mealId])+amount(route.a[dinnerId]);
  const rows=spec.map(({slot,rules})=>{
   let choices=slot.opciones, clock=slot.hora, note='';
   for(const rule of rules){
    if(!rule.alguna.some(o=>picked.has(o)))continue;
    choices=rule.modo==='solo'?rule.opciones:[...new Set([...rule.opciones,...choices])];
    if(rule.hora)clock=rule.hora;
    note=rule.nota;
   }
   if(local()&&slot.id==='vie_a'&&state.travelHours?.start>'14:30'&&choices.includes('sin')){
    choices=['sin',...choices.filter(x=>x!=='sin')];note='Llegan después de la franja propuesta para el almuerzo.';
   }
   if(local()&&slot.id==='lun_d'&&state.travelHours?.end&&state.travelHours.end<'07:30'){
    choices=['sin',...choices.filter(x=>x!=='sin')];note='Salida temprana. Organicen algo para llevar el día anterior.';
   }
   const pinned=state.food?.[slot.id];
   const paused=!!pinned&&!choices.includes(pinned);
   const id=pinned&&!paused?pinned:choices[0];
   const dish=dishes.get(id);
   const price=foodPrice(slot,id);
   if(local()&&slot.nombre==='Desayuno'){
    if(id==='desayuno')clock='Desde las 08:00';
    if(id==='sea_am')clock='Desde las 07:00';
    if(['temprano','provision'].includes(id))clock='Preparar la víspera';
    if(id==='sadin')clock='07:00–08:00';
   }
   if(id==='sin')clock='Sin parada';
   if(id!==choices[0]&&note&&id!=='sin')note='Elección personal. Verifiquen el horario y el traslado.';
   return {slot,choices,clock,dish,price,paused,pinned,note};
  });
  const sum=rows.reduce((s,row)=>s+row.price,reserve());
  const record={rows,sum,allocation,extra:guideTotal(sum,allocation)};
  cache.set(key,record);return record;
 }
 function external(root,label,url){
  if(!url||!/^https:\/\//i.test(url))return;
  const item=link(root,label+' ↗',url,'textlink');item.target='_blank';item.rel='noopener noreferrer';
 }
 function mapUrl(loc){return 'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(loc.buscar)}
 function links(root,loc,dish){
  const group=add(root,'div','','guideLinks');
  if(loc)external(group,loc.origen,loc.url);
  if(dish?.url||loc?.carta)external(group,'Ver carta',dish?.url||loc.carta);
  if(loc?.buscar)external(group,'Mapa',mapUrl(loc));
 }
 function summary(loc,root){
  if(!loc)return;
  add(root,'p',loc.zona+' · '+loc.horario,'mini');
  if(config.estados?.[loc.id])add(root,'p',config.estados[loc.id],'refNote');
  links(root,loc);
 }
 function option(root,i){
  const loc=placeFor(i);
  if(!loc)return;
  if(!title(i).includes(loc.nombre))add(root,'b',loc.nombre,'providerName');
  summary(loc,root);
 }
 function message(loc,day,portion){
  const dates=v.dia.map(d=>d.fecha);
  const when=day?'para el '+dates[day-1]:'del '+dates[0]+' al '+dates.at(-1);
  return 'Hola, '+loc.nombre+'. Somos dos personas y estamos consultando '+when+'. '+(portion?'Nos interesa '+portion+'. ':'')+loc.comprobar+' Gracias.';
 }
 function inquiry(root,loc,day,portion){
  if(!loc?.comprobar)return;
  const part=add(root,'details','','queryDraft');
  add(part,'summary','Pregunta lista para copiar');
  const input=add(part,'textarea');input.readOnly=true;input.rows=5;input.setAttribute('aria-label','Consulta al establecimiento');
  input.value=message(loc,day,portion);
  const action=add(part,'div','','actions');
  btn(action,'Copiar pregunta',async()=>{
   try{await navigator.clipboard.writeText(input.value);status.textContent='Copiada. El envío queda en sus manos.'}
   catch{input.focus();input.select();status.textContent='Usen Ctrl + C para copiar.'}
  },'btn');
  const status=add(action,'span',v.ejemplo?'Las fechas son de muestra. Cámbienlas antes de enviar.':'Solo prepara el texto.','mini');
  status.setAttribute('role','status');
 }
 function relevant(idx){return (opts[idx].requiere||[]).filter(k=>keys.includes(k))}
 function placeSheet(i,day){
  const loc=placeFor(i),o=opts[i];if(!loc)return;
  dialog(loc.nombre);
  add(sheet,'span',loc.tipo+' · '+(day?formatDay(day):v.noches+' noches'),'tag');
  add(sheet,'h3',money(amount(i))+' COP para el plan elegido');
  add(sheet,'p',o.detalle);
  if(amount(i)!==o.importe)add(sheet,'p','Se usa el precio editado. La descripción conserva el de referencia.','warn');
  summary(loc,sheet);
  if(loc.id==='bautismo'||loc.id==='alterno')add(sheet,'p','Verifiquen por separado los requisitos de cada participante con el centro. Para esta ruta reserven al menos 24 horas entre el fin de la inmersión y el vuelo, y respeten cualquier indicación más restrictiva.','warn');
  inquiry(sheet,loc,day,day?(o.id==='uno'||o.id==='otra'?'una plaza de buceo':''):'');
  const row=add(sheet,'div','','actions');
  const group=groups.findIndex(g=>g.opcion.some(x=>x.id===o.id));
  btn(row,group===stayId?'Comparar alojamientos':'Comparar alternativas',()=>showDialogForGroup(group),'btn');
  const need=relevant(i);
  if(need.length)btn(row,'Revisar disponibilidad',()=>assumptions(need),'ghost');
  btn(row,'Editar precio',budgetEditor,'link');
  if(evidencia&&location.pathname!=='/'+s.corrida+'/viaje.html')link(sheet,'Ver comprobaciones originales ↗','comprobaciones.html','textlink');
 }
 function day(card,n,full=false){
  const g=gid(v.dia[n].grupos[0]),i=plan.a[g],loc=placeFor(i);
  if(loc){
   const block=add(card,'div','','guideAct');
   btn(block,loc.nombre+' ↗',()=>placeSheet(i,n+1),'link');
   add(block,'span',loc.horario,'mini');
   if(full)links(block,loc);
  }else if(n===0&&stay())btn(card,'Instalarse en '+stay().nombre,()=>placeSheet(plan.a[stayId]),'link');
  const list=byDay(n);if(!list.length)return;
  const target=add(card,'div','','foodList');
  add(target,'span',full?'Dónde comer · incluido en el desglose':'Dónde comer','time');
  for(const r of list){
   const button=btn(target,'',()=>mealSheet(r.slot.id),'foodRow');button.dataset.slot=r.slot.id;
   add(button,'span',r.slot.nombre+(r.pinned&&!r.paused?' · Fijo':''),'foodTag');
   add(button,'b',shown(r));
   add(button,'span',r.price?money(r.price):r.dish.base==='Incluido'?'Incluido':'Sin cargo','foodPrice');
   if(full)add(button,'span',r.clock+' · '+r.dish.plato,'mini');
   if(r.paused)add(button,'span','Elección en pausa por la actividad','warn');
  }
 }

 function dinner(g,n){
  if(!local()||g!==dinnerId)return;
  const row=byDay(n).find(r=>r.slot.id==='sab_c');
  if(!row)return;
  const venue=shown(row), extra=amount(plan.a[g]);
  const label=extra?title(plan.a[g])+' · '+venue:'Cena · '+venue;
  const value=extra?'Suplemento de '+money(extra):!row.price?'Sin cargo adicional':plan.menu.extra?'Ver exceso en comidas':'En el presupuesto de comidas';
  return {label,value};
 }
 function remaining(menu){return menu.allocation-menu.sum}
 function mathText(menu){
  const rest=remaining(menu);
  if(rest<0)return 'Se agregan '+money(-rest)+' antes del margen porque se agotó la bolsa de comidas.';
  if(rest===0)return 'Usaron toda la bolsa de comidas. Otros consumos subirán el presupuesto.';
  return 'Quedan '+money(rest)+' dentro de la bolsa de comidas. No se suman otra vez al viaje.';
 }
 function dishCopy(root,row,dish){
  const loc=places.get(dish.lugar), cost=foodPrice(row.slot,dish.id);
  const priceNote=state.foodPrices?.[keyFor(row.slot,dish.id)]!=null?'Importe editado · referencia '+money(dish.importe):dish.base;
  const line=add(root,'div','','pair');
  add(line,'b',loc?.nombre||dish.plato);add(line,'strong',money(cost));
  if(loc)add(root,'p',dish.plato);
  add(root,'p',priceNote+' · '+dish.detalle,'mini');
  if(loc){
   add(root,'p',loc.zona+' · '+loc.horario,'mini');
   links(root,loc,dish);
  }
  return {loc,cost};
 }
 function mealSheet(id){
  const m=plan.menu,row=m.rows.find(r=>r.slot.id===id);if(!row)return;
  const slot=row.slot;
  dialog(slot.nombre+' · '+formatDay(slot.dia));
  add(sheet,'span',row.clock+' · Dos personas','tag');
  const primary=add(sheet,'div','','box on');
  const {loc,cost}=dishCopy(primary,row,row.dish);
  if(row.slot.id==='sab_a'&&matches('bautismo'))add(primary,'p','Si siguen en el km 8,5, pidan el valor del domicilio antes de volver al centro. Confirmen que el local cubre la zona.','mini');
  if(row.slot.id==='dom_a'&&selected().some(x=>['tren_plus','tren_d'].includes(x)))add(primary,'p','Esta hora supone el tren de las 09:00. Si eligen el de la tarde, adelanten el almuerzo a las 12:00 y dejen margen para el encuentro.','mini');
  if(row.note)add(primary,'p',row.note,'refNote');
  if(row.paused)add(primary,'p','Se pausó «'+dishes.get(row.pinned)?.plato+'» porque no coincide con esta actividad. Se recuperará al volver a una ruta compatible.','warn');
  if(local()&&slot.id==='sab_c'&&loc?.id==='regatta'&&row.choices.includes('italiano')){
   const backup=dishes.get('italiano'),altPrice=foodPrice(slot,backup.id),rest=m.allocation-m.sum+cost-altPrice;
   const hint=add(primary,'div','','dinnerBackup');
   add(hint,'b','¿Y si no hay mesa?');
   const effect=rest>=0?'Quedarían '+money(rest)+' para otras comidas.':'Excederían el presupuesto de comidas en '+money(-rest)+' antes del margen.';
   const repeat=m.rows.some(other=>other!==row&&other.dish.lugar===backup.lugar);
   add(hint,'p','En La Barcarola, '+backup.plato+' por '+money(altPrice)+' para dos. '+effect+(repeat?' Ya tienen otra comida en este restaurante.':''));
   btn(hint,'Cambiar a La Barcarola',()=>setFood(id,backup),'ghost');
   add(primary,'p','La hora es una propuesta. Confirmen mesa para la noche y transporte de regreso.','mini');
  }
  if(loc)inquiry(primary,loc,slot.dia,row.dish.plato);
  const edits=add(primary,'div','','actions');
  if(row.pinned)btn(edits,row.paused?'Olvidar elección en pausa':'Liberar comida',()=>change(()=>delete state.food[id],'Comida liberada.'),'ghost');
  if(!row.pinned||row.paused)btn(edits,'Fijar esta comida',()=>setFood(id,row.dish),'btn');
  const form=add(primary,'form','','priceLine');
  const input=field(form,'Precio real o estimado para dos · COP',cost,0,1e12);input.required=true;
  add(form,'button','Aplicar importe','ghost').type='submit';
  form.onsubmit=e=>{e.preventDefault();setFood(id,row.dish,+input.value)};
  const key=keyFor(slot,row.dish.id);
  if(state.foodPrices?.[key]!=null)btn(primary,'Restaurar precio de referencia',()=>change(()=>delete state.foodPrices[key],'Se recuperó el precio de referencia.'),'link');
  add(sheet,'h3','Otras opciones para esta comida');
  add(sheet,'p',mathText(m)+' Los cambios se comparan con la ruta actual y el margen del '+state.margin+' %.','mini');
  for(const choice of row.choices){
   if(choice===row.dish.id)continue;
   const dish=dishes.get(choice),box=add(sheet,'div','','box');
   const option=dishCopy(box,row,dish);
   const newExtra=guideTotal(m.sum-cost+option.cost,m.allocation);
   const projected=total(plan.sub-m.extra+newExtra);
   const balance=m.allocation-m.sum+cost-option.cost;
   add(box,'p',balance>=0?money(balance)+' disponibles para otras comidas.':'Exceso sobre comidas de '+money(-balance)+' antes del margen.','mini');
   add(box,'p',money(projected)+' en esta ruta · '+diff(projected-plan.total),'delta');
   if(state.limit&&projected>state.limit)add(box,'p','Supera el tope en esta ruta. El simulador buscará otra combinación compatible.','warn');
   const choose=btn(box,'Elegir '+(option.loc?.nombre||dish.plato),()=>setFood(id,dish),'ghost');
   choose.dataset.choice=dish.id;choose.setAttribute('aria-label','Elegir '+(option.loc?.nombre?option.loc.nombre+' · ':'')+dish.plato);
  }
  btn(sheet,'Ver todas las comidas',meals,'link');
 }
 function setFood(id,dish,price){
  change(()=>{
   state.food??={};state.food[id]=dish.id;
   if(price!==undefined){
    state.foodPrices??={};state.foodPrices[keyFor(slots.get(id),dish.id)]=price;
   }
  },'Se fijó '+(places.get(dish.lugar)?.nombre||dish.plato)+' para '+slots.get(id).nombre.toLowerCase()+'.');
 }
 function meals(){
  const m=plan.menu;dialog('Dónde comer · para dos');
  add(sheet,'h3',money(m.sum)+' previstos de '+money(m.allocation));
  add(sheet,'p',mathText(m),'refNote');
  add(sheet,'p','La bolsa incluye la partida de comidas y el suplemento de la cena. Los platos y el agua se descuentan de ella. Si se excede, el viaje suma solo la diferencia y su margen. Las horas son propuestas y las mesas están por confirmar.','mini');
  v.dia.forEach((d,n)=>{
   add(sheet,'h3',cap(bday(d)));
   for(const r of byDay(n)){
    const b=btn(sheet,'',()=>mealSheet(r.slot.id),'basic');
    const left=add(b,'span');add(left,'span',r.slot.nombre+' · '+r.clock+(r.paused?' · En pausa':r.pinned?' · Fijo':''),'mini');
    add(left,'b',shown(r));
    if(r.dish.lugar)add(left,'span',r.dish.plato,'mini');
    add(b,'strong',(r.price?money(r.price):r.dish.base==='Incluido'?'Incluido':'$0')+' ›');
   }
  });
  const form=add(sheet,'form','','priceLine');
  const input=field(form,'Agua, bebidas y refrigerios para todo el viaje · COP',reserve(),0,1e12);input.required=true;
  add(form,'button','Aplicar','btn').type='submit';
  form.onsubmit=e=>{e.preventDefault();change(()=>state.water=+input.value,'Provisión de bebidas y refrigerios actualizada.')};
  add(sheet,'p','No se presuponen propinas, domicilios ni bebidas adicionales. Usa el importe de cada comida para registrarlos si corresponde. Algunas cartas son de 2025. Confirma antes de pedir.','mini');
  btn(sheet,'Restablecer comidas',clearMeals,'link');
 }
 function clearMeals(){
  change(()=>{state.food={};state.foodPrices={};delete state.water},'Comidas restablecidas a las sugerencias de la ruta.');
 }
 function hours(){
  dialog('Horarios de llegada y salida');
  add(sheet,'p','Indiquen cuándo pueden empezar a hacer planes tras aterrizar y cuándo deben salir hacia el aeropuerto. Usen la hora de la isla. No hace falta ingresar datos del vuelo.','muted');
  const form=add(sheet,'form','','box');
  function clock(k,label){
   const f=add(add(form,'label',label),'input');f.type='time';f.name=k;f.value=state.travelHours?.[k]||'';return f;
  }
  const start=clock('start','Día 1 · disponibles desde');
  const end=clock('end','Último día · salir al aeropuerto a las');
  add(form,'p','Si quedan libres después de las 14:30 se omite el almuerzo de llegada. Si salen antes de las 07:30 se omite el último desayuno. Revisen las comidas fijadas, que se conservan. Los umbrales son supuestos editables mediante la elección de cada comida.','mini');
  add(form,'button','Aplicar horarios','btn').type='submit';
  form.onsubmit=e=>{e.preventDefault();change(()=>state.travelHours={start:start.value,end:end.value},'Se ajustaron las comidas y los avisos a sus horarios.')};
  btn(sheet,'Quitar horarios',()=>change(()=>delete state.travelHours,'Se quitaron los horarios ingresados.'),'link');
 }
 function checklist(){
  dialog('Antes de reservar');
  add(sheet,'p','Marquen lo que ya revisaron. Esto guarda una nota personal y deja intactos los supuestos, los cupos y las reservas.','muted');
  for(const {loc,day,portion} of toReview()){
   const block=add(sheet,'div','','box'),label=add(block,'label','','markTask');
   const box=add(label,'input');box.type='checkbox';box.checked=!!state.reviewed?.[loc.id];
   add(label,'b',loc.nombre);
   box.onchange=()=>{state.reviewed??={};state.reviewed[loc.id]=box.checked;store();render()};
   add(block,'p',loc.comprobar,'mini');links(block,loc);inquiry(block,loc,day,portion);
  }
 }
 function toReview(){
  const found=new Map();
  function push(loc,day,portion){
   if(loc&&!found.has(loc.id)&&loc.tipo!=='Paseo')found.set(loc.id,{loc,day,portion});
  }
  push(stay());
  v.dia.forEach((day,n)=>day.grupos.forEach(k=>{
   const id=plan.a[gid(k)];
   push(placeFor(id),n+1,['uno','otra'].includes(opts[id].id)?'una plaza de buceo':'');
  }));
  plan.menu.rows.forEach(r=>push(places.get(r.dish.lugar),r.slot.dia,r.dish.plato));
  return [...found.values()];
 }

 function alerts(){
  const result=[];
  if(!local())return result;
  const here=stay()?.id, codes=selected(), fixed=id=>plan.menu.rows.find(r=>r.slot.id===id)?.dish.id;
  const {start,end}=state.travelHours||{};
  if(here==='sad'&&matches('bautismo')&&fixed('sab_d')==='sadin')result.push(['Desayuno y buceo se juntan','El desayuno termina a las 08:00, cuando inicia el primer turno. Consulten si pueden desayunar a las 07:00 y a qué hora deben presentarse en el mismo complejo.','Ver el bautismo',()=>placeSheet(plan.a[gid(v.dia[1].grupos[0])],2)]);
  if((matches('bautismo')||matches('alterno')))result.push(['Antes de bucear','Confirmen requisitos con el centro y dejen al menos 24 horas desde que terminen la inmersión hasta el vuelo. Si el centro indica más, respeten ese intervalo.','Revisar condiciones',()=>assumptions(relevant(plan.a[gid(v.dia[1].grupos[0])]))]);
  if(matches('tren')&&['sad','victoria'].includes(here))result.push(['Llegar al tren','Para salir a las 09:00, estén a las 08:45 junto a la mezquita. Pidan al hostal una hora de recogida y un precio antes de decidir.','Ver encuentro',()=>placeSheet(plan.a.find(i=>placeFor(i)?.id==='tren'),codes.includes('tren_s')?2:3)]);
  if(plan.menu.rows.some(r=>r.dish.lugar==='regatta'))result.push(['Reservar el sábado','La Regatta usa reserva de noche. Confirmen mesa y regreso. Si no hay cupo, prueben La Barcarola.','Ver otra cena',()=>mealSheet('sab_c')]);
  if(here==='victoria'&&plan.menu.rows.some(r=>r.dish.id==='pension'))result.push(['Comidas cubiertas','Pregunten por la primera y la última comida. En días de excursión, confirmen si ofrecen almuerzo para llevar.','Ver comidas',meals]);
  if(plan.menu.rows.some(r=>r.paused))result.push(['Hay una comida en pausa','La actividad o el alojamiento cambiaron. Se muestra la alternativa compatible sin borrar la elección anterior.','Revisar selección',meals]);
  if(!start||!end)result.push(['Faltan horarios','Ajusten las comidas a la llegada y la salida. Los vuelos no forman parte del total.','Indicar horarios',hours]);
  if(start>'19:00'&&fixed('vie_c')!=='sin')result.push(['Cena de llegada','Si llegan tarde, consulten el cierre de cocina y el traslado. Dejen la primera noche flexible.','Cambiar cena',()=>mealSheet('vie_c')]);
  if(start>'17:30'&&!codes.includes('descanso'))result.push(['Llegada tarde','Dejen las maletas y consideren descansar. Confirmen la hora de cierre de la cocina.','Cambiar la llegada',()=>showDialogForGroup(gid(v.dia[0].grupos[0]))]);
  if(end&&end<'10:00'&&!codes.includes('directo'))result.push(['Salida temprana','El paseo del último día podría quitar tiempo al traslado. Consideren ir directamente al aeropuerto.','Revisar el regreso',()=>showDialogForGroup(gid(v.dia.at(-1).grupos[0]))]);
  if((start>'14:30'&&fixed('vie_a')!=='sin')||(end&&end<'07:30'&&fixed('lun_d')!=='sin'))result.push(['Revisar una comida fija','Su horario deja poco tiempo para una parada que fijaron. Revisen la selección antes de pagar.','Ver comidas',meals]);
  if(['sad','victoria'].includes(here))result.push(['Traslados al norte','Agrupen restaurante y paseo en el centro en una misma salida. Pidan el precio de ida y vuelta, sobre todo de noche.','Revisar traslados',()=>showDialogForGroup(gid('movilidad'))]);
  return result;
 }
 function render(){
  const hero=$('stay'),food=$('dining'),next=$('nextSteps');
  for(const box of [hero,food,next]){box.replaceChildren();box.hidden=!plan}
  if(!plan){
   if(Object.keys(state.food||{}).length||state.water!==undefined||Object.keys(state.foodPrices||{}).length)btn($('empty'),'Restablecer comidas',clearMeals,'ghost');
   return;
  }
  const loc=stay(),idx=plan.a[stayId],menu=plan.menu,rest=remaining(menu);
  const left=add(hero,'div','','stayInfo');
  add(left,'span','Alojamiento · '+v.noches+' noches'+(stayId in state.locks?' · Fijo':''),'time');
  add(left,'h3',loc?.nombre||title(idx));
  if(loc)add(left,'p',loc.zona+' · '+loc.horario,'mini');
  const side=add(hero,'div','','staySide');
  add(side,'strong',money(amount(idx))+' para dos');
  add(side,'span',money(Math.round(amount(idx)/v.noches))+' por noche','mini');
  const row=add(hero,'div','','guideLinks');
  if(loc)btn(row,'Ver ficha y consultar',()=>placeSheet(idx),'link');
  btn(row,'Comparar '+groups[stayId].opcion.length+' alojamientos',()=>showDialogForGroup(stayId),'link');
  if(loc)external(row,'Mapa',mapUrl(loc));
  btn(row,'Ver restaurantes',meals,'link');
  const key=relevant(idx).find(k=>gate(k)==='x');
  if(key){
   const alt=pick(state.locks,bit(key));
   const help=add(hero,'details','','stayFallback');
   add(help,'summary','¿Y si no hay habitación?');
   if(alt){
    add(help,'p','Con los supuestos de esta ruta quedaría '+title(alt.a[stayId])+' por '+money(alt.total)+' en total para dos ('+diff(alt.total-plan.total)+'). Incluye los cambios de comida y transporte.','mini');
    btn(help,'Probar sin este alojamiento',()=>change(()=>state.gate[keys.indexOf(key)]='0','Se simuló que falta la habitación.'),'link');
   }else{
    add(help,'p','Antes de buscar otra habitación, comprueben el tope, las elecciones fijas y los demás alojamientos disponibles.','mini');
    btn(help,'Revisar condiciones',()=>assumptions(),'link');
   }
  }
  const data=add(food,'div','','guideHead'),meta=add(data,'div');
  add(meta,'span','Comidas y bebidas para dos','time');
  add(meta,'h3',money(menu.sum)+' de '+money(menu.allocation));
  btn(data,'Revisar '+menu.rows.length+' comidas',meals,'ghost');
  const bar=add(food,'div','','foodMeter');bar.setAttribute('aria-hidden','true');
  add(bar,'div','','').style.width=Math.min(100,100*menu.sum/Math.max(1,menu.allocation))+'%';
  add(food,'p',mathText(menu),rest<0?'warn':'mini');
  if(rest>=0&&rest<25000)add(food,'p','Hay poco espacio para bebidas adicionales o domicilios. Revisen los importes antes de pedir.','refNote');
  add(food,'p','Horarios propuestos, sin mesas reservadas. Los precios de carta pueden cambiar.','mini');
  const checks=toReview(),leftCount=checks.filter(x=>!state.reviewed?.[x.loc.id]).length;
  add(next,'h3','Antes de reservar');
  const issues=alerts();
  for(const [name,txt,call,fn] of issues.slice(0,2)){
   const box=add(next,'div','','guideNotice');add(box,'b',name);add(box,'p',txt,'mini');btn(box,call,fn,'link');
  }
  if(issues.length>2){
   const more=add(next,'details','','moreChecks');add(more,'summary','Ver otros '+(issues.length-2)+' avisos');
   for(const [name,txt,call,fn] of issues.slice(2)){const row=add(more,'div','','guideNotice');add(row,'b',name);add(row,'p',txt,'mini');btn(row,call,fn,'link')}
  }
  const buttons=add(next,'div','','actions');
  btn(buttons,leftCount?'Revisar lugares · '+leftCount+' pendientes':'Lugares revisados',checklist,'ghost');
  if(local())btn(buttons,'Horarios de llegada y salida',hours,'link');
  btn(row,'Antes de reservar',()=>next.scrollIntoView({block:'start'}),'link');
 }
 function exportGuide(lines){
  const m=plan.menu;
  lines.push('','## Restaurantes y comidas para dos','',
   'Corte de las fuentes · '+config.corte+'. Referencias sujetas a cambio. No hay mesas reservadas.',
   'Bolsa de comidas y suplemento de cena · '+money(m.allocation)+'. Selección y bebidas · '+money(m.sum)+'. '+mathText(m),
   'Agua, bebidas y refrigerios · '+money(reserve())+'.','');
  for(const r of m.rows){
   const loc=places.get(r.dish.lugar);
   lines.push('- '+formatDay(r.slot.dia)+' · '+r.slot.nombre+' · '+r.clock+' · '+(loc?loc.nombre+' · ':'')+r.dish.plato+' · '+money(r.price)+(r.paused?' · Selección anterior en pausa':r.pinned?' · Fijo':''));
   lines.push('  '+(state.foodPrices?.[keyFor(r.slot,r.dish.id)]!==undefined?'Importe editado. Referencia inicial':r.dish.base)+' · '+r.dish.detalle);
   if(loc)lines.push('  [Consultar referencia]('+(r.dish.url||loc.carta||loc.url)+')');
  }
  lines.push('','## Horarios y decisiones','');
  if(state.travelHours?.start)lines.push('Día 1 · disponibles desde '+state.travelHours.start+'.');
  if(state.travelHours?.end)lines.push('Último día · salir al aeropuerto a las '+state.travelHours.end+'.');
  for(const [name,txt] of alerts())lines.push('- '+name+'. '+txt);
  lines.push('','## Fichas y preguntas para llevar','','Una marca significa revisado, sin que implique una reserva.','');
  for(const {loc,day,portion} of toReview()){
   lines.push('- ['+(state.reviewed?.[loc.id]?'x':' ')+'] '+loc.nombre+' · '+loc.zona+' · '+loc.horario,
    '  [Fuente]('+loc.url+') · [Mapa]('+mapUrl(loc)+')','  '+message(loc,day,portion));
   if(config.estados?.[loc.id])lines.push('  '+config.estados[loc.id]);
  }
 }
 function deepLink(id){
  if(id==='hotel')placeSheet(plan.a[stayId]);
  if(id==='comidas')meals();
  if(id==='cena'&&slots.has('sab_c'))mealSheet('sab_c');
  if(id==='pendientes')checklist();
 }
 return {cost,reset,option,day,dinner,render,exportGuide,deepLink};
}
