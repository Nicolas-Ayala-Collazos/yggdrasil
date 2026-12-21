"""Consultas simuladas sobre un caso fijo. El reloj mide preguntas, no vigencia de precios."""
from __future__ import annotations

import argparse
import itertools
import json
import math
import re
import time
import tomllib
from datetime import date, timedelta
from pathlib import Path
from urllib.parse import urlsplit

import numpy as np
import pyarrow as pa
import pyarrow.parquet as pq

if __package__:
    from . import escala, motor
    from .tiempo import ROOT, new_folder, store_graph, write_state, calendar_rows
    from .vista import render, ASSETS
    from .informe import num
else:
    import escala
    import motor
    from tiempo import ROOT, new_folder, store_graph, write_state, calendar_rows
    from vista import render, ASSETS
    from informe import num

METHOD = ("Lote de preguntas del usuario hipotético con respuestas preparadas y comparaciones calculadas. "
          "Sí y No son supuestos sobre lo que el chat no puede ver, verificar o hacer. "
          "El reloj de conversación no cambia las fechas del caso. No ejecuta acciones externas.")
PROFILES = ("ahorro", "equilibrio", "comodidad")
LIMITS = ("ver", "verificar", "hacer")
text = escala.string


def read(path):
    return tomllib.loads(Path(path).read_text(encoding="utf-8-sig"))


def integer(value, lo=0, hi=10**12):
    if type(value) is not int or not lo <= value <= hi:
        raise ValueError(f"Se requiere un entero entre {lo} y {hi}.")
    return value


def ident(item, name="id"):
    code = text(item, name)
    if not re.fullmatch("[a-z][a-z0-9_]{0,39}", code):
        raise ValueError(f"Identificador inválido {code}.")
    return code


def refs(item, key, valid):
    raw = item.get(key, [])
    if not isinstance(raw, list) or any(x not in valid for x in raw):
        raise ValueError(f"Referencia inválida en {key} de {item.get('id', '')}.")
    return set(raw)


def prepare(case, facts):
    start = date.fromisoformat(str(case["inicio"]))
    questions = case["consulta"]
    dates = calendar_rows(start, [text(q, "periodo") for q in questions])
    keys, pending, events = [], [], []
    for q, when in zip(questions, dates):
        key = ident(q, "clave") if "clave" in q else ""
        title, question, answer = (text(q, k) for k in ("titulo", "pregunta", "respuesta"))
        kind, limit, check = "ninguno", "", ""
        if key:
            if key in keys:
                raise ValueError(f"Ya se planteó {key}. Reutiliza su respuesta.")
            keys.append(key)
            kind, limit, check = (text(q, k) for k in ("tipo", "limite", "comprobar"))
            if kind not in LIMITS or text(q,"si").casefold() == text(q,"no").casefold():
                raise ValueError(f"{key} necesita un límite de capacidad y dos recomendaciones distintas.")
            if key in facts:
                fact = facts[key]
                if type(fact["valor"]) is not bool:
                    raise ValueError(f"{key} requiere un valor booleano y fuente.")
                selected = "si" if fact["valor"] else "no"
                source = text(fact, "fuente") + ((" · " + str(fact["fecha"])) if fact.get("fecha") else "")
                answer = "Dato aportado (" + source + ") — " + ("Sí" if fact["valor"] else "No")
                alternatives = [("Continuar", q[selected])]
                limit, kind = "", "ninguno"
            else:
                pending.append(key)
                alternatives = [("Sí", q["si"]), ("No", q["no"])]
        else:
            if set(q) & {"limite","tipo","si","no","comprobar"}:
                raise ValueError("Para bifurcar hace falta una clave y un límite de capacidad.")
            alternatives = [("Continuar", text(q,"recomendacion"))]
        opts = []
        for label, advice in alternatives:
            effect = answer
            if limit:
                effect = (q.get("efecto_si") or "Se habilitan las opciones que dependían de esta condición.") if label=="Sí" else (
                    q.get("efecto_no") or "Se excluyen las opciones que requieren esta condición.")
            opts.append(dict(accion=label, decision=advice, efecto=effect,
                             aprendizaje=advice, condicional=bool(limit), valores=[5,5,5]))
        events.append(dict(**when, id=len(events)+1, titulo=title, pregunta=question,
                           reaccion=answer, origen=check or "Caso fijo", tipo=kind,
                           restriccion=limit, clave=key, opciones=opts))
    if set(facts)-set(keys):
        raise ValueError("La corrección contiene claves ajenas al caso.")
    if len(pending)>24:
        raise ValueError("Divide el análisis en etapas de hasta 24 límites pendientes.")
    return start, events, keys, pending


