"""Punto de entrada del paquete instalado."""
from __future__ import annotations

import argparse
import sys
import webbrowser
from importlib import import_module
from importlib.metadata import version
from pathlib import Path


def main(argv=None):
    argv = list(sys.argv[1:] if argv is None else argv)
    engines = {"consultas": "consultas", "lote": "escala", "dialogo": "simular", "visor": "plataforma",
               "datos": "datos", "itinerario": "itinerario"}
    if argv and argv[0] in engines:
        command = argv.pop(0)
        engine = import_module(f".scripts.{engines[command]}", __package__)
        return engine.main(argv)

    parser = argparse.ArgumentParser(prog="yggdrasil", description="Explora decisiones sin cambiar el caso original.")
    parser.add_argument("--version", action="version", version="%(prog)s " + version("yggdrasil-codex"))
    subs = parser.add_subparsers(dest="modo", required=True)
    demo = subs.add_parser("demo", help="Reproduce el ejemplo de San Andrés sin red ni modelos.")
    demo.add_argument("--motor", choices=("auto", "python", "rust"), default="auto")
    demo.add_argument("--salida", type=Path, help="Carpeta padre para los resultados.")
    demo.add_argument("--abrir", action="store_true", help="Abre el cuaderno en el navegador.")
    subs.add_parser("consultas", help="Resuelve un caso TOML y compara planes.")
    subs.add_parser("lote", help="Explora decisiones binarias por lotes.")
    subs.add_parser("dialogo", help="Simula conversaciones con Ollama local.")
    subs.add_parser("datos", help="Inspecciona y filtra los archivos Parquet.")
    subs.add_parser("itinerario", help="Convierte una corrida de viaje en una línea de tiempo local.")
    subs.add_parser("visor", help="Abre el servidor local en 127.0.0.1.")
    args = parser.parse_args(argv)

    from .scripts.consultas import run
    from .scripts.tiempo import ROOT
    example = Path(__file__).resolve().parent / "examples" / "san-andres.toml"
    folder = run(example, root=args.salida or ROOT, engine=args.motor)
    from .scripts.itinerario import demo as trip
    url = trip(folder).resolve().as_uri()
    print(url)
    if args.abrir:
        webbrowser.open(url)


if __name__ == "__main__":
    main()
