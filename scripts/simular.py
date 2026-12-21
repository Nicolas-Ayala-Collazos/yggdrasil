"""Diálogos locales por universo. Cada consulta observa únicamente su ascendencia."""
from __future__ import annotations

import argparse
import json
import math
import re
import time
from datetime import date
from pathlib import Path
from urllib.request import Request, build_opener, ProxyHandler

import numpy as np
import pyarrow as pa
import pyarrow.parquet as pq

if __package__:
    from .tiempo import (CRITERIA, DEFAULT, ROOT, WEIGHTS, calendar_rows, get_feedback,
                        memory_entry, new_folder, report, store_graph, write_state)
    from .vista import render
    from .informe import clock_text
    from .dialogo import ask, ADVISOR
else:
    from tiempo import (CRITERIA, DEFAULT, ROOT, WEIGHTS, calendar_rows, get_feedback,
                        memory_entry, new_folder, report, store_graph, write_state)
    from vista import render
    from informe import clock_text
    from dialogo import ask, ADVISOR

MODEL = "qwen2.5:7b"
EMBED = "nomic-embed-text:latest"
http = build_opener(ProxyHandler({}))
TYPES = ["ninguno", "datos", "tiempo", "coste", "técnica", "preferencia",
         "permiso", "seguridad", "otro"]

def api(route, **data):
    req = Request("http://127.0.0.1:11434/api/" + route, json.dumps(data).encode(),
                  {"Content-Type": "application/json"})
    with http.open(req, timeout=180) as res:
        return json.load(res)


def simulate(context, seed):
    turn = ask(api, MODEL, context, seed)
    context = dict(context, intercambio_actual=turn)
    props = {k: {"type": "string", "minLength": 5} for k in
             ("tipo", "restriccion",
              "efecto_aceptar", "aprendizaje_aceptar", "revision",
              "efecto_revision", "aprendizaje_revision")}
    props["tipo"] = {"type": "string", "enum": TYPES}
    props["restriccion"] = {"type": "string"}
    for k in ("aceptar", "revision"):
        props["valores_" + k] = dict(type="array", minItems=3, maxItems=3,
                                      items=dict(type="integer", minimum=0, maximum=10))
    schema = dict(type="object", properties=props, required=list(props), additionalProperties=False)
    for retry in range(2):
        result = api("chat", model=MODEL, stream=False, format=schema, messages=[
            dict(role="system", content=ADVISOR),
            dict(role="user", content=json.dumps(context, ensure_ascii=False))],
            options=dict(seed=seed+retry, temperature=.45, num_ctx=6144, num_predict=800))
        try:
            answer = json.loads(result["message"]["content"])
            for key, info in props.items():
                if info["type"] == "string":
                    answer[key] = answer[key].strip()
                    if not answer[key] and key != "restriccion":
                        raise ValueError(key)
                elif len(answer[key]) != 3 or not all(type(v) is int and 0 <= v <= 10 for v in answer[key]):
                    raise ValueError(key)
            if answer["tipo"] not in TYPES:
                raise ValueError("tipo")
            return dict(**answer, **turn)
        except (TypeError, AttributeError, ValueError, KeyError):
            if retry:
                raise ValueError("Qwen no devolvió un diálogo completo en dos intentos.") from None


def minutes_needed(plan):
    estimates = []
    for part in re.split(r"[;\n]", plan.lower()):
        for m in re.finditer(r"(\d+(?:[.,]\d+)?)\s*(min(?:uto)?s?|h(?:ora)?s?)\b", part):
            near = part[max(0, m.start()-32):m.end()+32]
            daily = re.search(r"diari[oa]|cada día|al día|por día", near)
            weekly = re.search(r"semana|quincen|mensual|cada \d+ días", near)
            if not daily and not weekly:
                continue
            total = float(m[1].replace(",", ".")) * (60 if m[2].startswith("h") else 1)
            total *= 7 if daily else 1
            estimates.append(total)
    return max(estimates, default=None)


def time_block(plan, limit):
    total = minutes_needed(plan)
    if limit is not None and total is not None and total > limit:
        return (f"El plan requiere aproximadamente {total:g} minutos en una semana "
                f"y el límite es de {limit:g}.")
    return ""


