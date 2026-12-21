"""Construye una demo estática, la skill y los ZIP a partir del caso didáctico."""
from __future__ import annotations

import argparse
import hashlib
from pathlib import Path
import shutil
import sys
import tempfile
import tomllib
from zipfile import ZipFile, ZIP_DEFLATED

import pyarrow.parquet as pq

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
import consultas

VERSION = tomllib.loads((ROOT / "pyproject.toml").read_text("utf8"))["project"]["version"]
EXAMPLE = ROOT / "examples" / "san-andres.toml"
SITE = ("index.html", "style.css", "demo.js", "logo.svg", "caso.html", "caso.css", "caso.js")
HTML = ("arbol.html", "consultas.html", "reporte.html")
TABLES = ("universos", "planes", "preguntas", "recomendaciones", "grafo", "evolucion", "hitos")
SKILL = ("SKILL.md", "LICENSE", "requirements.txt", "Abrir Yggdrasil.cmd", "agents/openai.yaml",
         "assets/*.html", "assets/*.css", "assets/*.js", "scripts/*.py", "references/*.md",
         "references/asistente.toml", "examples/san-andres.toml", "examples/sin-buceo.toml",
         "native/Cargo.toml", "native/Cargo.lock", "native/src/main.rs")


def bundle(path, entries):
    with ZipFile(path, "w", compression=ZIP_DEFLATED, compresslevel=9) as output:
        for name, file in sorted(entries.items()):
            if not file.is_file() or file.is_symlink():
                raise ValueError(f"Archivo no permitido o ausente {file}")
            output.write(file, name)


def verify(folder):
    state = consultas.read(folder / "estado.toml")
    expected = (131072, 68414, 11664, 50, 8192, 49485)
    if tuple(state[k] for k in ("universos", "preguntas", "planes", "eventos", "sin_plan", "referencia")) != expected:
        raise ValueError("Los resultados del ejemplo no coinciden con la documentación.")
    worlds = pq.read_table(folder / "universos.parquet")
    plans = pq.read_table(folder / "planes.parquet")
    code = (ROOT / "site" / "demo.js").read_text("utf8")
    for uid in (49485, 49997):
        row = worlds.slice(uid-1, 1).to_pylist()[0]
        plan = row["equilibrio"]
        total = plans["total"][plan-1].as_py()
        if str([uid, plan, row["planes"], total]) not in code:
            raise ValueError(f"La portada no corresponde al resultado de U{uid}.")
    for pid, total in [(8000, 2657600), (8030, 2811600), (8090, 2965600)]:
        if plans["total"][pid-1].as_py() != total:
            raise ValueError(f"Importe inesperado en P{pid}.")


def build(out, site, windows=False):
    if site.exists() and any(site.iterdir()):
        raise ValueError("Elige una carpeta vacía para el sitio.")
    site.mkdir(exist_ok=True, parents=True)
    out.mkdir(exist_ok=True, parents=True)
    packages = []
    for ext in ("whl", "tar.gz"):
        artifact = list(out.glob(f"yggdrasil_codex-{VERSION}*.{ext}"))
        if len(artifact) != 1:
            raise ValueError("Primero ejecuta python -m build y revisa la carpeta de distribución.")
        packages.extend(artifact)
    with tempfile.TemporaryDirectory() as tmp:
        folder = consultas.run(EXAMPLE, root=Path(tmp), engine="python")
        verify(folder)
        for src, names in ((ROOT / "site", SITE), (ROOT / "docs", ("portada.png", "arbol-3d.png")),
                           (folder, HTML + ("recomendaciones.md",))):
            for name in names:
                shutil.copyfile(src / name, site / name)
        (site / ".nojekyll").touch()
        demo = out / f"yggdrasil-demo-{VERSION}.zip"
        bundle(demo, {**{p.name: p for p in site.iterdir() if p.name != ".nojekyll"}, "LICENSE": ROOT / "LICENSE"})
        tables = out / f"yggdrasil-parquet-{VERSION}.zip"
        bundle(tables, {**{k + ".parquet": folder / (k + ".parquet") for k in TABLES},
                        "consultas.toml": EXAMPLE, "estado.toml": folder / "estado.toml",
                        "recomendaciones.md": folder / "recomendaciones.md", "LICENSE": ROOT / "LICENSE"})
        packages.extend([demo, tables])

    entries = {}
    for pattern in SKILL:
        paths = list(ROOT.glob(pattern))
        if not paths:
            raise ValueError(f"Faltan archivos de la skill en {pattern}")
        for path in paths:
            entries["yggdrasil/" + path.relative_to(ROOT).as_posix()] = path
    skill = out / f"yggdrasil-skill-{VERSION}.zip"
    bundle(skill, entries)
    packages.append(skill)
    if windows:
        binary = ROOT / "native" / "target" / "release" / "yggdrasil-motor.exe"
        if sys.platform != "win32" or sys.maxsize < 2**32 or binary.read_bytes()[:2] != b"MZ":
            raise ValueError("Se requiere una compilación nativa de Windows x64.")
        package = out / f"yggdrasil-motor-{VERSION}-windows-x64.zip"
        bundle(package, {"yggdrasil-motor.exe": binary, "LICENSE": ROOT / "LICENSE",
                         "LEEME.md": ROOT / "docs" / "motor.md"})
        packages.append(package)
    checks = "".join(f"{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.name}\n" for p in sorted(packages))
    (out / "SHA256SUMS").write_text(checks, encoding="ascii", newline="\n")
    print(checks)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dist", type=Path, default=ROOT / "dist")
    parser.add_argument("--sitio", type=Path, default=ROOT / ".site")
    parser.add_argument("--windows", action="store_true", help="Incluye el ejecutable compilado de Windows x64.")
    options = parser.parse_args()
    build(options.dist, options.sitio, options.windows)
