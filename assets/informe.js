function openReport(){
  const body=dialog("Informe de la simulación");
  $("modal").classList.add("rep-open");
  $("modal").addEventListener("close",()=>$("modal").classList.remove("rep-open"),{once:true});
  const buttons=add(body,"div",undefined,"rep-bar");
  const table=btn(buttons,"Explorar universos",()=>{switchView(!paper.hidden);});
  btn(buttons,"Guardar Markdown",()=>download("Yggdrasil-"+state.corrida+"-reporte.md",reportData[1],"text/markdown"));
  btn(buttons,"Imprimir o guardar PDF",()=>{switchView(false);window.print();});
  const paper=add(body,"div",undefined,"report-paper");
  // Python renders the template and escapes all scenario text before insertion.
  paper.innerHTML=reportData[0];
  const book=paper.querySelector(".rep-notebook");
  if(book)book.href=bookLink();
  paper.onclick=event=>{
    const action=event.target.closest(".rep-jump");
    if(!action)return;
    const {first,last,dest,hito}=action.dataset;
    const target=(+first<=uid&&uid<=+last)?uid:+dest;
    $("modal").close();
    openUniverse(target,+hito-1);
  };
  const explorer=add(body,"section",undefined,"rep-index");
  explorer.hidden=true;
  function switchView(show){
    paper.hidden=show;explorer.hidden=!show;
    table.textContent=show?"Volver al informe":"Explorar universos";
    $("modal").scrollTop=0;
    if(show&&!explorer.children.length)universeTable(explorer);
  }
}
function universeTable(box){
  const current=route[at];
  const pageSize=12;
  let left=1,right=n,first=1;
  add(box,"h3","Universos finales");
  add(box,"p",state.consultas?"Las respuestas Sí y No son hipotéticas. Pulsa un universo para consultar las recomendaciones.":"Cada fila es un recorrido completo. Las tres puntuaciones están sobre 100. Selecciona el número de universo para revisar sus preguntas y decisiones en el mapa.");
  const range=add(box,"select");range.setAttribute("aria-label","Familia de universos");
  const choices=[["Todos los universos",1,n,uid],["Misma ruta hasta "+current.e.periodo,current.left,current.right,uid]];
  if(current.alt)choices.push(["Decisión opuesta en "+current.e.periodo,current.alt.first,current.alt.last,current.alt.uid]);
  choices.forEach(([name,l,r],i)=>{add(range,"option",name+" · "+num(r-l+1)).value=i;});
  const buttons=add(box,"div",undefined,"menuline");
  const field=add(buttons,"input");field.inputMode="numeric";field.setAttribute("aria-label","Ir al universo número");
  btn(buttons,"Buscar",find,"primary");
  const error=add(box,"p","","error");
  const controls=add(box,"div",undefined,"rep-pager");
  const back=btn(controls,"← Anteriores",()=>{first-=pageSize;renderList();},"outlined");
  const position=add(controls,"span");
  const more=btn(controls,"Siguientes →",()=>{first+=pageSize;renderList();},"outlined");
  const scroll=add(box,"div",undefined,"rep-scroll");
  const list=add(scroll,"table");
  const head=add(add(list,"thead"),"tr");
  for(const key of state.consultas?["Universo","Límites","Sí","No","Supuestos"]:["Universo","Bloqueos","Aceptar","Adaptar","Equilibrio","Afinidad","Viabilidad","Condición"])add(head,"th",key);
  const rows=add(list,"tbody");
  add(box,"p","Los filtros muestran familias de rutas que comparten el mismo pasado. Para imprimir se usa el informe global. Usa Exportar ruta para guardar el detalle individual.");
  function renderList(highlight){
    rows.replaceChildren();
    const stop=Math.min(right,first+pageSize-1);
    position.textContent=uName(first)+" a "+uName(stop)+" · "+num(right-left+1)+" en la selección";
    back.disabled=first<=left;more.disabled=stop>=right;
    for(let id=first;id<=stop;id++){
      const p=resolve(id),end=p.at(-1);
      const forks=p.filter(r=>r.alt).length, yes=p.filter(r=>["Aceptar","Sí"].includes(r.o.accion)).length;
      const tr=add(rows,"tr");
      tr.classList.toggle("rep-selected",id===(highlight||uid));
      const b=btn(add(tr,"td"),uName(id),()=>{$("modal").close();openUniverse(id);},"rep-open-route");
      b.title="Ver este universo en el hito "+(at+1);
      for(const label of [forks,yes,forks-yes,...(state.consultas?[]:end.scores.map(num)),end.pending?"Pendiente":"Ninguna"])add(tr,"td",label);
    }
  }
  function find(){
    const value=field.value.trim().replace(/^U/i,"").replace(/[. ,]/g,"");
    if(!/^\d+$/.test(value)||+value<left||+value>right){
      error.textContent="Elige un universo entre "+num(left)+" y "+num(right)+".";return;
    }
    error.textContent="";
    first=left+Math.floor((+value-left)/pageSize)*pageSize;
    renderList(+value);
  }
  field.onkeydown=e=>{if(e.key==="Enter"){e.preventDefault();find();}};
  range.onchange=()=>{
    const item=choices[Number(range.value)];
    left=item[1];right=item[2];field.value=item[3];find();
  };
  range.onchange();
}
document.getElementById("report").onclick=openReport;
