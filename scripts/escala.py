"""Exploración por lotes de decisiones binarias justificadas por restricciones."""
from __future__ import annotations

import argparse
import shutil
import json
import time
import tomllib
from datetime import date
from pathlib import Path

import numpy as np
import pyarrow as pa
import pyarrow.parquet as pq

if __package__:
    from .tiempo import (CRITERIA, WEIGHTS, calendar_rows, new_folder, report, store_graph, write_state)
    from .vista import render
    from .informe import clock_text, num
else:
    from tiempo import (CRITERIA, WEIGHTS, calendar_rows, new_folder, report, store_graph, write_state)
    from vista import render
    from informe import clock_text, num

METHOD = ("Combinaciones de decisiones predefinidas. Cada restricción admite dos respuestas. "
          "Las puntuaciones son supuestos del caso. Las rutas comparten hitos y no equivalen a "
          "conversaciones independientes con un modelo.")
DEMO = Path(__file__).resolve().parents[1] / "references" / "asistente.toml"


def string(obj, key):
    value = obj.get(key)
    if not isinstance(value, str) or not value.strip():
        raise ValueError(f"Falta texto para «{key}».")
    return value.strip()


def parse_case(case, start):
    raw = case["hito"]
    dates = calendar_rows(start, [string(h, "periodo") for h in raw])
    events, forks = [], 0
    for i, (h, when) in enumerate(zip(raw, dates), 1):
        block = h.get("restriccion", "").strip()
        keys = ["aceptar", "adaptar"] if block else ["continuar"]
        if set(h).intersection({"aceptar", "adaptar", "continuar"}) != set(keys):
            raise ValueError(f"Hito {i}. Solo se admiten dos opciones cuando hay una restricción "
                             "explícita. Sin restricción usa únicamente continuar.")
        kind = string(h, "tipo").lower() if block else "ninguno"
        if block and kind == "ninguno" or not block and h.get("tipo", "ninguno") != "ninguno":
            raise ValueError(f"Hito {i}. Tipo y restricción no concuerdan.")
        forks += bool(block)
        opts = []
        for key in keys:
            opt = h[key]
            values = opt["valores"]
            if len(values) != 3 or not all(type(v) is int and 0 <= v <= 10 for v in values):
                raise ValueError(f"Hito {i}. Se necesitan tres enteros de 0 a 10 por opción.")
            conditional = opt.get("condicional", False)
            if type(conditional) is not bool:
                raise ValueError("condicional debe ser un booleano.")
            if key == "aceptar" and kind in ("permiso", "seguridad", "legal"):
                conditional = True
            opts.append(dict(accion=key.capitalize(), valores=values, condicional=conditional,
                             decision=string(opt, "decision"), efecto=string(opt, "efecto"),
                             aprendizaje=string(opt, "aprendizaje")))
        if block and opts[0]["decision"].casefold() == opts[1]["decision"].casefold():
            raise ValueError(f"Hito {i}. Las dos decisiones deben ser distintas.")
        events.append(dict(**when, id=i, titulo=string(h, "titulo"), pregunta=string(h, "pregunta"),
                           reaccion=string(h, "reaccion"), tipo=kind, restriccion=block,
                           origen="Caso simulado", opciones=opts))
    if forks > 24:
        raise ValueError("Máximo 24 restricciones binarias por lote. Separa el caso en etapas.")
    return events, forks