def catalog(case, keys):
    units = integer(case.get("unidad", 1), 1, 10**9)
    margin = integer(case.get("margen", 0), 0, 100)
    groups = case.get("grupo", [])
    base = case.get("base", [])
    if "personas" in case:
        integer(case["personas"],1,1000000)
    if len(base)>64:
        raise ValueError("Simplifica a 64 costes comunes como máximo.")
    for item in base:
        text(item,"nombre")
        integer(item["importe"])
    fixed = sum(x["importe"] for x in base)
    names, options = {}, {}
    for i,g in enumerate(groups):
        group = ident(g)
        if group in names or group == "total" or not g["opcion"]:
            raise ValueError(f"Grupo vacío, reservado o repetido «{group}».")
        names[group] = i
        text(g,"nombre")
        for o in g["opcion"]:
            code = ident(o)
            if code in options:
                raise ValueError("Opciones duplicadas. Usa identificadores únicos.")
            options[code] = o
            text(o,"nombre")
            text(o,"detalle")
            integer(o["importe"])
            for field in PROFILES[1:]:
                integer(o.get(field, 0), 0, 1000)
            refs(o,"requiere",keys)
    for o in options.values():
        refs(o,"excluye",options)
        refs(o,"junto",options)
    for link in case.get("fuente",[]):
        url = urlsplit(text(link,"url"))
        if url.scheme != "https" or not url.hostname:
            raise ValueError("Usa enlaces de fuentes HTTPS.")
        text(link,"nombre")
    if len(groups)>32 or math.prod(len(g["opcion"]) for g in groups)>200000:
        raise ValueError("Separa el catálogo en familias de hasta 200.000 combinaciones y 32 grupos.")
    for q in case["consulta"]:
        if "revisar" in q and q["revisar"] not in {*names,"total"}:
            raise ValueError("Grupo de comparación desconocido.")
    if not groups and not base:
        if any("revisar" in q for q in case["consulta"]):
            raise ValueError("Revisar exige un catálogo o costes de base.")
        return names, options, [], units
    plans = []
    for selection in itertools.product(*(g["opcion"] for g in groups)):
        ids = tuple(o["id"] for o in selection)
        if any(set(o.get("excluye",[])).intersection(ids) or
               not set(o.get("junto",[])).issubset(ids) for o in selection):
            continue
        cost = fixed + sum(o["importe"] for o in selection)
        total = (cost*(100+margin)+50)//100
        needed = sorted({k for o in selection for k in o.get("requiere",[])}, key=keys.index)
        scores = [0]+[sum(o.get(k,0) for o in selection) for k in PROFILES[1:]]
        plans.append(dict(plan=len(plans)+1, opciones=list(ids), requisitos=needed, subtotal=cost,
                          total=total, equilibrio=scores[1], comodidad=scores[2]))
    if not plans:
        raise ValueError("El catálogo no contiene combinaciones compatibles.")
    return names, options, plans, units


def order(p, profile, units):
    return (p["total"]-units*p.get(profile,0), p["total"], p["plan"])


def masks(plans, pending, facts):
    """Un bit por plan. Las intersecciones sólo retiran lo que requiere un No."""
    all_bits = (1<<len(plans))-1
    disabled = {k for k,v in facts.items() if not v["valor"]}
    active = all_bits
    blocked = dict.fromkeys(pending,0)
    for i,p in enumerate(plans):
        if disabled.intersection(p["requisitos"]):
            active &= ~(1<<i)
        for key in p["requisitos"]:
            if key in blocked:
                blocked[key] |= 1<<i
    return active, blocked


