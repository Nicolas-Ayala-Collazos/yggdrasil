"""Prueba opcional de extremo a extremo. Usa el navegador sin interfaz y Ollama local."""
import shutil
import sys
import tempfile
import threading
import tomllib
import urllib.error
import urllib.request
from pathlib import Path

from playwright.sync_api import sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import plataforma
from tiempo import ROOT, read_graph, path_choices


def check():
    source = max((s for s in plataforma.catalog(ROOT).values() if s["modo"]=="lote" and not s.get("consultas")), key=lambda s: s["universos"])
    name = source["corrida"]
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as p:
        root = Path(tmp)
        folder = root / name
        folder.mkdir()
        for f in ("arbol.html", "grafo.parquet", "estado.toml", "caso.toml"):
            shutil.copy(ROOT / name / f, folder / f)
        profile = root / "perfil.md"
        profile.write_text("Prueba aislada. Responde en español.", encoding="utf8")
        before = profile.read_bytes()
        with plataforma.build_server(root) as srv:
            thread = threading.Thread(target=srv.serve_forever, daemon=True)
            thread.start()
            try:
                base = "http://" + srv.host
                # Reject requests from outside this interactive session.
                req = urllib.request.Request(base+"/simular", b"{}", {"Content-Type":"application/json"})
                try:
                    urllib.request.build_opener(urllib.request.ProxyHandler({})).open(req)
                    raise AssertionError("POST sin sesión aceptado")
                except urllib.error.HTTPError as exc:
                    assert exc.code == 403
                browser = p.chromium.launch()
                page = browser.new_page(viewport={"width":1280,"height":860})
                errors = []
                page.on("pageerror", lambda err: errors.append(str(err)))
                page.on("console", lambda ev: print(ev.text) if ev.type=="error" else None)
                page.on("request", lambda r: errors.append(r.url) if not r.url.startswith(base+"/") else None)
                uid = source["ganadores"][0]
                page.goto(base+"/"+name+"#u="+str(uid)+"&h=10&vista=arbol")
                assert page.locator("#library").is_visible()
                page.locator("#feedback").click()
                note = "Prueba ficticia: quiero un resumen de dos frases en cada revisión. Usa una pregunta sobre su claridad."
                page.locator("textarea").fill(note)
                page.locator("#horizon").select_option("0")
                with page.expect_response("**/simular", timeout=220000) as response:
                    page.get_by_text("Continuar desde este hito con Qwen", exact=True).click()
                res = response.value
                assert res.ok, res.text()
                child, = set(plataforma.catalog(root)) - {name}
                page.wait_for_url(base+"/"+child+"**",timeout=10000)
                state = tomllib.loads((root/child/"estado.toml").read_text("utf8"))
                assert state["universo_origen"]==uid and state["hito_origen"]==10
                assert state["origen"]==name and state["inicio"]==read_graph(folder)[9]["fecha"]
                assert state["dias_previos"]==read_graph(folder)[9]["dias"]
                assert note in (root/child/"contexto.md").read_text("utf8")
                real = plataforma.simular.pq.read_table(root/child/"herencia.parquet").to_pylist()
                route = list(path_choices(read_graph(folder), "lote", uid, source["universos"]))
                assert len(real)==10 and real[-1]["decision"]==route[9][1]["decision"]
                assert real[0]["reaccion"]==route[0][0]["reaccion"]
                print("Heredado correctamente",len(real),state["dias_previos"],"días")
                print("Respuesta", read_graph(root/child)[0]["reaccion"])
                assert page.locator("#warning").is_visible()
                page.locator("#library").click()
                page.get_by_text("Volver a ",exact=False).first.click()
                page.wait_for_url(base+"/"+name+"**")
                assert page.evaluate("uid")==uid and page.evaluate("at")==9
                page.locator("#library").click()
                page.get_by_text("+ Nueva simulación con Qwen",exact=True).click()
                page.locator("#field-meta").fill("Mejorar la revisión de explicaciones")
                page.locator("#field-plan").fill("Una entrevista diaria de 15 minutos")
                page.locator("#field-minutos").fill("5")
                page.locator("#horizon").select_option("0")
                with page.expect_response("**/simular",timeout=220000) as response:
                    page.get_by_text("Iniciar simulación", exact=True).click()
                res=response.value
                assert res.ok, res.text()
                second, = set(plataforma.catalog(root)) - {name, child}
                page.wait_for_url(base+"/"+second+"**")
                assert page.evaluate("n")==2
                assert page.locator("#compare").is_visible()
                page.locator("#library").click()
                page.get_by_text("Diseñar un lote", exact=True).click()
                page.get_by_text("Ejemplo de 30 años", exact=True).click()
                page.locator(".casepair select").nth(1).select_option("12")
                assert "1.024" in page.locator(".casefooter").inner_text()
                page.locator(".caseheader input").first.fill("Prueba de lote con mil rutas")
                with page.expect_download() as dl:
                    page.get_by_text("Guardar TOML",exact=True).click()
                file=root/"editable.toml"
                dl.value.save_as(file)
                case=tomllib.loads(file.read_text("utf8"))
                assert len(case["hito"])==12
                with page.expect_response("**/simular") as response:
                    page.get_by_text("Calcular rutas",exact=True).click()
                res=response.value
                assert res.ok, res.text()
                third, = set(plataforma.catalog(root)) - {name, child, second}
                page.wait_for_url(base+"/"+third+"**")
                assert page.evaluate("n")==1024
                assert page.locator("#goal").inner_text()==case["meta"]
                assert len(tomllib.loads((root/third/"caso.toml").read_text("utf8"))["hito"])==12
                assert profile.read_bytes()==before
                assert not errors,errors
                print("OK · navegación local, nota real de prueba, aislamiento, nueva simulación y perfil intacto")
                browser.close()
            finally:
                srv.shutdown()
                thread.join(5)


if __name__ == "__main__":
    check()
