"""Genera un itinerario local desde las tablas de una corrida de consultas."""
from __future__ import annotations

import argparse
import base64
from datetime import date, timedelta
import json
import re
from urllib.parse import urlsplit
from pathlib import Path
import time
import tomllib
from urllib.request import Request, urlopen

import numpy as np
import pyarrow as pa
import pyarrow.parquet as pq

ASSETS = Path(__file__).resolve().parents[1] / "assets"
EXAMPLES = ASSETS.parent / "examples"
MODEL = "nomic-embed-text:latest"
PROFILES = ("precio", "afinidad", "experiencia")


def read(path):
    return tomllib.loads(Path(path).read_text(encoding="utf-8-sig"))


def save(folder, name, rows):
    table = rows if isinstance(rows, pa.Table) else pa.Table.from_pylist(rows)
    pq.write_table(table, folder / (name + ".parquet"), compression="zstd")


def guide_tables(folder, case):
    """Valida las fichas opcionales y documenta las reglas sin hacer peticiones externas."""
    guide = case["viaje"].get("guia")
    if not guide:
        return
    groups = {g["id"] for g in case["grupo"]}
    options = {o["id"] for g in case["grupo"] for o in g["opcion"]}
    if not all(guide.get(k) in groups for k in ("alojamiento", "comidas", "cena")):
        raise ValueError("Revisa los grupos de alojamiento, comidas y cena de la guía.")
    if type(guide.get("agua")) is not int or guide["agua"] < 0:
        raise ValueError("La provisión para agua debe ser un entero no negativo.")
    def unique_ids(rows, kind):
        ids = [row["id"] for row in rows]
        if not ids or len(set(ids)) != len(ids) or any(not re.fullmatch("[a-z][a-z0-9_]*", i)
                                                       or i in ("constructor", "prototype") for i in ids):
            raise ValueError(f"Identificadores de {kind} repetidos o no válidos.")
        return set(ids)
    places = unique_ids(guide["lugar"], "lugares")
    dishes = unique_ids(guide["plato"], "platos")
    slots = unique_ids(guide["turno"], "turnos")
    links = guide["vinculos"]
    if set(links) - options or set(links.values()) - places:
        raise ValueError("Una decisión de la guía apunta a un lugar o una opción inexistente.")
    sources = {row["url"] for row in case.get("fuente", [])}
    for place in guide["lugar"]:
        if not place.get("url") or not place.get("nombre"):
            raise ValueError("Falta el nombre o la fuente de un lugar.")
    for row in guide["lugar"] + guide["plato"]:
        for key in ("url", "carta"):
            value = row.get(key)
            if not value:
                continue
            url = urlsplit(value)
            if (url.scheme != "https" or not url.hostname or url.username is not None
                    or re.search(r"\s|[<>\\]", value) or value not in sources):
                raise ValueError("Cada enlace de una ficha requiere una fuente HTTPS registrada.")
    for dish in guide["plato"]:
        if (dish.get("lugar") and dish["lugar"] not in places) or not dish.get("plato"):
            raise ValueError("Un plato carece de nombre o de lugar válido.")
        if type(dish.get("importe")) is not int or not 0 <= dish["importe"] <= 10**12:
            raise ValueError("Importe de comida no válido.")
    for row in guide["turno"]:
        if not 1 <= row["dia"] <= len(case["viaje"]["dia"]):
            raise ValueError("Día de comida fuera del itinerario.")
        if not row["opciones"] or set(row["opciones"]) - dishes:
            raise ValueError("Una franja contiene platos inexistentes.")
    for rule in guide["regla"]:
        if (not rule["turnos"] or set(rule["turnos"]) - slots or not rule["alguna"]
                or set(rule["alguna"]) - options or not rule["opciones"]
                or set(rule["opciones"]) - dishes or rule["modo"] not in ("solo", "priorizar")):
            raise ValueError("Regla de comidas incompatible con el catálogo.")
    places_out = [{**loc, "corte": guide["corte"], "estado": guide.get("estados", {}).get(loc["id"], ""),
                   "opciones": [k for k, place in links.items() if loc["id"] == place]}
                  for loc in guide["lugar"]]
    save(folder, "lugares", places_out)
    save(folder, "platos", guide["plato"])
    save(folder, "turnos_comida", guide["turno"])
    save(folder, "reglas_comida", [dict(orden=n, **x) for n, x in enumerate(guide["regla"], 1)])


