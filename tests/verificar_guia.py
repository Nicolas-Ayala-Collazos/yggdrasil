"""Comprueba la guía opcional en navegadores de escritorio y de móvil."""
import argparse
import re
from pathlib import Path
from playwright.sync_api import sync_playwright


def verify(source):
    url = source if source.startswith("https://") else Path(source).resolve().as_uri()
    issues = []
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        page = browser.new_page(locale="es-CO")
        page.set_default_timeout(8000)
        page.on("pageerror", lambda error: issues.append(str(error)))
        loc = page.locator

        def open_case(fragment=""):
            page.goto("about:blank")
            page.goto(url + fragment)

        def click(name):
            page.get_by_role("button", name=name, exact=True).click()

        def amount():
            return loc("#budget .amount").inner_text()

        def test_widths():
            for width in (320, 390, 720, 768, 1180, 1440):
                page.set_viewport_size({"width": width, "height": 850})
                assert page.evaluate("document.documentElement.scrollWidth") <= width, width
                assert loc("#modal").evaluate("m=>!m.open || m.scrollWidth <= m.clientWidth+1"), width

        open_case()
        test_widths()
        assert "\\n" not in loc("main").inner_text()
        assert "Hostal San Andrés Divers" in loc("#stay h3").inner_text()
        assert loc(".foodRow").count() == 9
        assert loc("#dining h3").inner_text() == "$594.900 de $600.000"
        assert amount() == "$2.965.600"
        click("Ver ficha y consultar")
        test_widths()
        assert "km 8,5" in loc("#sheet").inner_text()
        assert "¿Hay doble" in loc("#sheet textarea").input_value()
        loc("#close").click()
        click("Comparar 4 alojamientos")
        lodging = loc("#sheet").inner_text()
        for name in ("Kaya", "One Love", "Hostal Victoria’s", "San Andrés Divers"):
            assert name in lodging, name
        assert loc('#sheet a[href*="google.com/maps"]').count() == 4
        loc("#close").click()
        loc('[data-slot="sab_c"]').click()
        assert "La Regatta" in loc("#sheet .box.on").inner_text()
        assert "$145.000" in loc("#sheet .box.on").inner_text()
        test_widths()
        assert "$52.100" in loc("#sheet .dinnerBackup").inner_text()
        click("Cambiar a La Barcarola")
        assert "Cena · La Barcarola" in loc("#days .day").nth(1).inner_text()
        assert amount() == "$2.965.600"
        assert "La Barcarola" in loc('[data-slot="sab_c"]').inner_text()
        assert "$547.900" in loc("#dining").inner_text()
        loc('[data-slot="sab_c"]').click()
        loc("#sheet input[type=number]").fill("160000")
        click("Aplicar importe")
        assert "$609.900" in loc("#dining").inner_text()
        assert "$9.900" in loc("#budget").inner_text()
        assert amount() == "$2.976.490", amount()
        page.reload()
        assert amount() == "$2.976.490"
        with page.expect_download() as download:
            loc("#export").click()
        text = download.value.path().read_text("utf8")
        for expected in ["La Barcarola", "160.000", "9.900", "2.976.490", "Mapa", "San Andrés Divers", "Comprobar"]:
            assert expected in text, expected
        click("Revisar 9 comidas")
        click("Restablecer comidas")
        assert amount() == "$2.965.600"
        click("Horarios de llegada y salida")
        loc('input[name="start"]').fill("18:00")
        loc('input[name="end"]').fill("06:30")
        click("Aplicar horarios")
        assert "Sin gasto" in loc('[data-slot="vie_a"]').inner_text()
        assert "Sin gasto" in loc('[data-slot="lun_d"]').inner_text()
        click("Horarios de llegada y salida")
        click("Quitar horarios")
        assert "Motsius" in loc('[data-slot="vie_a"]').inner_text()
        loc('[data-slot="dom_a"]').click()
        click("Fijar esta comida")
        loc("#all").click()
        loc("#days .day").nth(2).locator(".act").first.click()
        loc("#sheet .box").filter(has_text="Acuario y Johnny Cay").first.get_by_role("button", name=re.compile("^(Elegir y fijar|Fijar esta elección)$")).click()
        assert "en pausa" in loc('[data-slot="dom_a"]').inner_text()
        loc("#days .day").nth(2).locator(".act").first.click()
        loc("#sheet .box").filter(has_text="entradas").filter(has_text="$220.000").first.get_by_role("button", name=re.compile("^(Elegir y fijar|Fijar esta elección)$")).click()
        assert "Mahi-Mahi" in loc('[data-slot="dom_a"]').inner_text()
        assert "Fijo" in loc('[data-slot="dom_a"]').inner_text()
        click("Comparar 4 alojamientos")
        loc("#sheet .box").filter(has_text="Victoria’s").first.get_by_role("button", name=re.compile("^(Elegir y fijar|Fijar esta elección)$")).click()
        assert "Victoria’s" in loc("#stay").inner_text()
        assert "Incluido" in loc('[data-slot="sab_d"]').inner_text()
        assert "Mahi-Mahi" in loc('[data-slot="dom_a"]').inner_text()
        assert not issues, issues
        browser.close()
    print("OK · Alojamiento, menús, cambio de cupos, horarios, costos, guardados y descarga.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("viaje")
    verify(parser.parse_args().viaje)
