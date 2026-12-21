"""Calendario y recorridos compactos de Yggdrasil."""
from __future__ import annotations

import calendar
import json
import re
import tomllib
from datetime import date, datetime, timedelta
from pathlib import Path

import pyarrow as pa
import pyarrow.parquet as pq

ROOT = Path.home() / "Documents" / "Yggdrasil"
DEFAULT = ["Día 1", "Día 7", "Mes 1", "Mes 6", "Año 1", "Año 5", "Año 10"]
WEIGHTS = ((35, 30, 25, 10), (20, 55, 15, 10), (20, 15, 55, 10))
CRITERIA = ("puntos", "afinidad", "factible")


def calendar_step(start, label):
    """Cada hito parte de la fecha inicial para evitar desfases de fin de mes."""
    label = label.strip().lower().replace("í", "i").replace("ñ", "n").replace("é", "e")
    if label in {"inicio", "origen"}:
        return start
    units = r"(dias?|semanas?|mes(?:es)?|anos?|decadas?|siglos?|milenios?)"
    m = re.fullmatch(units + r"\s*(\d{1,5})", label)
    if m:
        unit, n = m.groups()
    else:
        m = re.fullmatch(r"(\d{1,5})\s*" + units, label)
        if not m:
            raise ValueError(f"Periodo inválido «{label}». Ejemplos: Día 2, Mes 6, Año 10, Década 2, Siglo 3, Milenio 1.")
        n, unit = m.groups()
    n = int(n)
    if unit.startswith(("dia", "sem")):
        return start + timedelta(days=n * (7 if unit.startswith("sem") else 1))
    scale = {"mes": 1, "ano": 12, "dec": 120, "sig": 1200, "mil": 12000}
    months = n * scale[unit[:3]]
    q, rem = divmod(start.month - 1 + months, 12)
    y, month = start.year + q, rem + 1
    if y > 9999:
        raise ValueError("El calendario ISO termina en 9999. Reduce el horizonte o adelanta el origen virtual.")
    return date(y, month, min(start.day, calendar.monthrange(y, month)[1]))


def calendar_rows(start, labels):
    if isinstance(start, str):
        start = date.fromisoformat(start)
    if not labels or len(labels) > 128:
        raise ValueError("Se requieren entre 1 y 128 hitos.")
    prev = start
    result = []
    for i, label in enumerate(labels):
        end = calendar_step(start, label)
        if i and end <= prev:
            raise ValueError(f"{label} debe ir después de {labels[i-1]}. Se cuenta desde el inicio.")
        result.append(dict(nivel=i, periodo=label.strip(), fecha=end.isoformat(),
                           dias=(end-start).days, salto=(end-prev).days))
        prev = end
    return result


def new_folder(root=ROOT):
    folder = Path(root) / datetime.now().strftime("%Y%m%d-%H%M%S-%f")
    folder.mkdir(parents=True)
    return folder


def write_state(folder, state):
    text = "".join(f"{k} = {json.dumps(v, ensure_ascii=False)}\n" for k, v in state.items())
    text = text.replace(chr(127), "\\u007f")
    tomllib.loads(text)
    (folder / "estado.toml").write_text(text, encoding="utf-8")


def path_choices(events, mode, universe, count):
    if not 1 <= universe <= count:
        raise ValueError(f"Universo fuera de rango. Debe estar entre 1 y {count}.")
    left, right = 1, count
    event = events[0]
    while event:
        options = event["opciones"]
        if mode == "lote":
            mid = (left + right) // 2
            idx = int(len(options) == 2 and universe > mid)
            if len(options) == 2:
                if idx:
                    left = mid + 1
                else:
                    right = mid
            nxt = event["nivel"] + 2
        else:
            idx = next(i for i, opt in enumerate(options) if opt["primero"] <= universe <= opt["ultimo"])
            nxt = options[idx]["siguiente"]
        yield event, options[idx]
        event = events[nxt-1] if nxt and nxt <= len(events) else None


def store_graph(folder, events):
    flat = []
    for event in events:
        base = {k: v for k, v in event.items() if k != "opciones"}
        for index, option in enumerate(event["opciones"]):
            flat.append({**base, "indice": index, **option})
    fields = sorted({k for item in flat for k in item})
    table = pa.table({key: [r.get(key) for r in flat] for key in fields})
    pq.write_table(table, folder / "grafo.parquet", compression="zstd")


def read_graph(folder):
    events = []
    keys = {"accion", "decision", "efecto", "aprendizaje", "valores", "condicional",
            "siguiente", "primero", "ultimo", "similitud", "vector", "alerta"}
    for row in pq.read_table(folder / "grafo.parquet").to_pylist():
        idx = row.pop("indice")
        option = {k: row.pop(k) for k in keys if k in row}
        if idx == 0:
            events.append(dict(**row, opciones=[]))
        events[-1]["opciones"].append(option)
    return events


def memory_entry(event, option):
    return dict(periodo=event["periodo"], fecha=event["fecha"], pregunta=event["pregunta"],
                reaccion=event["reaccion"],
                restriccion=event["restriccion"], accion=option["accion"],
                decision=option["decision"], efecto=option["efecto"],
                aprendizaje=option["aprendizaje"], condicional=option["condicional"])


