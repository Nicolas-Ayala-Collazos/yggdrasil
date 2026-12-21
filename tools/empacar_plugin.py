"""Build the desktop skill as a portable Agent Plugin. Run from the repository."""
import json
import xml.etree.ElementTree as ET
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

if __package__:
    from .distribuir import ROOT, SKILL, VERSION
else:
    from distribuir import ROOT, SKILL, VERSION

REPO = "https://github.com/Nicolas-Ayala-Collazos/yggdrasil"
SITE = "https://nicolas-ayala-collazos.github.io/yggdrasil/"
AUTHOR = "Nicolás Ayala Collazos"
ICON = "./assets/logo.svg"
LISTING = {
    "displayName": "Yggdrasil",
    "shortDescription": "Compara planes y presupuestos",
    "longDescription": (
        "Explora decisiones con datos pendientes. Mantén fijos los límites de tu caso, "
        "compara los efectos de cada respuesta y guarda el árbol interactivo y las tablas "
        "Parquet en tu equipo. Arma cuatro días en San Andrés, fija actividades y compara "
        "precio, experiencia y afinidad con tus prioridades mediante embeddings locales. "
        "La guía incluye alojamientos, cartas y alternativas para cada comida. Los precios de la demo son ilustrativos. Verifica los importes y la disponibilidad "
        "con cada proveedor. Requiere Python 3.11 o posterior, NumPy y PyArrow. "
        "El motor de Rust y el diálogo local con Ollama son opcionales."
    ),
    "developerName": AUTHOR,
    "category": "Productivity",
    "capabilities": [],
    "websiteURL": SITE,
    "supportURL": REPO + "/issues",
    "defaultPrompt": [
        "Arma la línea de tiempo de San Andrés. Compara alojamientos y cambia la cena del sábado si La Regatta está llena.",
        "Simula diez años de preguntas sobre un taller de dos horas con un salón pendiente de confirmar.",
    ],
    "brandColor": "#145b5c",
    "brandColorDark": "#f6cb86",
    "logo": ICON,
    "composerIcon": ICON,
}


def build_plugin(output: Path) -> Path:
    manifest = {
        "$schema": "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json",
        "name": "yggdrasil",
        "version": VERSION,
        "description": LISTING["longDescription"],
        "author": {"name": AUTHOR, "url": REPO},
        "homepage": SITE,
        "repository": REPO,
        "license": "MIT",
        "keywords": ["decisions", "planning", "scenarios", "parquet", "presupuesto"],
        "extensions": {"com.openai": {"requires_local_executor": True, "interface": LISTING}},
    }
    logo = ET.parse(ROOT / "site" / "logo.svg").getroot()
    ET.register_namespace("", "http://www.w3.org/2000/svg")
    logo.attrib.update(width="256", height="256")
    files = {
        "plugin.json": (json.dumps(manifest, ensure_ascii=False, indent=2) + "\n").encode(),
        "LICENSE": (ROOT / "LICENSE").read_bytes(),
        ICON.removeprefix("./"): ET.tostring(logo, encoding="utf-8"),
    }
    for pattern in SKILL:
        if pattern == "Abrir Yggdrasil.cmd":
            continue  # Launch Python directly without a Windows wrapper.
        paths = list(ROOT.glob(pattern))
        if not paths:
            raise ValueError(f"Missing skill files for {pattern}")
        for path in paths:
            if path.is_symlink() or not path.is_file() or not path.resolve().is_relative_to(ROOT):
                raise ValueError(f"Unexpected file {path}")
            files["skills/yggdrasil/" + path.relative_to(ROOT).as_posix()] = path.read_bytes()
    output.mkdir(parents=True, exist_ok=True)
    dest = output / f"yggdrasil-plugin-{VERSION}.zip"
    with ZipFile(dest, "w") as z:
        for name, data in sorted(files.items()):
            z.writestr(ZipInfo(name), data, compress_type=ZIP_DEFLATED, compresslevel=9)
    return dest


if __name__ == "__main__":
    print(build_plugin(ROOT / "dist"))