def embed(folder, documents, *, offline=False):
    """Solo conecta al modelo local. Reutiliza vectores del mismo texto y modelo."""
    lookup = {}
    # Textos exactos. Nunca usar el id del ejemplo como sustituto de una pregunta nueva.
    for cache in (EXAMPLES / "san-andres-embeddings.parquet", folder / "embeddings.parquet"):
        if cache.is_file():
            for row in pq.read_table(cache).to_pylist():
                if row["modelo"] == MODEL:
                    lookup[row["texto"]] = row["vector"]
    todo = list(dict.fromkeys(t for _, t in documents if t not in lookup))
    if todo and offline:
        raise ValueError("La demo requiere regenerar los embeddings de su ejemplo.")
    for begin in range(0, len(todo), 16):
        texts = todo[begin:begin+16]
        body = json.dumps(dict(model=MODEL, input=texts, truncate=False, keep_alive="2m")).encode()
        req = Request("http://127.0.0.1:11434/api/embed", data=body, headers={"Content-Type":"application/json"})
        try:
            with urlopen(req, timeout=90) as response:
                data = json.load(response)["embeddings"]
        except (OSError, KeyError) as exc:
            raise RuntimeError("Para crear nuevos vectores inicia Ollama local con " + MODEL) from exc
        if len(data) != len(texts):
            raise ValueError("Faltan embeddings")
        lookup.update(zip(texts, data))
    vectors = np.array([lookup[t] for _, t in documents], dtype=np.float32)
    norm = np.linalg.norm(vectors, axis=1, keepdims=True)
    if vectors.ndim != 2 or not np.isfinite(vectors).all() or np.any(norm < 1e-8):
        raise ValueError("Embeddings no válidos")
    vectors /= norm
    save(folder, "embeddings", pa.table({
        "id": [k for k, _ in documents], "texto": [s for _, s in documents],
        "modelo": [MODEL] * len(documents), "vector": pa.FixedSizeListArray.from_arrays(
            pa.array(vectors.ravel()), vectors.shape[1])}))
    return vectors


def affinities(folder, case, *, offline=False):
    trip = case["viaje"]
    options = [o for g in case["grupo"] for o in g["opcion"]]
    docs = [(o["id"], "search_document: " + trip.get("rasgos", {}).get(o["id"], o["nombre"] + ". " + o.get("detalle",""))) for o in options]
    n = len(docs)
    tags = trip["interes"]
    docs.append(("conversacion", "search_query: " + trip["consulta"]))
    for i, tag in enumerate(tags):
        docs.append((f"interes-{i}", "search_query: " + tag["texto"]))
    for j, q in enumerate(case["consulta"], 1):
        docs.append((f"pregunta-{j}", "search_query: " + q["pregunta"]))
    v = embed(folder, docs, offline=offline)
    scores = v[n:] @ v[:n].T
    ids = [o["id"] for o in options]
    actual = {g["id"]: [ids.index(o["id"]) for o in g["opcion"]] for g in case["grupo"]}
    results = []
    for i, tag in enumerate(tags):
        # La consulta de interés aporta el contexto específico y la conversación la prioridad general.
        sim = .75 * scores[i+1] + .25 * scores[0]
        results.append((tag["nombre"], tag["grupos"], sim))
    for j, q in enumerate(case["consulta"], 1):
        domains = {g for t in tags if j in t.get("hitos", []) for g in t["grupos"]}
        if q.get("revisar") in actual:
            domains = {q["revisar"]}
        if q.get("clave"):
            linked = {g["id"] for g in case["grupo"] if any(q["clave"] in o.get("requiere", []) for o in g["opcion"])}
            if linked:
                domains = linked
        if domains:
            results.append((f"Q{j}", sorted(domains), scores[len(tags)+j]))
    weights = {}
    audit = []
    for label, domains, sim in results:
        row = {}
        for key in domains:
            indices = actual[key]
            lo, hi = float(min(sim[indices])), float(max(sim[indices]))
            for idx in indices:
                # El suelo evita amplificar diferencias de coseno insignificantes.
                pts = round(1400 * (float(sim[idx]) - lo) / max(hi-lo, .085))
                row[ids[idx]] = pts
                audit.append(dict(interes=label, grupo=key, opcion=ids[idx], similitud=float(sim[idx]), centipuntos=pts))
        weights[label] = row
    save(folder, "afinidades", audit)
    return weights, v.shape[1]


