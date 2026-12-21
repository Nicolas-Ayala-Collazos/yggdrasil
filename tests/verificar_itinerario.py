"""Integración de la demo pública distribuida con Playwright y datos ilustrativos."""
from pathlib import Path
import argparse
from playwright.sync_api import sync_playwright


def validate(folder):
    base = folder.resolve().as_uri() + "/"
    issues = []
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        page = browser.new_page(locale="es-CO")
        page.on("pageerror", lambda error: issues.append(str(error)))
        page.set_default_timeout(6000)
        loc = page.locator

        def visit(href):
            page.goto(base + href)
            for width in (320, 375, 720, 970, 1440):
                page.set_viewport_size({"width": width, "height": 850})
                assert page.evaluate("document.documentElement.scrollWidth") <= width, (href, width)

        visit("index.html")
        assert "$2.965.600" == loc("#value").inner_text()
        loc("[data-key=no]").click()
        assert "$2.657.600" == loc("#value").inner_text()
        loc("#detail").click()
        assert "432 planes" in loc("#stats").inner_text()
        assert "alternativa" in loc("#advice").inner_text()
        assert "Mañana libre" in loc("#days").inner_text()
        page.get_by_text("Reiniciar ejemplo", exact=True).click()
        assert "$2.965.600" == loc("#budget .amount").inner_text()
        loc("#days .day").nth(2).locator("button.act").click()
        page.get_by_text("Fijar esta elección", exact=True).click()
        loc(".mode").first.click()
        assert "Elección fija" in loc("#days .day").nth(2).inner_text()
        assert loc("#budget .amount").inner_text() == "$2.657.600"
        loc("#budget .btn").click()
        loc("#close").click()
        page.reload()
        assert "1 fija" in loc("#clearPins").inner_text()
        assert "(1)" in loc("#saved").inner_text()
        loc("#clearPins").click()
        page.get_by_text("Liberar todas", exact=True).click()
        loc("#talk").click()
        page.get_by_text("+ Cena especial", exact=True).click()
        assert "Cena especial" in loc("#prefs").inner_text()
        assert loc("#budget .amount").inner_text() == "$3.119.600"
        assert "Cena especial para dos" in loc("#days .day").nth(1).inner_text()
        loc("#saved").click()
        page.get_by_text("Recuperar ruta", exact=True).click()
        assert "1 fija" in loc("#clearPins").inner_text()
        with page.expect_download() as download:
            loc("#export").click()
        assert "$2.657.600" in download.value.path().read_text("utf8")
        loc("#archive").click()
        loc("#viaje").click()
        assert "1 fija" in loc("#clearPins").inner_text()
        for suffix, amount in (("si", "$2.965.600"), ("uno", "$2.811.600"), ("libre", "$2.657.600")):
            page.goto(base + "index.html")
            visit("viaje.html#ejemplo=" + suffix)
            assert loc("#budget .amount").inner_text() == amount
        for example, count in (("taller", 4), ("compra", 8), ("piloto", 8)):
            for lang in ("es", "en"):
                visit("caso.html?lang=" + lang + "&ejemplo=" + example)
                assert loc("#options details").count() == count
        visit("index.html?lang=en")
        assert loc("html").get_attribute("lang") == "en"
        assert loc("[href*='ejemplo=compra']").get_attribute("href").endswith("&lang=en")
        assert not issues, issues
        browser.close()
    print("OK · Casos, idiomas, itinerario, decisiones fijas, descarga y guardados.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("sitio", type=Path)
    validate(parser.parse_args().sitio)