def get_feedback(file, root=ROOT):
    item = file if isinstance(file, dict) else tomllib.loads(Path(file).read_text(encoding="utf-8-sig"))
    name = item["corrida"]
    if not re.fullmatch(r"\d{8}-\d{6}-\d{6}", name):
        raise ValueError("Identificador de corrida inválido.")
    folder = (Path(root) / name).resolve()
    if folder.parent != Path(root).resolve():
        raise ValueError("La corrida debe estar en la carpeta de Yggdrasil.")
    state = tomllib.loads((folder / "estado.toml").read_text("utf-8"))
    uid, level = item["universo"], item["hito"]
    if type(uid) is not int or type(level) is not int or not 1 <= level <= len(state["periodos"]):
        raise ValueError("Universo o hito incorrecto.")
    note = item["nota"].strip()
    if not 1 <= len(note) <= 1000:
        raise ValueError("La nota debe tener de 1 a 1000 caracteres.")
    route = list(path_choices(read_graph(folder), state["modo"], uid, state["universos"]))[:level]
    history = [memory_entry(e, o) for e, o in route]
    previous = folder / "herencia.parquet"
    if previous.exists():
        history = pq.read_table(previous).to_pylist() + history
    context = ""
    if (folder / "contexto.md").exists():
        context = (folder / "contexto.md").read_text("utf8")
    elif state["modo"] == "lote" and (folder / "caso.toml").exists():
        context = tomllib.loads((folder / "caso.toml").read_text("utf-8-sig")).get("contexto", "")
    return dict(corrida=name, universo=uid, hito=level, nota=note, historial=history,
                fecha=route[-1][0]["fecha"], dias=state.get("dias_previos", 0)+route[-1][0]["dias"],
                plan=route[-1][1]["decision"], meta=state["meta"], minutos=state.get("minutos"),
                contexto=context,
                condicional=state.get("condicional_previa", False) or any(o["condicional"] for _, o in route))


def report(folder, state, events, notes=""):
    uid = state["ganadores"][0]
    route = list(path_choices(events, state["modo"], uid, state["universos"]))
    lines = [f"# {state['meta']}", "", state["metodo"], "", notes, "",
             f"**{state['universos']:,} universos** · {len(route)} hitos · "
             f"{route[-1][0]['dias']} días simulados desde {state['inicio']}.",
             f"**{'Solo para revisión' if not state['viables'] else 'Ruta de referencia'}** · U{uid}  ",
             f"Equilibrio U{uid} · Afinidad U{state['ganadores'][1]} · Viabilidad U{state['ganadores'][2]}",
             "", "## Preguntas y decisiones de la ruta de referencia"]
    for e, o in route:
        lines += ["", f"### {e['periodo']} · {e['fecha']} · +{e['salto']} {'día' if e['salto']==1 else 'días'} · {e['titulo']}",
                  "", f"**Pregunta** — {e['pregunta']}", "", "Reacción simulada — " + e["reaccion"],
                  "", f"**{o['accion']}** — {o['decision']}", "", "Consecuencia estimada — " + o["efecto"],
                  "", "Retroalimentación para el siguiente hito — " + o["aprendizaje"]]
        if o["condicional"]:
            lines.append("\n*Solo contrafactual. Requiere resolver la condición.*")
    lines += ["", "## Registro de restricciones y escenarios", ""]
    for e in events:
        if not e["restriccion"]:
            continue
        idx = str(e["id"])
        if state["modo"] == "dialogo":
            idx += f" · U{e['opciones'][0]['primero']}–U{e['opciones'][-1]['ultimo']}"
        lines.extend([f"### {e['periodo']} · E{idx} · {e['tipo']}", "", e["restriccion"], "",
                      e["pregunta"], ""])
        for o in e["opciones"]:
            lines.append(f"- **{o['accion']}** — {o['decision']} → {o['efecto']}")
        lines.append("")
    if not any(e["restriccion"] for e in events):
        lines.append("Ninguna detectada. Se conserva una única línea.")
    if state["modo"] == "dialogo":
        lines += ["", "## Todas las preguntas y decisiones por universo", ""]
        for e in events:
            lines += [f"### E{e['id']} · {e['periodo']} · {e['pregunta']}", ""]
            for o in e["opciones"]:
                lines.append(f"- U{o['primero']}–U{o['ultimo']} · {o['accion']} — {o['decision']} "
                             f"→ {o['aprendizaje']}")
            lines.append("")
    lines += ["", "Las fechas, reacciones y efectos son simulados. Ninguna rama otorga permiso real.",
              "El visor permite explorar y descargar la bitácora de cualquier universo."]
    (folder / "memoria.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    # Tabla normalizada, una fila por alternativa. Cada rama conserva su alcance.
    advice = []
    log = ["# Recomendaciones · "+state["meta"], "", "Recomendaciones hipotéticas. Ninguna opción concede permisos reales.", ""]
    for e in events:
        log += [f"## E{e['id']} · {e['periodo']} · {e['titulo']}", "", e["pregunta"], ""]
        for i,o in enumerate(e["opciones"]):
            advice.append(dict(hito=e["nivel"]+1,evento=e["id"],fecha=e["fecha"],indice=i,
                               pregunta=e["pregunta"],restriccion=e["restriccion"],supuesto=o["accion"],
                               recomendacion=o["decision"],efecto=o["efecto"],aprendizaje=o["aprendizaje"],
                               condicional=o["condicional"],primero=o.get("primero"),ultimo=o.get("ultimo")))
            label=o["accion"]+(" · condicional" if o["condicional"] else "")
            log.append(f"- **{label}** — {o['decision']} {o['efecto']} {o['aprendizaje']}")
        log.append("")
    pq.write_table(pa.Table.from_pylist(advice),folder/"recomendaciones.parquet",compression="zstd")
    (folder/"recomendaciones.md").write_text("\n".join(log)+"\n",encoding="utf8")