def winners(codes, scores, tie, n):
    """Mejor plan por conjunto exacto, seguido del mínimo para cada subconjunto permitido."""
    indices = np.arange(len(codes))
    order = np.lexsort((indices, tie, -scores))
    best = np.full(1 << n, len(codes), dtype=np.int32)
    np.minimum.at(best, codes[order], indices.astype(np.int32))
    for bit in range(n):
        view = best.reshape(-1, 2, 1 << bit)
        np.minimum(view[:, 1, :], view[:, 0, :], out=view[:, 1, :])
    return np.append(order + 1, 0)[best[::-1]]


def prepare(folder, *, offline=False):
    folder = Path(folder)
    t0 = time.perf_counter()
    case = read(folder / "consultas.toml")
    state = read(folder / "estado.toml")
    trip = case["viaje"]
    for key in ("destino", "consulta", "inicio", "corte", "noches", "dia", "generales", "interes"):
        if not trip.get(key) and key != "generales":
            raise ValueError("Falta viaje." + key)
    case.setdefault("base", [])
    case.setdefault("margen", 0)
    case.setdefault("unidad", 1)
    if case.get("personas") != 2 or case.get("moneda") != "COP":
        raise ValueError("Esta plantilla es para viajes de dos personas en COP.")
    keys = state["claves"]
    groups = [g["id"] for g in case["grupo"]]
    order = trip["generales"] + [g for d in trip["dia"] for g in d["grupos"]]
    if sorted(order) != sorted(groups) or not trip["dia"] or len(keys)>20:
        raise ValueError("El itinerario debe incluir cada grupo exactamente una vez y hasta 20 incógnitas.")
    names = [item["nombre"] for item in trip["interes"]]
    if len(names) != len(set(names)) or any(name.startswith("Q") and name[1:].isdigit() for name in names):
        raise ValueError("Usa nombres de interés distintos. Q y un número se reservan para las consultas.")
    for tag in trip["interes"]:
        if not tag.get("grupos") or not set(tag["grupos"]).issubset(groups):
            raise ValueError(f"Grupos incorrectos para {tag['nombre']}")
    start = date.fromisoformat(trip["inicio"])
    for i, day in enumerate(trip["dia"]):
        if len(day["grupos"]) != len(day["franjas"]):
            raise ValueError("Cada actividad necesita su franja del día.")
        day["fecha"] = (start + timedelta(days=i)).isoformat()
    facts = read(folder / "respuestas.toml") if (folder / "respuestas.toml").is_file() else {}
    guide_tables(folder, case)
    weights, dim = affinities(folder, case, offline=offline)
    active = [t["nombre"] for t in trip["interes"] if t.get("activo")]
    plans = pq.read_table(folder / "planes.parquet").to_pylist()
    opts = [o for g in case["grupo"] for o in g["opcion"]]
    positions = {o["id"]: i for i,o in enumerate(opts)}
    bits = {key: 1 << (len(keys)-i-1) for i, key in enumerate(keys)}
    scores, semantic, packed, costs, masks, valid = [], [], [], [], [], []
    for p in plans:
        if p["plan"] != len(packed)+1:
            raise ValueError("Índice de plan inconsistente")
        mask = sum(bits.get(k,0) for k in p["requisitos"])
        usable = not any(facts.get(k,{}).get("valor") is False for k in p["requisitos"])
        ex = 80*p["equilibrio"] + 20*p["comodidad"]
        bonus = sum(max((weights[k].get(o,0) for k in active),default=0) for o in p["opciones"])
        packed.append([[positions[o] for o in p["opciones"]], mask if usable else -1, ex])
        masks.append(mask)
        valid.append(usable)
        scores.append(ex)
        semantic.append(bonus)
        costs.append(p["total"])
    idx = np.flatnonzero(valid)
    quality = np.array(scores,dtype=np.int64)
    bonus = np.array(semantic,dtype=np.int64)
    totals = np.array(costs,dtype=np.int64)
    rank = (quality+bonus)*case["unidad"] - totals*100
    world = pq.read_table(folder/"universos.parquet",columns=["universo","planes"])
    routed = {"universo": world["universo"], "planes": world["planes"]}
    for label, score in zip(PROFILES, [-totals, rank, quality]):
        # Orden lexicográfico exacto, también al empatar dos precios.
        tie = -quality if label == "precio" else totals
        chosen = winners(np.array(masks)[idx], score[idx], tie[idx], len(keys))
        routed[label] = np.r_[0,idx+1][chosen]
    save(folder,"rutas_viaje",pa.table(routed))
    save(folder,"puntuacion_viaje",pa.table(dict(plan=np.arange(1,len(plans)+1),total=totals,
        experiencia_centipuntos=quality,afinidad_centipuntos=bonus,orden=rank)))
    print("Vectores",dim,"· Rutas",len(world),"· Referencia",
          [int(routed[k][state["referencia"]-1]) for k in PROFILES])
    # Un estado puede contener notas y fechas privadas ajenas al visor.
    public_state = {k: state[k] for k in ("caso_fijo", "claves", "corrida", "descartar", "eventos",
                                           "universos", "referencia") if k in state}
    payload = dict(c=case, s=public_state, f=facts, p=packed, w=weights, model=MODEL, dim=dim,
                   evidencia=(folder/"comprobaciones.html").is_file())
    stamp=f'modelo = "{MODEL}"\ndimension = {dim}\nsegundos = {time.perf_counter()-t0:.3f}\n'
    stamp += "intereses = " + json.dumps(active, ensure_ascii=False) + "\n"
    stamp += "peso_equilibrio = 0.8\npeso_comodidad = 0.2\nmax_puntos_por_grupo = 14\n"
    stamp += f"valor_punto = {case['unidad']}\n[referencia]\nuniverso = {state['referencia']}\n"
    for label in PROFILES:
        stamp += f"{label} = {int(routed[label][state['referencia']-1])}\n"
    (folder/"itinerario.toml").write_text(stamp,encoding="utf8")
    return payload