def make_event(i, when, plan, ans, limit, assumed=False):
    block = time_block(plan, limit)
    origin = "Comprobación de tiempo" if block else "Estimación de Qwen"
    kind = "tiempo" if block else ans["tipo"]
    if not block and kind != "ninguno":
        block = ans["restriccion"].strip()
        if (block.lower().strip(" .") in ("", "ninguna", "ninguno", "no aplica", "n/a", "sin restricciones")
                or re.fullmatch(r"\d+(?:[.,]\d+)?\s*(?:min(?:utos?)?|horas?|h)?\.?", block, re.I)):
            block = ""
    # Do not create a fork solely from a category with no supporting observation.
    if not block and re.search(r"\b(rechazo|inviable|no acepto|no puedo)\b", ans["reaccion"], re.I):
        kind, block = "preferencia", ans["reaccion"]
    if assumed and kind == "tiempo" and block and origin != "Comprobación de tiempo":
        # Suppress the original numerical objection only if the hypothetical budget covers it.
        # Retain the actual exchange and new restrictions, such as a change of availability.
        estimate = minutes_needed(block)
        if (estimate is not None and estimate <= limit and
                re.search(r"supera|excede|sobrepasa", block, re.I)):
            block = ""
    if not block:
        kind = "ninguno"
    info = dict(**when, id=i, titulo=ans["titulo"], tipo=kind, origen=origin,
                pregunta="¿" + ans["pregunta"].strip(" ¿?¡!.") + "?", reaccion=ans["reaccion"],
                restriccion=block, propuesta=plan)
    options = []
    if origin == "Comprobación de tiempo":
        info.update(titulo="Presupuesto de tiempo")
        ans = dict(ans, efecto_aceptar=f"Esta ruta necesitaría {minutes_needed(plan)-limit:g} minutos extra esa semana.",
                   aprendizaje_aceptar="Contrasta el beneficio con el tiempo adicional. Esta ampliación es hipotética.")
    if block:
        conditional = kind in ("permiso", "seguridad") or origin == "Comprobación de tiempo"
        values = ans["valores_aceptar"].copy()
        if conditional:
            values[2] = 0
        options.append(dict(accion="Aceptar", decision=plan, efecto=ans["efecto_aceptar"],
                            aprendizaje=ans["aprendizaje_aceptar"], valores=values,
                            condicional=conditional, alerta=block if conditional else "", siguiente=0))
    revision = ans["revision"]
    if block and revision.strip(" .").casefold() == plan.strip(" .").casefold():
        revision = "Posponer la propuesta y resolver primero esta restricción. " + block
        ans = dict(ans, efecto_revision="La tarea queda pendiente de revisión.",
                   aprendizaje_revision="Verificar la condición antes de reanudar la propuesta.",
                   valores_revision=[2, 5, 5])
    if time_block(revision, limit) or (origin == "Comprobación de tiempo" and minutes_needed(revision) is None):
        # A model may silently turn five minutes each week into five minutes each day.
        revision = (f"Reservar una única sesión de {limit:g} minutos por semana para el paso más importante de la propuesta."
                    if limit else "Preparar un borrador local sin solicitar tiempo al usuario.")
        ans = dict(ans, efecto_revision="Se limita el alcance a una sola prioridad sin ampliar el tiempo.",
                   aprendizaje_revision="Verificar el total semanal antes de proponer nuevas intervenciones.",
                   valores_revision=[5, 8, 8])
        info["origen"] += " · ajuste por regla semanal"
    vals = ans["valores_revision"].copy()
    options.append(dict(accion="Adaptar" if block else "Continuar", decision=revision,
                        efecto=ans["efecto_revision"], aprendizaje=ans["aprendizaje_revision"],
                        valores=vals, condicional=False, alerta="", siguiente=0))
    return dict(info, opciones=options)


def summarize(history):
    recent = history[-3:]
    older = [f"{r['fecha']} · {r['accion']} · {r['aprendizaje'][:100]}" for r in history[:-3]]
    return dict(lecciones_anteriores=older[-8:], ultimos_intercambios=recent,
                condiciones_pendientes=[r["restriccion"] for r in history if r["condicional"]][-4:])


