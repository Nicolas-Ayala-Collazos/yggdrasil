/* A shared calendar is editable before enumerating its decision sequences.
   It is deliberately separate from the per-branch Qwen conversation. */
function caseFromMap(){
  if(!bulk||state.consultas)return structuredClone(session.demo);
  const hito=events.map(e=>{
    const {periodo,titulo,pregunta,reaccion,tipo,restriccion}=e;
    const h={periodo,titulo,pregunta,reaccion,tipo,restriccion};
    for(const o of e.opciones){
      const {decision,efecto,aprendizaje,valores,condicional}=o;
      h[o.accion.toLowerCase()]={decision,efecto,aprendizaje,valores:valores.slice(),condicional};
    }
    return h;
  });
  return {meta:state.meta,inicio:state.inicio,contexto:session?.contexto||"",hito};
}
function caseToml(c){
  const q=v=>JSON.stringify(v).replace(/\u007f/g,"\\u007f");
  const rows=["meta = "+q(c.meta),"inicio = "+q(c.inicio)];
  if(c.contexto)rows.push("contexto = "+q(c.contexto));
  for(const h of c.hito){
    rows.push("","[[hito]]");
    for(const key of ["periodo","titulo","pregunta","reaccion","tipo","restriccion"]){
      if(h[key])rows.push(key+" = "+q(h[key]));
    }
    for(const name of ["aceptar","adaptar","continuar"])if(h[name]){
      const fields=["decision","efecto","aprendizaje","valores","condicional"].filter(k=>h[name][k]!==undefined);
      rows.push(name+" = { "+fields.map(k=>k+" = "+q(h[name][k])).join(", ")+" }");
    }
  }
  return rows.join("\n")+"\n";
}
function editBatch(){
  const body=dialog("Diseñar un lote");
  const option=()=>({decision:"",efecto:"",aprendizaje:"",valores:[5,5,5],condicional:false});
  const empty=(periodo="")=>({periodo,titulo:"",pregunta:"",reaccion:"",tipo:"ninguno",restriccion:"",continuar:option()});
  const clean=()=>({meta:"",inicio:state.inicio,hito:[empty("Día 1")]});
  let draft=caseFromMap(),index=bulk&&!state.consultas?at:0,limit=draft.hito.length;
  add(body,"p","Los hitos y preguntas son comunes a todas las rutas. Solo una restricción abre dos opciones. El cálculo combina las decisiones sin consultar a Qwen.");
  const toolbar=add(body,"div",undefined,"menuline");
  function replace(next){
    draft=next;index=0;limit=draft.hito.length;draw();
  }
  btn(toolbar,"Desde cero",()=>replace(clean()),"outlined");
  btn(toolbar,"Ejemplo de 30 años",()=>replace(structuredClone(session.demo)),"outlined");
  if(bulk&&!state.consultas)btn(toolbar,"Cargar caso actual",()=>replace(caseFromMap()),"outlined");
  const form=add(body,"div",undefined,"casebox");
  const notice=add(body,"p","","error");
  const footer=add(body,"div",undefined,"casefooter");
  const info=add(footer,"span");
  const downloadCase=btn(footer,"Guardar TOML",()=>{
    try{download("caso-yggdrasil.toml",caseToml(validated()),"application/toml");notice.textContent="";}
    catch(err){notice.textContent=err.message;}
  },"outlined");
  const calculate=btn(footer,"Calcular rutas",async()=>{
    if(running)return;
    try{
      const caso=validated();
      running=true;form.inert=toolbar.inert=true;
      calculate.disabled=downloadCase.disabled=$("close").disabled=true;
      notice.textContent="Calculando las combinaciones en el equipo…";
      const res=await fetch("/simular",{method:"POST",headers:{"Content-Type":"application/json","X-Yggdrasil":session.token},
        body:JSON.stringify({accion:"lote",caso})});
      const answer=await res.json();
      if(!res.ok)throw Error(answer.error||"No fue posible procesar el caso.");
      if(!/^\d{8}-\d{6}-\d{6}$/.test(answer.corrida))throw Error("Resultado inesperado.");
      location.assign("/"+answer.corrida);
    }catch(err){
      notice.textContent=err.message;
    }finally{
      running=false;form.inert=toolbar.inert=false;
      calculate.disabled=downloadCase.disabled=$("close").disabled=false;
    }
  },"primary");
  function validated(){
    const c=structuredClone(draft);
    c.hito=c.hito.slice(0,limit);
    if(!c.meta.trim()||!c.inicio)throw Error("Indica el objetivo y la fecha inicial.");
    let forks=0,last=-1;
    for(let j=0;j<c.hito.length;j++){
      const h=c.hito[j], label="Hito "+(j+1)+". ";
      if(!["periodo","titulo","pregunta","reaccion"].every(k=>h[k]?.trim()))throw Error(label+"Falta el periodo, título, pregunta o reacción.");
      const match=h.periodo.toLowerCase().trim().replaceAll("í","i").replaceAll("ñ","n").replaceAll("é","e");
      const units="(dias?|semanas?|mes(?:es)?|anos?|decadas?|siglos?|milenios?)";
      const reversed=match.match(new RegExp("^([0-9]{1,5}) *"+units+"$"));
      const parts=reversed?["",reversed[2],reversed[1]]:match.match(new RegExp("^"+units+" *([0-9]{1,5})$"));
      const unit=parts?.[1]?.slice(0,3);
      if(!parts&&!["inicio","origen"].includes(h.periodo.trim().toLowerCase()))throw Error(label+"Usa Día 1, Mes 6, Año 5, Década 1, Siglo 2 o Milenio 1.");
      const d=new Date(c.inicio+"T00:00:00Z");
      if(parts){
        const x=Number(parts[2]);
        if(unit==="dia"||unit==="sem")d.setUTCDate(d.getUTCDate()+x*(unit==="sem"?7:1));
        else{
          const day=d.getUTCDate();d.setUTCDate(1);
          d.setUTCMonth(d.getUTCMonth()+x*({mes:1,ano:12,dec:120,sig:1200,mil:12000}[unit])+1);
          d.setUTCDate(0);d.setUTCDate(Math.min(day,d.getUTCDate()));
        }
      }
      if(isNaN(+d)||d.getUTCFullYear()>9999||+d<=last)throw Error(label+"Comprueba el orden de las fechas. Se miden desde el mismo inicio.");
      last=+d;
      if(h.aceptar){
        forks++;
        if(!h.restriccion.trim()||!h.tipo.trim()||h.tipo.trim().toLowerCase()==="ninguno")throw Error(label+"Describe el bloqueo o desactiva la bifurcación.");
        if(h.aceptar.decision.trim()===h.adaptar.decision.trim())throw Error(label+"Distingue las dos decisiones.");
      }
      for(const opt of h.aceptar?[h.aceptar,h.adaptar]:[h.continuar]){
        if(!["decision","efecto","aprendizaje"].every(k=>opt[k]?.trim()))throw Error(label+"Completa la decisión, el efecto y la lección.");
        if(!opt.valores.every(x=>Number.isInteger(x)&&x>=0&&x<=10))throw Error(label+"Puntúa cada criterio de 0 a 10.");
      }
    }
    if(forks>24)throw Error("Divide la simulación en etapas con un máximo de 24 restricciones por lote.");
    return c;
  }
  function count(){
    const k=draft.hito.slice(0,limit).filter(h=>h.aceptar).length;
    info.textContent=plural(k,"restricción","restricciones")+" → "+(k<=24?plural(2**k,"ruta","rutas"):"máximo de 24 restricciones");
  }
  function textField(parent,obj,key,name,type="text",hint=""){
    const wrapper=add(parent,"label",name);
    const el=add(wrapper,type==="textarea"?"textarea":"input");el.value=obj[key]??"";
    if(type!=="textarea")el.type=type;
    el.placeholder=hint;el.maxLength=type==="textarea"?1000:250;
    el.oninput=()=>{obj[key]=el.value;};
    return el;
  }
  function toggle(parent,value,label,change){
    const box=add(parent,"label",undefined,"toggle");
    const el=add(box,"input");el.type="checkbox";el.checked=value;el.onchange=()=>change(el.checked);
    add(box,"span",label);
  }
  function draw(){
    form.replaceChildren();notice.textContent="";count();
    const header=add(form,"div",undefined,"caseheader");
    textField(header,draft,"meta","Objetivo");
    textField(header,draft,"inicio","Fecha inicial","date");
    textField(form,draft,"contexto","Contexto de la simulación (opcional)","textarea");
    const selectors=add(form,"div",undefined,"casepair");
    const where=add(selectors,"label","Editar hito");
    const which=add(where,"select");
    const end=add(selectors,"label","Calcular hasta");
    const until=add(end,"select");
    draft.hito.forEach((h,i)=>{
      add(which,"option",(i+1)+" · "+h.periodo+" · "+h.titulo).value=i;
      add(until,"option",(i+1)+" · "+h.periodo).value=i+1;
    });
    which.value=index;until.value=limit;
    which.onchange=()=>{index=Number(which.value);draw();};
    until.onchange=()=>{limit=Number(until.value);count();};
    const bar=add(form,"div",undefined,"menuline");
    btn(bar,"+ Añadir hito",()=>{
      draft.hito.push(empty());limit=draft.hito.length;index=limit-1;draw();
    },"outlined").disabled=draft.hito.length>=128;
    btn(bar,"Quitar del borrador",()=>{
      draft.hito.splice(index,1);index=Math.min(index,draft.hito.length-1);limit=Math.min(limit,draft.hito.length);draw();
    },"ghost").disabled=draft.hito.length<=1;
    const h=draft.hito[index];
    const pair=add(form,"div",undefined,"casepair");
    textField(pair,h,"periodo","Periodo","text","Ej. Mes 1");
    textField(pair,h,"titulo","Título");
    textField(form,h,"pregunta","Pregunta del agente","textarea");
    textField(form,h,"reaccion","Reacción hipotética","textarea");
    toggle(form,!!h.aceptar,"Hay una restricción que abre dos caminos",on=>{
      if(on){h.aceptar=h.continuar;delete h.continuar;h.adaptar=option();h.tipo="otro";}
      else{h.continuar=h.aceptar;delete h.aceptar;delete h.adaptar;h.tipo="ninguno";h.restriccion="";}
      draw();
    });
    if(h.aceptar){
      textField(form,h,"tipo","Tipo de restricción","text","Ej. tiempo, permiso o datos");
      textField(form,h,"restriccion","¿Qué impide aceptar la propuesta?","textarea");
    }
    const cards=h.aceptar?add(form,"div",undefined,"comparegrid"):form;
    for(const key of h.aceptar?["aceptar","adaptar"]:["continuar"]){
      const o=h[key];const card=add(cards,"div",undefined,"comparison");
      add(card,"h3",key[0].toUpperCase()+key.slice(1));
      textField(card,o,"decision","Decisión","textarea");
      textField(card,o,"efecto","Efecto esperado","textarea");
      textField(card,o,"aprendizaje","Lección para el agente","textarea");
      const metrics=add(card,"div",undefined,"metrics");
      ["Avance","Ajuste","Viabilidad"].forEach((name,k)=>{
        const el=textField(metrics,o.valores,k,name,"number");
        el.min=0;el.max=10;el.step=1;el.oninput=()=>o.valores[k]=el.valueAsNumber;
      });
      toggle(card,!!o.condicional,"Requiere una condición pendiente",v=>o.condicional=v);
    }
    add(form,"p","Puntúa de 0 a 10. La aceptación de una restricción de permiso, seguridad o tipo legal siempre será condicional.");
    add(form,"p","Solo se guarda lo incluido en «Calcular hasta». Cambiar de plantilla sustituye el borrador local. Las corridas previas se conservan.");
  }
  draw();
}
