"""Informe reproducible por corrida. Usa el tiempo ya registrado, sin volver a simular."""
from __future__ import annotations

import calendar
from math import log2
from collections import Counter
from datetime import date
from html import escape
from pathlib import Path

import pyarrow as pa
import pyarrow.parquet as pq

if __package__:
    from .tiempo import WEIGHTS, path_choices
else:
    from tiempo import WEIGHTS, path_choices

ASSETS = Path(__file__).resolve().parents[1]/"assets"


def num(x):
    return f"{x:,}".replace(",", ".")


def duration(start, end):
    a,b = date.fromisoformat(start), date.fromisoformat(end)
    def plus(m):
        years,month = divmod(a.month-1+m,12)
        year = a.year + years
        return date(year,month+1,min(a.day,calendar.monthrange(year,month+1)[1]))
    months = 12*(b.year-a.year)+b.month-a.month
    if plus(months)>b:
        months -= 1
    values = [(months//12,"año","años"),(months%12,"mes","meses"),((b-plus(months)).days,"día","días")]
    return " ".join(f"{n} {single if n==1 else plural}" for n,single,plural in values if n) or "0 días"


def clock_text(seconds):
    if seconds is None:
        return "Sin registro"
    if seconds < .001:
        return "< 1 ms"
    if seconds < 1:
        return str(round(seconds*1000))+" ms"
    return f"{seconds:.3f}".replace(".",",")+" s"


def levels(events, state):
    """Distinguish shared constraints, simultaneous forks and unique live dialogues."""
    bulk = state["modo"] == "lote"
    population = 1
    viable = 0 if state.get("condicional_previa") else 1
    blocked = set()
    result = []
    for i, label in enumerate(state["periodos"]):
        group = [e for e in events if e["nivel"]==i]
        if not group or (not bulk and len(group)!=population) or (bulk and len(group)!=1):
            raise ValueError(f"Inconsistencia entre ramas e intercambios en {label}.")
        e = group[0]
        forks = [h for h in group if len(h["opciones"])==2]
        new = len(forks)*(population if bulk else 1)
        if bulk:
            viable *= sum(not o["condicional"] for o in e["opciones"])
        else:
            following = set()
            viable = 0
            for h in group:
                inherited = h["id"] in blocked or state.get("condicional_previa",False)
                for o in h["opciones"]:
                    if inherited or o["condicional"]:
                        following.add(o["siguiente"])
                    else:
                        viable += 1
            blocked = following
        result.append(dict(hito=i+1, periodo=label, fecha=e["fecha"], salto_dias=e["salto"],
                           dias=e["dias"], dias_con_historia=e["dias"]+state.get("dias_previos",0),
                           titulo=e["titulo"] if len(group)==1 else f"{len(group)} diálogos",
                           restricciones=len(forks), entradas=population, nuevas=new,
                           universos=population+new, sin_condiciones=viable,
                           condicionales=population+new-viable))
        if state.get("consultas"):
            if not state["restricciones"] and state["sin_plan"]:
                viable=0
                result[-1].update(sin_condiciones=0,condicionales=0,sin_plan=1)
            result[-1].update(turno=e["turno"], preguntas=1+e["adicionales"],
                              acumuladas=e["turno"]+e["adicionales"], caso_fijo=state["caso_fijo"])
        population += new
    if (population!=state["universos"] or viable!=state["viables"]
        or sum(r["restricciones"] for r in result)!=state["restricciones"]
        or sum(r["nuevas"] for r in result)!=state["bifurcaciones"]
        or sum(r["salto_dias"] for r in result)!=result[-1]["dias"]):
        raise ValueError("El calendario y los totales del grafo no coinciden con el estado.")
    return result


def winner_score(events,state,criterion):
    uid = state["ganadores"][criterion]
    rows = list(path_choices(events,state["modo"],uid,state["universos"]))
    scores = [0]*4
    for i,(_,o) in enumerate(rows):
        for j,x in enumerate(o["valores"]):
            scores[j] += 10*x
        if state["modo"]=="lote":
            fit = o["valores"][1]*10
            scores[3] = fit if i==0 else (3*scores[3]+fit+2)//4
        else:
            scores[3] += o["similitud"]
    if state["modo"]=="lote":
        scores[3] *= len(rows)
    raw = sum(x*w for x,w in zip(scores,WEIGHTS[criterion]))
    points = ((raw+5*len(rows))//(10*len(rows)))/10
    return "U"+num(uid), f"{points:.1f}".replace(".",",")+" / 100"


def report_parts(state,events):
    data=levels(events,state)
    inquiry = state.get("consultas")
    last=data[-1]
    bulk=state["modo"]=="lote"
    elapsed=duration(state["inicio"],last["fecha"])
    seconds=clock_text(state.get("segundos_calculo"))
    ranked=[(label,*winner_score(events,state,i)) for i,label in enumerate(("Equilibrio","Afinidad","Viabilidad"))]
    category=Counter(e["tipo"] for e in events if e["restriccion"])
    categories=" · ".join(f"{key.capitalize()} ({v})" for key,v in category.most_common()) or "Sin restricciones"
    cards=[("Universos finales",num(state["universos"])),("Restricciones",num(state["restricciones"])),
           ("Hitos",num(len(data))),("Tiempo simulado",elapsed),("Tiempo de cálculo",seconds)]
    days = "1 día simulado" if last["dias"]==1 else num(last["dias"])+" días simulados"
    split = "1 bifurcación" if state["bifurcaciones"]==1 else num(state["bifurcaciones"])+" bifurcaciones"
    def counted(count, singular, plural):
        return num(count)+" "+(singular if count==1 else plural)
    viable=counted(state["viables"],"ruta","rutas")
    pending=counted(state["universos"]-state["viables"],"ruta condicional","rutas condicionales")
    notes=[f"Calendario del {state['inicio']} al {last['fecha']} ({days}). "
           f"La simulación parte de una línea y registra {split} en total.",
           f"Hay {viable} sin condiciones pendientes y {pending}."]
    if inquiry:
        notes = [state["caso_fijo"], f"La conversación abarca {elapsed} virtuales, con "
            f"{num(state['preguntas'])} preguntas en {len(data)} hitos. Los periodos del mapa son hitos de consulta.",
            f"Hay {split}, {num(state['planes'])} planes de catálogo y {num(state['sin_plan'])} universos "
            f"sin plan compatible. Los sí pendientes de la referencia U{state['referencia']} son hipótesis.",
            state["metodo"]]
    elif bulk:
        notes.append("Cada restricción compartida divide todas las líneas que alcanzan esa fecha. "
                     "Los resultados combinan decisiones predefinidas con valores hipotéticos.")
    else:
        exchanges=counted(state["eventos"],"intercambio","intercambios")
        dates=counted(len(data),"fecha","fechas")
        notes.append(f"Qwen simuló {exchanges} de diálogo en {dates}. "
                     "Las restricciones se cuentan en la rama donde se detectaron.")
    if state.get("dias_previos"):
        notes.append(f"La corrida hereda {num(state['dias_previos'])} días de U{num(state['universo_origen'])}. "
                     f"El total con esa historia es de {num(last['dias_con_historia'])} días.")
    if state.get("pendientes"):
        notes.append("Hitos sin simular por el límite de intercambios: "+", ".join(state["pendientes"])+".")
    method=("El reloj de cálculo mide el procesamiento registrado hasta guardar el grafo. "
            "Excluye la elaboración del mapa y del informe. El tiempo simulado se cuenta una vez para todas las ramas.")
    if not state["viables"] and not inquiry:
        method += " Todas las rutas son condicionales y requieren revisión."
    best="Las puntuaciones dependen de los supuestos de esta corrida. Ninguna predicción concede permisos ni confirma preferencias."
    # The Markdown and HTML versions are produced from the very same values.
    html=[]
    md=["# Informe de Yggdrasil", "", state["meta"], "", f"Corrida {state['corrida']}", ""]
    def section(tag,title):
        html.append('<section class="rep-sheet"><div class="rep-brand">YGGDRASIL <span>'+escape(tag)+
                    '</span></div><h2>'+escape(title)+'</h2>')
    def paragraph(text):
        html.append("<p>"+escape(text)+"</p>")
        md.extend([text,""])
    def end():
        html.append('<div class="rep-foot">Yggdrasil · '+escape(state["corrida"])+' · '+
                    ('Lote de escenarios' if bulk else 'Diálogo local')+'</div></section>')
    def jump(text, hito, first=1, last_uid=None, css=""):
        last_uid=last_uid if last_uid is not None else state["universos"]
        preferred=state["ganadores"][0]
        dest=preferred if first<=preferred<=last_uid else first
        return (f'<button type="button" class="rep-jump{css}" data-hito="{int(hito)}" '
                f'data-first="{int(first)}" data-last="{int(last_uid)}" data-dest="{int(dest)}" '
                'title="Abrir en el mapa">'+escape(text)+'</button>')
    def table(titles,rows,cls,offset=0):
        html.append('<div class="rep-scroll"><table class="'+cls+'"><thead><tr>'+
                    ''.join("<th>"+escape(t)+"</th>" for t in titles)+'</tr></thead><tbody>')
        md.extend([" | ".join(titles)," | ".join("---" for t in titles)])
        for i,row in enumerate(rows):
            cells=[escape(x) for x in row]
            if cls=="rep-rank":
                uid=state["ganadores"][i]
                cells[1]=jump(row[1],len(data),uid,uid)
            elif cls=="rep-timeline":
                cells[0]=jump(row[0],offset+i+1)
            html.append("<tr>"+"".join("<td>"+x+"</td>" for x in cells)+"</tr>")
            md.append(" | ".join(x.replace("|","\\|").replace("\n"," ") for x in row))
        html.append("</tbody></table></div>")
        md.append("")

    section("01 / Resumen de la simulación",state["meta"])
    html.append('<div class="rep-metrics">')
    for label,text in cards:
        html.append("<div><small>"+escape(label)+"</small><strong>"+escape(text)+"</strong></div>")
        md.append(f"- **{label}** — {text}")
    html.append("</div>")
    md.append("")
    for t in notes:paragraph(t)
    html.append("<h3>Crecimiento de los universos</h3>")
    # The bar length uses log2, since totals can range from 1 to 16,777,216.
    limit=max(1,log2(last["universos"]))
    html.append('<div class="rep-chart" aria-label="Universos por hito en escala logarítmica">')
    for r in data:
        scale=round(6+94*log2(r["universos"])/limit,2)
        html.append(f'<i style="height:{min(scale,100)}%" title="'+escape(r["periodo"]+" · "+num(r["universos"]))+'"></i>')
    html.append('</div><div class="rep-axis"><span>'+escape(data[0]["periodo"])+
                '</span><span>Un hito por barra · escala logarítmica</span><span>'+escape(last["periodo"])+'</span></div>')
    if inquiry:
        paragraph("Consulta el cuaderno para filtrar por respuestas, comparar precios y guardar recomendaciones."
                  if state["planes"] else "Consulta el cuaderno de preguntas y recomendaciones.")
        html.append('<a class="rep-notebook" href="consultas.html">Abrir preguntas y recomendaciones</a>')
        md.append("[Cuaderno de consultas](consultas.html) · [Recomendaciones](recomendaciones.md)\n")
    else:
        html.append("<h3>Mejor recorrido por criterio</h3>")
        md.extend(["## Mejor recorrido por criterio",""])
        table(["Criterio","Universo","Puntuación"],ranked,"rep-rank")
        paragraph(best)
    html.append('<div class="rep-note">')
    paragraph(method)
    html.append("</div>")
    end()

    md.extend(["## Calendario",""])
    for offset in range(0,len(data),28):
        section("02 / Evolución temporal","Hitos y nacimiento de líneas")
        if inquiry:
            paragraph("El calendario avanza con la conversación. El caso permanece fijo.")
            table(["Hito","Tema","Preguntas","Acum.","Nuevas ramas","Universos"],
                  [(r["periodo"],r["titulo"],num(r["preguntas"]),num(r["acumuladas"]),
                    num(r["nuevas"]),num(r["universos"])) for r in data[offset:offset+28]],"rep-timeline",offset)
            paragraph("Límites del chat · "+categories)
            end()
            continue
        html.append('<p>«+ días» indica el salto desde la fecha anterior y «Acum.» los días desde el inicio. «Nuevas» cuenta los universos que se abren en esa fecha. «Total» incluye los anteriores.</p>')
        table(["Hito","Tema","Fecha","+ días","Acum.","Nuevas","Total","Sin condición"],
              [(r["periodo"],r["titulo"],r["fecha"],num(r["salto_dias"]),num(r["dias"]),
                num(r["nuevas"]),num(r["universos"]),num(r["sin_condiciones"])) for r in data[offset:offset+28]],
              "rep-timeline",offset)
        paragraph("Restricciones por tipo · "+categories)
        end()
    obstacles=[e for e in events if e["restriccion"]]
    ongoing=[e for e in events if not e["restriccion"]]
    md.extend(["## Restricciones y decisiones",""])
    if not obstacles:
        md.extend(["Sin restricciones detectadas. La línea sigue sin bifurcaciones.",""])
    for branching,group in ((True,obstacles),(False,ongoing)):
        heading="Restricciones y decisiones" if branching else "Preguntas y decisiones sin bifurcación"
        if not branching and group:
            md.extend(["## "+heading,""])
        tag=("03" if branching or not obstacles else "04")+" / "+heading
        for index,e in enumerate(group):
            if index%4==0:
                first_num,stop=index+1,min(index+4,len(group))
                kind="Bloqueo" if branching else "Continuación"
                if first_num!=stop:
                    kind="Bloqueos" if branching else "Continuaciones"
                number=str(first_num) if first_num==stop else f"{first_num} a {stop}"
                section(tag,f"{kind} {number} de {len(group)}")
            r=data[e["nivel"]]
            first,last_uid=(1,state["universos"]) if bulk else (
                e["opciones"][0]["primero"],e["opciones"][-1]["ultimo"])
            if bulk and branching:
                scope=num(r["nuevas"])+" líneas nuevas" if r["nuevas"]!=1 else "1 línea nueva"
            elif bulk:
                scope=num(r["universos"])+" líneas" if r["universos"]!=1 else "1 línea"
            else:
                scope=f"U{num(first)}"+(f" a U{num(last_uid)}" if first!=last_uid else "")
            heading_detail=e["tipo"] if branching else ("Consulta" if inquiry else e["fecha"])
            head=f"{index+1:02} · {e['periodo']} · {e['titulo']} · {heading_detail} · {scope}"
            md.extend(["### "+head,"",e["pregunta"],""])
            cls="rep-case" if branching else "rep-continuation"
            html.append('<article class="rep-event '+cls+'"><div class="rep-tag">'+escape(head)+
                        jump("Ver en el mapa",r["hito"],first,last_uid," rep-maplink")+'</div>')
            html.append("<h4>"+escape(e["pregunta"])+"</h4>")
            if inquiry:
                paragraph(e["reaccion"])
                if branching:
                    paragraph(e["restriccion"]+" "+e["origen"])
            elif branching:
                paragraph(e["restriccion"])
            else:
                paragraph("Respuesta simulada · "+e["reaccion"])
            for opt in e["opciones"]:
                label=opt["accion"]+(" (condicional)" if opt["condicional"] else "")
                decision=opt["decision"].strip()
                if decision and not decision.endswith((".","?","!","…")):
                    decision+="."
                html.append("<p><b>"+escape(label)+"</b> · "+escape(decision)+
                            ' <span class="rep-impact">'+escape("" if inquiry and not branching else opt["efecto"])+"</span></p>")
                md.extend(["**"+label+"** — "+decision+" "+("" if inquiry and not branching else opt["efecto"]),""])
                if not branching and not inquiry:
                    paragraph("Aprendizaje propuesto · "+opt["aprendizaje"])
            html.append("</article>")
            if index%4==3 or index==len(group)-1:end()
    return data,"".join(html),"\n".join(md)+"\n"


def build_report(folder,events,state):
    data,body,md=report_parts(state,events)
    css=(ASSETS/"informe.css").read_text("utf8")
    html=('''<!doctype html><html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'">
<title>Yggdrasil · Informe de simulación</title><style>'''+css+
          '''</style></head><body class="rep-page"><div class="rep-bar">
<button onclick="window.print()">Imprimir o guardar PDF</button></div><main class="report-paper">'''+
          body+'''</main><script>
document.addEventListener("click",event=>{
  const action=event.target.closest(".rep-jump");
  if(!action)return;
  const {hito,dest}=action.dataset;
  const live=location.protocol==="http:" && location.hostname==="127.0.0.1" && /^[/][0-9]{8}-[0-9]{6}-[0-9]{6}[/]reporte[.]html$/.test(location.pathname);
  const target=live?location.pathname.split("/reporte.html")[0]:"arbol.html";
  location.href=target+"#u="+dest+"&h="+hito+"&vista=arbol&modo=4d";
});
</script></body></html>''')
    (folder/"reporte.html").write_text(html,encoding="utf8")
    (folder/"reporte.md").write_text(md,encoding="utf8")
    pq.write_table(pa.Table.from_pylist(data),folder/"hitos.parquet",compression="zstd")
    return body,md