def explore(a, dates, facts, prior=None, model_fn=None):
    generate = model_fn or simulate
    events = []
    queue = [(None, a.plan, prior["historial"] if prior else [])]
    for when in dates:
        if len(events) + len(queue) > a.limite:
            print(f"Se detiene antes de {when['periodo']} para mantener todas las ramas a la misma fecha.")
            break
        following = []
        for incoming, plan, history in queue:
            idx = len(events) + 1
            assumptions = [minutes_needed(h["decision"]) for h in history
                           if h["accion"] == "Aceptar" and h["condicional"] and
                           h["restriccion"].startswith("El plan requiere aproximadamente")]
            limits = [n for n in assumptions if n is not None]
            current_limit = max([a.minutos] + limits) if a.minutos is not None else None
            assumed = current_limit != a.minutos
            context = dict(meta=a.meta, perfil_explicito=facts, contexto=a.contexto,
                           supuesto_de_rama=("Tiempo ampliado solo hipotéticamente. Analiza el efecto, no vuelvas a negociarlo."
                                             if assumed else ""),
                           comentario_aportado=prior["nota"] if prior else "",
                           historial_simulado=summarize(history), fecha_simulada=when,
                           plan_actual=plan, bloqueo_verificado=time_block(plan, current_limit),
                           maximo_min_semanales=current_limit)
            if getattr(a, "preguntas", None):
                context["pregunta_programada"] = a.preguntas[when["nivel"]]
            if context["bloqueo_verificado"] and not context.get("pregunta_programada"):
                context["pregunta_verificada"] = (f"¿Aceptarías dedicar {minutes_needed(plan):g} minutos "
                                                  f"en una semana en lugar de {current_limit:g}?")
            answer = generate(context, a.semilla + idx)
            event = make_event(idx, when, plan, answer, current_limit, assumed)
            if incoming is not None:
                incoming["siguiente"] = idx
            events.append(event)
            print(f"E{idx} · {when['periodo']} · {event['tipo']} · {event['titulo']}", flush=True)
            for opt in event["opciones"]:
                following.append((opt, opt["decision"], history + [memory_entry(event, opt)]))
        queue = following
    return events


def paths_and_ranges(events):
    routes = []

    def descend(e, prefix):
        for opt in e["opciones"]:
            opt["primero"] = len(routes) + 1
            route = prefix + [opt]
            if opt["siguiente"]:
                descend(events[opt["siguiente"]-1], route)
            else:
                routes.append(route)
            opt["ultimo"] = len(routes)
    descend(events[0], [])
    return routes


