"""Renderiza un explorador autónomo, sin CDN ni servidores."""
import argparse
import json
import tomllib
from pathlib import Path

if __package__:
    from .tiempo import read_graph
    from .informe import build_report, report_parts
else:
    from tiempo import read_graph
    from informe import build_report, report_parts

ASSETS = Path(__file__).resolve().parents[1] / "assets"


def page_html(events, state, session=None, report=None):
    compact = []
    for e in events:
        options = [{k: v for k, v in o.items() if k != "vector"} for o in e["opciones"]]
        compact.append(dict(e, opciones=options))
    if report is None and state.get("version")==2:
        report = report_parts(state,events)[1:]
    payload = json.dumps([state, compact, session, report], ensure_ascii=False, allow_nan=False, separators=(",", ":"))
    page = (ASSETS / "visor.html").read_text("utf-8")
    for f in ("visor.css", "informe.css", "cosmos.js", "volumen.js", "orbita.js", "informe.js", "visor.js", "lotes.js"):
        page = page.replace("{{" + f + "}}", (ASSETS / f).read_text("utf-8"))
    page = page.replace("{{datos}}", payload.replace("<", "\\u003c"))
    if session:
        page = page.replace("connect-src 'none'", "connect-src 'self'", 1)
    return page


def render(folder, events, state):
    report = build_report(folder, events, state)
    (folder / "arbol.html").write_text(page_html(events, state, report=report), encoding="utf-8")


def refresh(folder):
    state = tomllib.loads((folder / "estado.toml").read_text("utf-8"))
    if state.get("version") != 2:
        raise ValueError("La corrida antigua no contiene preguntas y decisiones por hito. Se conserva su visor.")
    render(folder, read_graph(folder), state)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Actualiza el visor de una corrida v2 conservando sus cálculos.")
    parser.add_argument("carpeta", type=Path)
    refresh(parser.parse_args(argv).carpeta)
