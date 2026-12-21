"""Comprueba el cuaderno, la cronología y las rutas, sin cuentas ni servicios externos."""
import argparse
import random
import sys
import tempfile
import threading
from pathlib import Path
import numpy as np
import pyarrow.parquet as pq
from playwright.sync_api import sync_playwright

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"scripts"))
import consultas
import plataforma


def verify(folder):
    state=consultas.read(folder/"estado.toml")
    assert state.get("consultas") and state["version"]==2
    case=consultas.read(folder/"consultas.toml")
    worlds=pq.read_table(folder/"universos.parquet")
    ids=worlds["universo"].to_numpy()
    assert np.array_equal(ids,np.arange(1,1+state["universos"]))
    h=pq.read_table(folder/"hitos.parquet").to_pylist()
    qs=pq.read_table(folder/"preguntas.parquet")
    assert len(h)==state["eventos"] and len(qs)==state["preguntas"]
    assert np.array_equal(qs["turno"].to_numpy(),np.arange(1,len(qs)+1))
    assert np.all(np.diff(qs["dias_virtuales"].to_numpy())>=0)
    assert all(x["caso_fijo"]==state["caso_fijo"] for x in h)
    assert h[-1]["universos"]==len(ids) and h[-1]["acumuladas"]==len(qs)
    if state["restricciones"]:
        history=pq.read_table(folder/"evolucion.parquet")
        assert len(history)==2*(len(ids)-1)
        ix=history["referencia"].to_numpy()-1
        assert np.all(history["primero"].to_numpy()<=ix+1)
        assert np.all(history["ultimo"].to_numpy()>=ix+1)
        for key in ("planes",*consultas.PROFILES):
            np.testing.assert_array_equal(history[key].to_numpy(),worlds[key].to_numpy()[ix])
    if state["planes"]:
        plans=pq.read_table(folder/"planes.parquet").to_pylist()
        assert len(plans)==state["planes"]
        facts=folder/"respuestas.toml"
        evidence=consultas.read(facts) if facts.is_file() else {}
        failed={k for k,v in evidence.items() if not v["valor"]}
        rng=random.Random(8)
        samples=[1,len(worlds),state["referencia"],*rng.sample(range(1,len(ids)+1),min(40,len(ids)))]
        for uid in samples:
            excluded=failed | {key for i,key in enumerate(reversed(state["claves"])) if (uid-1)&(1<<i)}
            compatible=[p for p in plans if excluded.isdisjoint(p["requisitos"])]
            assert len(compatible)==worlds["planes"][uid-1].as_py()
            for key in consultas.PROFILES:
                winner=min(compatible,key=lambda p:consultas.order(p,key,case.get("unidad",1)),default=None)
                assert (winner["plan"] if winner else 0)==worlds[key][uid-1].as_py()
    print(f"OK · {len(ids)} universos, {len(qs)} preguntas, {len(h)} hitos y sus prefijos")
    return state,worlds


def browser(folder,state,worlds):
    with sync_playwright() as pw, tempfile.TemporaryDirectory() as tmp:
        b=pw.chromium.launch(headless=True)
        page=b.new_page(viewport={"width":1280,"height":850})
        page.set_default_timeout(6000)
        errors=[]
        page.on("pageerror",lambda err:errors.append(str(err)))
        page.on("request",lambda req:errors.append(req.url) if req.url.startswith("http") and not req.url.startswith("http://127.0.0.1:") else None)
        page.goto((folder/"consultas.html").as_uri())
        loc=page.locator
        for width in (320,375,720,980,1440):
            page.set_viewport_size({"width":width,"height":850})
            assert page.evaluate("document.documentElement.scrollWidth")<=width,width
        loc("#lastTurn").click()
        assert int(loc("#turn").input_value())==state["preguntas"]
        loc("#firstTurn").click()
        assert loc("#period").input_value()=="1"
        loc("#archive summary").click()
        loc("#query").fill("zzzzzz-no-existe")
        assert not loc("#listing button").count()
        loc("#query").fill("")
        loc("#turn").fill(str(state["preguntas"]))
        loc("#goto").click()
        assert int(loc("#period").input_value())==state["eventos"]
        if state["planes"]:
            for u in set((1,len(worlds),state["referencia"])):
                loc("#universe").fill(str(u))
                loc("#openWorld").click()
                assert page.evaluate("filtered.length")==worlds["planes"][u-1].as_py()
                for key in consultas.PROFILES:
                    loc("#rank").select_option(key)
                    assert page.evaluate("selection()?.plan||0")==worlds[key][u-1].as_py()
            loc("#yes").click()
            if not loc("#save").is_disabled():
                loc("#save").click()
                assert loc("#saved button").count()
                with page.expect_download() as got:
                    loc("#export").click()
                dest=Path(tmp)/"plan.md"
                got.value.save_as(dest)
                assert state["caso_fijo"] in dest.read_text("utf8")
                loc("#costs").locator("..").locator("summary").click()
                loc("#costs input").first.fill("0")
                loc("#costs input").first.press("Tab")
                assert page.evaluate("selection().subtotal===selection().total")
                loc("#restore").click()
                page.reload()
                assert loc("#saved button").count()
            loc("#past").click()
            loc("#firstTurn").click()
            assert page.evaluate("filtered.length")==worlds["planes"][state["referencia"]-1].as_py()
            loc("#end").click()
        loc("#map").click()
        loc("#sky").wait_for()
        assert page.evaluate("dimension===4")
        loc("#warning button").click()
        loc("#period").wait_for()
        loc("#report").click()
        loc(".rep-notebook").click()
        loc("#period").wait_for()
        with plataforma.build_server(folder.parent) as srv:
            worker=threading.Thread(target=srv.serve_forever,daemon=True)
            worker.start()
            try:
                base="http://"+srv.host+"/"+folder.name
                page.goto(base)
                loc("#warning button").click()
                loc("#period").wait_for()
                assert page.url.startswith(base+"/consultas.html")
                loc("#report").click()
                loc(".rep-jump").first.click()
                loc("#sky").wait_for()
                assert page.url.startswith(base+"#")
                assert page.request.get(base+"/estado.toml").status==404
            finally:
                srv.shutdown()
                worker.join()
        assert not errors,errors
        b.close()
        print("OK · Cuaderno local, precios, filtros, favoritos, descarga, calendario, mapa e informe con y sin servidor.")


if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("folder",type=Path)
    folder=parser.parse_args().folder.resolve()
    browser(folder,*verify(folder))