def rank(folder, events, goal, inherited=False):
    options = [o for e in events for o in e["opciones"]]
    texts = ["search_query: " + goal] + ["search_document: " + opt["decision"] for opt in options]
    vectors = []
    for i in range(0, len(texts), 32):
        vectors.extend(api("embed", model=EMBED, input=texts[i:i+32])["embeddings"])
    v = np.asarray(vectors, dtype=np.float32)
    v /= np.maximum(np.linalg.norm(v, axis=1, keepdims=True), 1e-9)
    for o, vec in zip(options, v[1:]):
        o.update(vector=vec.tolist(), similitud=int(round(float(np.clip(vec @ v[0], 0, 1)) * 100)))
    routes = paths_and_ranges(events)
    tensor = np.array([[[*(10*x for x in opt["valores"]), opt["similitud"]] for opt in route]
                       for route in routes], dtype=np.int32)
    np.save(folder / "tensor.npy", tensor)
    n = tensor.shape[1]
    scores = ((tensor.sum(axis=1) @ np.asarray(WEIGHTS).T + 5*n) // (10*n)) / 10
    pending = np.array([inherited or any(opt["condicional"] for opt in r) for r in routes])
    winners = np.argmax(np.where(pending[:, None], -1, scores) if not pending.all() else scores, axis=0) + 1
    columns = dict(universo=np.arange(1, len(routes)+1), condicional=pending,
                   aceptadas=[sum(o["accion"] == "Aceptar" for o in r) for r in routes])
    columns.update({k: scores[:, i] for i, k in enumerate(CRITERIA)})
    pq.write_table(pa.table(columns), folder / "universos.parquet", compression="zstd")
    return len(routes), int((~pending).sum()), winners.tolist()


def run(a, root=ROOT):
    t0 = time.perf_counter()
    prior = get_feedback(a.desde, root) if a.desde else None
    if prior:
        a.meta = a.meta or prior["meta"]
        if a.minutos is None:
            a.minutos = prior["minutos"]
        a.plan = a.plan or prior["plan"]
        if a.inicio and a.inicio != prior["fecha"]:
            raise ValueError("La continuación parte de la fecha del hito elegido.")
        a.inicio = prior["fecha"]
        if prior["contexto"]:
            a.contexto = (prior["contexto"] + " " + a.contexto).strip()
    if not a.meta or not a.plan:
        raise ValueError("Indica una meta y un plan inicial o usa --desde con la nota del visor.")
    if a.minutos is not None and (not math.isfinite(a.minutos) or a.minutos < 0):
        raise ValueError("El máximo de minutos debe ser finito y no negativo.")
    if not 1 <= a.limite <= 511:
        raise ValueError("Usa de 1 a 511 intercambios por corrida de diálogo. Para más rutas usa escala.py.")
    if a.preguntas and (len(a.preguntas) != len(a.periodos) or not all(q.strip() for q in a.preguntas)):
        raise ValueError("Proporciona una pregunta no vacía por cada periodo.")
    a.inicio = a.inicio or date.today().isoformat()
    dates = calendar_rows(a.inicio, a.periodos)
    profile = root / "perfil.md"
    facts = profile.read_text(encoding="utf-8-sig") if profile.exists() else ""
    if len(facts) + len(a.contexto) + len(a.meta) + len(a.plan) > 4500:
        raise ValueError("Resume el perfil, contexto, objetivo y plan a 4500 caracteres en total.")
    if a.todo:
        print("--todo se mantiene por compatibilidad. Solo se bifurcan restricciones justificadas.")
    events = explore(a, dates, facts, prior)
    folder = new_folder(root)
    print(folder, flush=True)
    inherited = bool(prior and prior["condicional"])
    count, viable, winners = rank(folder, events, a.meta, inherited)
    store_graph(folder, events)
    periods = a.periodos[:events[-1]["nivel"] + 1]
    state = dict(version=2, corrida=folder.name, modo="dialogo", meta=a.meta, modelo=MODEL,
                 embeddings=EMBED, semilla=a.semilla, periodos=periods, inicio=str(a.inicio or date.today()),
                 universos=count, ganadores=winners, eventos=len(events), viables=viable,
                 restricciones=count-1, bifurcaciones=count-1, dias_previos=0,
                 limite=a.limite, pendientes=a.periodos[len(periods):],
                 metodo="Diálogo local con Qwen. Cada pregunta usa solo el historial de su ruta. "
                        "Las reacciones, lecciones y decisiones son hipótesis del modelo.",
                 segundos_calculo=round(time.perf_counter()-t0, 3))
    state["condicional_previa"] = inherited
    notes = [a.contexto, "Propuesta inicial — " + a.plan]
    if a.minutos is not None:
        state["minutos"] = a.minutos
        notes.append(f"Máximo semanal de {a.minutos:g} minutos.")
    if prior:
        pq.write_table(pa.Table.from_pylist(prior["historial"]), folder / "herencia.parquet", compression="zstd")
        state.update(origen=prior["corrida"], universo_origen=prior["universo"],
                     hito_origen=prior["hito"], dias_previos=prior["dias"])
        notes += [f"Continuación de {prior['corrida']} · U{prior['universo']} · hito {prior['hito']}",
                  "Comentario aportado para esta corrida — " + prior["nota"]]
    if state["pendientes"]:
        notes.append("Hitos sin evaluar por el límite de intercambios — " + ", ".join(state["pendientes"]))
    write_state(folder, state)
    if a.contexto or prior:
        context = [a.contexto]
        if prior:
            context.append("Corrección aportada en la continuación de " + prior["fecha"] + " — " + prior["nota"])
        (folder / "contexto.md").write_text("\n".join(context).strip(), encoding="utf-8")
    report(folder, state, events, "\n\n".join(notes))
    render(folder, events, state)
    print(f"{count} {'universo' if count==1 else 'universos'} · "
          f"{len(events)} {'intercambio simulado' if len(events)==1 else 'intercambios simulados'} · "
          f"Cálculo {clock_text(state['segundos_calculo'])} · "
          f"Total con mapa e informe {clock_text(time.perf_counter()-t0)}")
    return folder


def main(argv=None):
    p = argparse.ArgumentParser(prog="yggdrasil dialogo" if __package__ else None, description=__doc__)
    p.add_argument("meta", nargs="?")
    p.add_argument("plan", nargs="?")
    p.add_argument("--contexto", default="")
    p.add_argument("--periodos", nargs="+", default=DEFAULT)
    p.add_argument("--preguntas", nargs="+", help="Una pregunta del agente por cada hito, en orden")
    p.add_argument("--limite", type=int, default=31)
    p.add_argument("--semilla", type=int, default=42)
    p.add_argument("--minutos", type=float)
    p.add_argument("--inicio", help="Fecha de inicio AAAA-MM-DD")
    p.add_argument("--desde", type=Path, help="Nota TOML exportada desde un universo del visor")
    p.add_argument("--todo", action="store_true", help=argparse.SUPPRESS)
    try:
        run(p.parse_args(argv))
    except (ValueError, OSError, OverflowError, KeyError) as exc:
        p.error(str(exc))


if __name__ == "__main__":
    main()