def scenario_rows(plans, pending, facts, units):
    """Orden de hojas idéntico al del visor. Desempate por coste e identificador."""
    by_profile = [sorted(plans,key=lambda p:order(p,k,units)) for k in PROFILES]
    masks_by_rank = [masks(rows,pending,facts) for rows in by_profile]
    def walk(depth, bits):
        if depth == len(pending):
            result = [w.bit_count() for w in bits[:1]]
            for b, items in zip(bits,by_profile):
                result.append(items[(b & -b).bit_length()-1]["plan"] if b else 0)
            yield result
            return
        yield from walk(depth+1, bits)
        key = pending[depth]
        yield from walk(depth+1, [b & ~m[1][key] for b,m in zip(bits,masks_by_rank)])
    yield from walk(0,[m[0] for m in masks_by_rank])


def python_batches(plans, pending, facts, units):
    iterator = scenario_rows(plans, pending, facts, units)
    while rows := list(itertools.islice(iterator, motor.BATCH)):
        yield np.array(rows, dtype=np.int32)


def store_worlds(folder, plans, pending, facts, units, binary=None):
    target = folder/"universos.parquet"
    fields = ["universo","codigo","condicional","aceptadas","planes",*PROFILES]
    iterator = (motor.batches(binary, plans, pending, facts, units) if binary else
                python_batches(plans, pending, facts, units))
    counts = [0,0]
    with pq.ParquetWriter(target, pa.schema([(k,pa.bool_() if k=="condicional" else pa.int32())
                                           for k in fields]), compression="zstd") as writer:
        for arr in iterator:
            offset = counts[0]
            codes = np.arange(offset,offset+len(arr),dtype=np.int32)
            yes = np.array([len(pending)-int(c).bit_count() for c in codes],dtype=np.int32)
            cols = [codes+1,codes,np.full(len(arr),bool(pending)),yes,*arr.T]
            writer.write_table(pa.table(cols,names=fields))
            counts[0] += len(codes)
            counts[1] += int(np.count_nonzero(arr[:,0]==0))
    return counts

def evolution(folder, events, keys, defaults):
    """Índice de prefijos. Lo aún no consultado solo utiliza la evidencia inicial."""
    if not keys:
        return
    n = len(keys)
    start_code = sum(1 << (n-i-1) for i,k in enumerate(keys) if k in defaults)
    levels = [e["id"] for e in events if e["restriccion"]]
    bits = np.arange(n-1,-1,-1,dtype=np.int32)
    shifts = np.left_shift(1,bits)
    reference = start_code
    table = pq.ParquetFile(folder/"universos.parquet")
    fields = ["hito","primero","ultimo","referencia","planes",*PROFILES]
    with pq.ParquetWriter(folder/"evolucion.parquet",pa.schema([(k,pa.int32()) for k in fields]),
                          compression="zstd") as writer:
        for batch in table.iter_batches(batch_size=32768):
            cols = {k:v.to_numpy(zero_copy_only=False)
                                                     for k,v in zip(batch.schema.names,batch.columns)}
            codes = cols["codigo"]
            slices = []
            for h,step in zip(levels,shifts):
                offset = (reference-int(codes[0])) % int(step)
                if offset>=len(codes):
                    continue
                ix = slice(offset,None,int(step))
                selected = codes[ix]
                first = selected - selected%step
                slices.append(pa.table([np.full(len(first),h,dtype=np.int32),first+1,first+step,selected+1,
                                         *(cols[k][ix] for k in fields[4:])],names=fields))
            if slices:
                writer.write_table(pa.concat_tables(slices))


def money(n, symbol="$"):
    return symbol+num(n)


