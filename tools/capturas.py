"""Capturas de Chromium. Genera siempre el caso didáctico en una carpeta temporal."""
from pathlib import Path
import shutil
import sys
import tempfile
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
import consultas
import itinerario


def capture():
    with tempfile.TemporaryDirectory() as temp, sync_playwright() as pw:
        folder = consultas.run(ROOT / "examples" / "san-andres.toml", root=Path(temp), engine="python")
        itinerario.demo(folder, site=True)
        docs = ROOT / "docs"
        docs.mkdir(exist_ok=True)
        browser = pw.chromium.launch()
        page = browser.new_page(locale="es-CO", viewport={"width": 1440, "height": 1120})
        page.set_default_timeout(10000)
        page.goto((folder / "arbol.html").as_uri() + "#u=49485&h=20&vista=arbol&modo=3d")
        page.locator(".target.active").wait_for()
        page.wait_for_timeout(1300)
        page.locator("#sky").screenshot(path=docs / "arbol-3d.png")
        page.locator(".layout").screenshot(path=docs / "san-andres.png")
        page.locator("#compare").click()
        page.locator("dialog").screenshot(path=docs / "ramas.png")
        page.goto((folder / "consultas.html").as_uri() + "#h=20&u=49485&p=8090")
        page.get_by_text("¿Hay cupo para el bautismo a $140.000 por persona?", exact=True).first.wait_for()
        page.screenshot(path=docs / "cuaderno.png")
        page.locator("#chosen").screenshot(path=docs / "presupuesto.png")
        for name in ("index.html", "style.css", "demo.js", "logo.svg"):
            shutil.copyfile(ROOT / "site" / name, folder / name)
        shutil.copyfile(docs / "arbol-3d.png", folder / "arbol-3d.png")
        page.set_viewport_size({"width": 1480, "height": 1180})
        page.goto((folder / "viaje.html").as_uri())
        page.locator("#budget .amount").wait_for()
        assert page.locator("#budget .amount").inner_text() == "$2.965.600"
        page.screenshot(path=docs / "itinerario.png")
        page.locator("#days .foodRow").first.wait_for()
        page.locator("#days").screenshot(path=docs / "restaurantes.png")
        page.set_viewport_size({"width": 1200, "height": 630})
        page.goto((folder / "index.html").as_uri())
        page.locator("#tree img").evaluate("el => el.decode()")
        # La imagen social recoge solo la cabecera y la primera sección.
        page.add_style_tag(content="section:not(.hero),footer{display:none} .hero{min-height:540px}")
        page.screenshot(path=docs / "portada.png")
        browser.close()


if __name__ == "__main__":
    capture()