def render(folder, data, image=None):
    folder = Path(folder)
    text = (ASSETS/"viaje.html").read_text("utf8")
    if data.get("c", {}).get("viaje", {}).get("portada"):
        text = text.replace("<title>Mi viaje · Yggdrasil</title>", """<title>San Andrés · Yggdrasil</title>
<meta name="description" content="Arma un itinerario de cuatro días para dos. Fija actividades y compara precio, experiencia y afinidad.">
<meta property="og:title" content="¿Dónde dormir y dónde comer? · San Andrés con Yggdrasil">
<meta property="og:description" content="Compara cuatro alojamientos, consulta las cartas y elige la cena del sábado sin perder de vista el total para dos.">
<meta property="og:image" content="https://nicolas-ayala-collazos.github.io/yggdrasil/itinerario.png">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="logo.svg" type="image/svg+xml">""")
    if image:
        binary = Path(image).read_bytes()
        if not binary.startswith(b"\xff\xd8") or len(binary)>12_000_000:
            raise ValueError("La portada debe ser un JPEG de hasta 12 MB.")
        image = "data:image/jpeg;base64,"+base64.b64encode(binary).decode()
    text = text.replace("{{foto}}",image or "").replace("{{css}}",(ASSETS/"viaje.css").read_text("utf8"))
    script = (ASSETS/"viaje.js").read_text("utf8")
    if data.get("c", {}).get("viaje", {}).get("guia"):
        script = script.replace("/* guia */", (ASSETS/"guia.js").read_text("utf8"))
    text = text.replace("{{js}}", script)
    text = text.replace("{{datos}}", json.dumps(data,ensure_ascii=False,separators=(",",":"),allow_nan=False).replace("<","\\u003c"))
    (folder/"viaje.html").write_text(text,encoding="utf8")
    page = folder/"consultas.html"
    raw = page.read_text("utf8")
    # Reutilizar los datos originales sin interpolar campos del caso en JavaScript.
    before, tag, tail = raw.partition('<script id="data" type="application/json">')
    packed, sep, _ = tail.partition("</script><script>")
    if not tag or not sep or "<" in packed or "<nav>" not in before:
        raise ValueError("Formato de cuaderno no compatible")
    if 'id="viaje"' not in before:
        before = before.replace("<nav>", '<nav><a href="viaje.html" id="viaje">Mi viaje →</a>', 1)
    js = (ASSETS / "consultas.js").read_text("utf8")
    page.write_text(before + tag + packed + sep + js + "</script></body></html>\n", encoding="utf8")


def demo(folder, *, site=False):
    """Genera la línea de tiempo del ejemplo público sin hacer peticiones de red."""
    data = prepare(folder, offline=True)
    data["c"]["viaje"]["portada"] = site
    render(folder, data, EXAMPLES / "san-andres.jpg")
    return Path(folder) / "viaje.html"


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("corrida",type=Path)
    parser.add_argument("--foto",type=Path)
    args = parser.parse_args(argv)
    try:
        render(args.corrida, prepare(args.corrida), args.foto)
    except (RuntimeError, OSError, KeyError, TypeError, ValueError) as exc:
        parser.error(str(exc))
    print((args.corrida / "viaje.html").resolve())


if __name__ == "__main__":
    main()