def comparisons(case, events, plans, names, options, facts):
    """Subconsultas únicas. Se comparan políticas, no se cuentan como nuevas ramas."""
    blocked = {k for k,v in facts.items() if not v["valor"]}
    usable = [p for p in plans if not blocked.intersection(p["requisitos"])]
    fmt = lambda x: money(x,case.get("simbolo","$"))
    for q,e in zip(case["consulta"],events):
        key = q.get("revisar")
        if not key:
            continue
        i = names.get(key)
        best = {}
        if key!="total":
            for p in usable:
                ids = p["opciones"]
                family = tuple(ids[:i]+ids[i+1:])
                if family not in best or (p["total"],p["plan"]) < (best[family]["total"],best[family]["plan"]):
                    best[family] = p
        for p in usable:
            ids, pid, total = p["opciones"], p["plan"], p["total"]
            if key=="total":
                prompt = f"¿Cuánto necesito para P{pid} con todo lo elegido?"
                result = f"Prever {fmt(total)} con margen sobre {fmt(p['subtotal'])}."
                other, diff = 0,0
            else:
                ref = best[tuple(ids[:i]+ids[i+1:])]
                if ref==p:
                    continue
                other = ref["plan"]
                diff = total-ref["total"]
                a,b = (options[k]["nombre"] for k in (ids[i],ref["opciones"][i]))
                prompt = f"En P{other}, ¿qué cambia si paso de {b} a {a}?"
                result = (f"P{pid} cuesta {fmt(total)}. " +
                          (f"Si P{other} es viable, cuesta {fmt(diff)} menos." if diff else "Cuestan lo mismo.") +
                          " "+options[ids[i]]["detalle"])
            for candidate in ([p,ref] if other else [p]):
                needed = [k for k in candidate["requisitos"] if k not in facts]
                if needed:
                    result += f" P{candidate['plan']} requiere " + ", ".join(needed) + "."
            yield dict(hito=e["id"], periodo=e["periodo"], tema=key, plan=pid, referencia=other,
                       diferencia=diff, pregunta=prompt, recomendacion=result)


def persist_questions(folder, case, events, plans, names, options, facts):
    details = []
    grouped = {}
    for row in comparisons(case,events,plans,names,options,facts):
        grouped.setdefault(row["hito"],[]).append(row)
    compact = []
    primary = []
    for e in events:
        i = e["id"]
        follow = grouped.get(i,[])
        e["turno"] = len(details)+1
        e["adicionales"] = len(follow)
        for o in e["opciones"]:
            primary.append(dict(hito=i,turno=e["turno"],periodo=e["periodo"],clave=e["clave"],
                                pregunta=e["pregunta"], respuesta=e["reaccion"],limite=e["restriccion"],
                                supuesto=o["accion"],recomendacion=o["decision"],efecto=o["efecto"],comprobar=e["origen"]))
        details.append(dict(hito=i,periodo=e["periodo"],tema="consulta",plan=0,referencia=0,diferencia=0,
                            pregunta=e["pregunta"],recomendacion=" · ".join(
                                o["accion"]+" — "+o["decision"] for o in e["opciones"])))
        for row in follow:
            compact.append([i,row["plan"],row["referencia"],row["tema"],len(details)+1])
            details.append(row)
    # Las preguntas de detalle se distribuyen dentro del intervalo del tema.
    # Un día puede tener varios turnos. Nunca se altera la fecha del caso.
    for n,row in enumerate(details,1):
        row["turno"] = n
        e = events[row["hito"]-1]
        interval = events[e["id"]]["salto"] if e["id"] < len(events) else 0
        days = (n-e["turno"]) * interval // (e["adicionales"]+1)
        row["dias_virtuales"] = e["dias"]+days
        row["fecha_virtual"] = (date.fromisoformat(e["fecha"])+timedelta(days=days)).isoformat()
    save(folder,"preguntas",details)
    save(folder,"recomendaciones",primary)
    return compact


def save(folder,name,rows):
    pq.write_table(pa.Table.from_pylist(rows),folder/(name+".parquet"),compression="zstd")