def score_batch(events, forks, lo, hi):
    """Little memory: only this interval, no expanded tree or universe × period grid."""
    codes = np.arange(lo, hi, dtype=np.int32)
    n = hi - lo
    total = np.zeros((3, n), dtype=np.int32)
    conditional = np.zeros(n, dtype=bool)
    accepted = np.zeros(n, dtype=np.int16)
    bit = forks
    for i, event in enumerate(events):
        opts = event["opciones"]
        if len(opts) == 2:
            bit -= 1
            idx = (codes >> bit) & 1
            accepted += 1 - idx
        else:
            idx = np.zeros(n, dtype=np.int32)
        values = np.asarray([o["valores"] for o in opts], dtype=np.int32).T
        choices = values[:, idx]
        total += choices
        conditional |= np.asarray([o["condicional"] for o in opts])[idx]
        fit = 10 * choices[1]
        recent = fit if i == 0 else (3 * recent + fit + 2) // 4
    length = len(events)
    metrics = np.vstack((10 * total, recent * length))
    raw = np.asarray(WEIGHTS, dtype=np.int32) @ metrics
    # Exact integer tenths, rounded half up, shared with the browser.
    scores = ((raw + 5 * length) // (10 * length)).astype(np.int16)
    return codes, scores, conditional, accepted


def calculate(folder, events, forks, batch):
    count = 1 << forks
    # Integer scores are in tenths; -1 means no eligible result has been seen yet.
    best = np.full((2, 3), -1)
    winners = np.zeros((2, 3), dtype=np.int32)
    viable = 0
    hist = np.zeros(11, dtype=np.int64)
    target = folder / "universos.parquet"
    writer = None
    try:
        for lo in range(0, count, batch):
            codes, scores, conditional, accepted = score_batch(events, forks, lo, min(count, lo+batch))
            viable += int((~conditional).sum())
            hist += np.bincount(scores[0] // 100, minlength=11)
            for group, eligible in enumerate((~conditional, conditional)):
                for j, values in enumerate(scores):
                    ix = np.argmax(np.where(eligible, values, -1))
                    if eligible[ix] and values[ix] > best[group, j]:
                        best[group, j] = values[ix]
                        winners[group, j] = codes[ix] + 1
            columns = dict(universo=codes + 1, codigo=codes, condicional=conditional, aceptadas=accepted)
            for key, values in zip(CRITERIA, scores):
                columns[key] = values.astype(np.float32) / 10
            table = pa.table(columns)
            if writer is None:
                writer = pq.ParquetWriter(target, table.schema, compression="zstd",
                                          use_dictionary=[*CRITERIA, "aceptadas"],
                                          column_encoding={"universo": "DELTA_BINARY_PACKED",
                                                           "codigo": "DELTA_BINARY_PACKED"})
            writer.write_table(table)
    finally:
        if writer:
            writer.close()
    # Compact decision tensor. The missing second option is masked, never duplicated.
    tensor = np.full((len(events), 2, 3), np.nan, dtype=np.float32)
    for e in events:
        for k, opt in enumerate(e["opciones"]):
            tensor[e["nivel"], k, :] = opt["valores"]
    np.save(folder / "tensor.npy", tensor)
    return viable, winners[int(not viable)].tolist(), hist.tolist()


def case_text(meta, start, events, context=""):
    """Serializa únicamente el horizonte calculado y los campos validados."""
    def quote(v):
        return json.dumps(v, ensure_ascii=False).replace(chr(127), "\\u007f")
    lines = [f"meta = {quote(meta)}", f"inicio = {quote(str(start))}", f"contexto = {quote(context)}"]
    for event in events:
        lines += ["", "[[hito]]"]
        for key in ("periodo", "titulo", "pregunta", "reaccion", "tipo", "restriccion"):
            lines.append(f"{key} = {quote(event[key])}")
        for o in event["opciones"]:
            parts = [f"{k} = {quote(o[k])}" for k in ("decision","efecto","aprendizaje","valores","condicional")]
            lines.append(o["accion"].lower()+" = { "+", ".join(parts)+" }")
    text = "\n".join(lines)+"\n"
    tomllib.loads(text)
    return text


def run(case_path, start=None, batch=65536, root=None, until=None):
    t0 = time.perf_counter()
    case = case_path if isinstance(case_path, dict) else tomllib.loads(Path(case_path).read_text(encoding="utf-8-sig"))
    meta = string(case, "meta")
    start = date.fromisoformat(str(start or case.get("inicio") or date.today()))
    if not 1 <= batch <= 262144:
        raise ValueError("El tamaño de lote debe estar entre 1 y 262144.")
    events, forks = parse_case(case, start)
    if until is not None:
        end = next((e["nivel"]+1 for e in events if e["periodo"].casefold() == until.casefold()), 0)
        if not end:
            raise ValueError("Indica un hito existente en el caso con --hasta.")
        events = events[:end]
        forks = sum(len(e["opciones"]) == 2 for e in events)
    count = 1 << forks
    folder = new_folder(root) if root else new_folder()
    print(folder, flush=True)
    if shutil.disk_usage(folder).free < count * 24 + 2_000_000:
        raise OSError("Espacio libre insuficiente para el lote.")
    (folder / "caso.toml").write_text(case_text(meta, start, events, case.get("contexto","")), encoding="utf-8")
    viable, winners, hist = calculate(folder, events, forks, batch)
    store_graph(folder, events)
    state = dict(version=2, corrida=folder.name, meta=meta, modo="lote", metodo=METHOD,
                 inicio=start.isoformat(), periodos=[e["periodo"] for e in events], dias_previos=0,
                 universos=count, ganadores=winners, restricciones=forks, bifurcaciones=count-1,
                 eventos=len(events), viables=viable, histograma=hist, lote=batch,
                 segundos_calculo=round(time.perf_counter()-t0, 3))
    write_state(folder, state)
    report(folder, state, events, case.get("contexto", ""))
    render(folder, events, state)
    print(f"{num(count)} {'universo' if count==1 else 'universos'} · "
          f"{forks} {'restricción' if forks==1 else 'restricciones'} · {num(viable)} sin condiciones pendientes · "
          f"Cálculo {clock_text(state['segundos_calculo'])} · "
          f"Total con mapa e informe {clock_text(time.perf_counter()-t0)}", flush=True)
    return folder


def main(argv=None):
    parser = argparse.ArgumentParser(prog="yggdrasil lote" if __package__ else None, description=__doc__)
    parser.add_argument("caso", type=Path, nargs="?", default=DEMO, help="Caso TOML. Sin ruta usa la demostración.")
    parser.add_argument("--inicio", help="Fecha de origen AAAA-MM-DD")
    parser.add_argument("--hasta", help="Último hito que se incluirá, por ejemplo Año 20")
    parser.add_argument("--lote", type=int, default=65536, help="Filas por bloque de memoria")
    args = parser.parse_args(argv)
    try:
        run(args.caso, args.inicio, args.lote, until=args.hasta)
    except (KeyError, ValueError, OSError, OverflowError, TypeError) as exc:
        parser.error(str(exc))


if __name__ == "__main__":
    main()