def summary(folder,case,state,events,plans,options,units,facts):
    ref = state["referencia"]
    main = pq.read_table(folder/"universos.parquet",filters=[("universo","=",ref)]).to_pylist()[0]
    money_of = lambda p: money(p["total"],case.get("simbolo","$"))
    lines = ["# "+state["meta"],"",state["caso_fijo"],"",case.get("contexto",""),"",METHOD,"",
             f"**{num(state['preguntas'])} preguntas** en {len(events)} hitos hasta {events[-1]['periodo']}. "
             f"{num(state['universos'])} universos y {num(len(plans))} planes de catálogo. "
             f"{num(state['sin_plan'])} universos sin plan compatible.",""]
    titles={e["clave"]:e["titulo"] for e in events if e["clave"]}
    if plans:
        lines += [
             f"## Referencia U{ref} · Supuestos de partida y resto favorable","",
             "Se deja fuera de la referencia lo marcado como «no» en el caso. Los demás supuestos favorables siguen pendientes.",""]
    else:
        lines += ["## Recomendaciones por pregunta",""]
    for label,key in (zip(("Ahorro","Equilibrio","Comodidad"),PROFILES) if plans else ()):
        pid=main[key]
        if not pid:
            lines.append(f"- {label} · Ampliar el catálogo. No queda un plan compatible.")
            continue
        p=plans[pid-1]
        lines += [f"### {label} · P{pid} · {money_of(p)}",""]
        for g,code in zip(case.get("grupo",[]),p["opciones"]):
            option=options[code]
            amount=money(option["importe"],case.get("simbolo","$"))
            lines.append(f"- **{g['nombre']}** — {option['nombre']} · {amount}. {option['detalle']}")
        for item in case.get("base",[]):
            lines.append(f"- {item['nombre']} · {money(item['importe'],case.get('simbolo','$'))}")
        lines += ["",f"Subtotal {money(p['subtotal'],case.get('simbolo','$'))} · "
                  f"margen {money(p['total']-p['subtotal'],case.get('simbolo','$'))}.",
                  "","Requiere comprobar "+(", ".join(titles[k] for k in p["requisitos"] if k not in facts) or "las condiciones generales")+".",""]
    if plans:
        lines += ["## Cómo cambian las recomendaciones","",
              f"El margen es {case.get('margen',0)} %. Ahorro minimiza el total. Los otros perfiles restan "
              f"{num(units)} unidades monetarias por punto hipotético de utilidad al ordenar los planes. "
              "Ese ajuste no se descuenta del precio. Las alternativas de cada grupo se comparan "
              "con su opción más económica compatible manteniendo lo demás fijo.",""]
    for e in events:
        lines += [f"### {e['periodo']} · Pregunta {num(e['turno'])} · {e['titulo']}","",
                  e["pregunta"],"",e["reaccion"],""]
        if e["restriccion"]:
            lines += [e["restriccion"],"",e["origen"],""]
        for o in e["opciones"]:
            lines.append(f"- **{o['accion']}** — {o['decision']}"+(" "+o['efecto'] if e["restriccion"] else ""))
        if e["adicionales"]:
            lines += ["",f"Hay {num(e['adicionales'])} comparaciones detalladas en este hito."]
        lines.append("")
    if case.get("fuente"):
        lines += ["## Fuentes",""]+[f"- [{x['nombre']}]({x['url']})" for x in case["fuente"]]
    body = "\n".join(lines)+"\n"
    (folder/"recomendaciones.md").write_text(body,encoding="utf8")
    (folder/"memoria.md").write_text(body+"\n## Auditoría del agente\n\n"
        "El catálogo y las preguntas son finitos. Se han separado los hechos aportados, las hipótesis "
        "y las preferencias del modelo de comparación. El tiempo es virtual. Las consultas detalladas "
        "comparten cálculos y no equivalen a diálogos independientes.\n", encoding="utf8")


def notebook(folder,case,state,events,plans,details,facts):
    pack = dict(caso=case,estado=state,hechos=facts,hitos=events,planes=plans,turnos=details)
    template = (ASSETS/"consultas.html").read_text("utf8")
    page = template.replace("{{consultas.js}}",(ASSETS/"consultas.js").read_text("utf8"))
    data = json.dumps(pack,ensure_ascii=False,separators=(",",":"),allow_nan=False).replace("<","\\u003c")
    (folder/"consultas.html").write_text(page.replace("{{datos}}", data),encoding="utf8")


def run(path, answers=None, root=ROOT, extend=None, engine="auto"):
    binary = motor.executable(engine)
    t0=time.perf_counter()
    source=Path(path).read_text(encoding="utf-8-sig")
    original = None
    if extend:
        additions=Path(extend).read_text(encoding="utf-8-sig")
        parsed=tomllib.loads(additions)
        if set(parsed)!={"consulta"} or not isinstance(parsed["consulta"],list) or not parsed["consulta"]:
            raise ValueError("Para ampliar usa un TOML con nuevas tablas [[consulta]] únicamente.")
        source = source.rstrip()+"\n\n"+additions
        if Path(path).name=="consultas.toml" and (Path(path).parent/"estado.toml").is_file():
            original=Path(path).parent.name
            previous=Path(path).parent/"respuestas.toml"
            if not answers and previous.is_file():
                answers=previous
    case=tomllib.loads(source)
    case["inicio"]=str(case["inicio"])
    meta=text(case,"meta")
    fixed=text(case,"caso_fijo")
    facts=read(answers) if answers else {}
    # La evidencia fechada puede llegar como una fecha nativa de TOML.
    for fact in facts.values():
        if not isinstance(fact,dict):
            raise ValueError("Cada respuesta requiere una tabla con valor y fuente.")
        if isinstance(fact.get("fecha"), date):
            fact["fecha"]=fact["fecha"].isoformat()
    start, events, keys, pending=prepare(case,facts)
    names,options,plans,units=catalog(case,keys)
    # Comprueba la serialización antes de crear la carpeta de resultados.
    json.dumps([case,facts],allow_nan=False)
    checks=[q["revisar"] for q in case["consulta"] if "revisar" in q]
    if len(set(checks))!=len(checks) or len(checks)*len(plans)>350000:
        raise ValueError("Revisión repetida o demasiado grande. Separa grupos y elimina repeticiones.")
    defaults = refs(case,"descartar",keys)-set(facts)
    if plans:
        for event in events:
            if not event["restriccion"]:
                continue
            dep=sum(event["clave"] in p["requisitos"] for p in plans)
            if dep:
                for opt in event["opciones"]:
                    opt["efecto"] += f" Afecta a {num(dep)} planes de catálogo, sujetos a sus demás condiciones."
    reference = 1 + sum(1 << (len(pending)-1-i) for i,key in enumerate(pending) if key in defaults)
    folder=new_folder(root)
    (folder/"consultas.toml").write_text(source,encoding="utf8")
    if answers:
        (folder/"respuestas.toml").write_text(Path(answers).read_text(encoding="utf-8-sig"),encoding="utf8")
    count,empty=store_worlds(folder,plans,pending,facts,units,binary)
    evolution(folder,events,pending,defaults)
    details=persist_questions(folder,case,events,plans,names,options,facts)
    if plans:
        save(folder,"planes",plans)
    store_graph(folder,events)
    assert count == 1<<len(pending)
    if not plans:
        empty=0
    state=dict(version=2,motor="rust" if binary else "python",corrida=folder.name,meta=meta,modo="lote",consultas=True,caso_fijo=fixed,
               inicio=start.isoformat(),periodos=[e["periodo"] for e in events],dias_previos=0,
               universos=count,ganadores=[reference]*3,referencia=reference,descartar=sorted(defaults),restricciones=len(pending),bifurcaciones=count-1,
               eventos=len(events),viables=0 if pending or empty else 1,metodo=METHOD,
               preguntas=len(events)+len(details),planes=len(plans),sin_plan=empty,claves=pending,
               segundos_calculo=round(time.perf_counter()-t0,3))
    # La referencia conserva los descartes iniciales y deja el resto favorable.
    if original:
        state["amplia"]=original
    write_state(folder,state)
    (folder/"contexto.md").write_text(fixed+"\n"+case.get("contexto",""),encoding="utf8")
    summary(folder,case,state,events,plans,options,units,facts)
    notebook(folder,case,state,events,plans,details,facts)
    render(folder,events,state)
    print(folder)
    print(f"{num(count)} universos · {num(len(plans))} planes · {num(state['preguntas'])} preguntas · "
          f"{len(events)} hitos · {state['segundos_calculo']} s de cálculo")
    return folder


def main(argv=None):
    parser=argparse.ArgumentParser(prog="yggdrasil consultas" if __package__ else None, description=__doc__)
    parser.add_argument("caso",type=Path)
    parser.add_argument("--respuestas",type=Path,help="TOML de hechos con valor booleano y fuente.")
    parser.add_argument("--ampliar",type=Path,help="TOML con nuevas consultas posteriores al horizonte previo.")
    parser.add_argument("--salida", type=Path, default=ROOT, help="Directorio padre de la nueva simulación.")
    parser.add_argument("--motor", choices=motor.MODES, default="auto", help="Motor para calcular los universos.")
    args=parser.parse_args(argv)
    try:
        run(args.caso,args.respuestas,root=args.salida,extend=args.ampliar,engine=args.motor)
    except (KeyError,TypeError,ValueError,OSError,OverflowError) as exc:
        parser.error(str(exc))


if __name__ == "__main__":
    main()
