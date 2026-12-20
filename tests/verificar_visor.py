"""Contrasta los datos Parquet con el visor HTML autónomo. Requiere Playwright."""
import argparse
import random
import sys
import tempfile
import tomllib
from pathlib import Path

import numpy as np
import pyarrow.parquet as pq
from playwright.sync_api import sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from tiempo import CRITERIA, ROOT, get_feedback, path_choices, read_graph


def verify_data(folder, state, sample):
    table = pq.ParquetFile(folder / "universos.parquet")
    events = read_graph(folder)
    families = {}
    for uid in (1,state["ganadores"][0],state["universos"]):
        left,right=1,state["universos"]
        for level,(event,o) in enumerate(path_choices(events,state["modo"],uid,state["universos"])):
            if len(event["opciones"])==1:
                continue
            if state["modo"]=="lote":
                mid=(left+right)//2
                if uid<=mid:
                    right=mid
                else:
                    left=mid+1
            else:
                left,right=o["primero"],o["ultimo"]
            families[uid,level]=(left,right,dict(id=0,viable=0,best=-1))
    actual, seen, viable = {}, 0, 0
    best = np.full(3,-1.)
    winners = [0]*3
    for batch in table.iter_batches(batch_size=65536):
        arr = {k:v.to_numpy(zero_copy_only=False) for k,v in zip(batch.schema.names,batch.columns)}
        ids = arr["universo"]
        assert np.array_equal(ids,np.arange(seen+1,seen+len(ids)+1))
        if "codigo" in arr:
            assert np.array_equal(arr["codigo"],ids-1)
        seen += len(ids)
        flags = arr["condicional"]
        viable += int((~flags).sum())
        for k,col in enumerate(CRITERIA):
            x = arr[col]
            assert np.isfinite(x).all() and x.min()>=0 and x.max()<=100
            eligible = np.where(flags,-1,x) if state["viables"] else x
            i = np.argmax(eligible)
            if eligible[i] > best[k]:
                best[k]=eligible[i]
                winners[k]=int(ids[i])
        for left,right,stat in families.values():
            if left>ids[-1] or right<ids[0]:
                continue
            a,b=max(0,left-int(ids[0])),min(len(ids),right-int(ids[0])+1)
            valid=~flags[a:b]
            if valid.any() and not stat["viable"]:
                stat["best"]=-1
            stat["viable"]+=int(valid.sum())
            values=arr["puntos"][a:b]
            eligible=np.where(valid,values,-1) if stat["viable"] else values
            index=np.argmax(eligible)
            result=round(float(eligible[index]),1)
            if result>stat["best"]:
                stat["best"]=result
                stat["id"]=int(ids[a+index])
        for uid in sample:
            if ids[0]<=uid<=ids[-1]:
                j=uid-int(ids[0])
                actual[uid]=([round(float(arr[k][j]),1) for k in CRITERIA],bool(flags[j]))
    assert seen==state["universos"] and viable==state["viables"] and winners==state["ganadores"]
    assert len(actual)==len(sample)
    print("Parquet completo",seen,"filas; rutas sin condiciones",viable,"ganadoras",winners)
    return actual,families


def verify_browser(folder,state,sample,actual,families):
    events=read_graph(folder)
    total=state["universos"]
    with sync_playwright() as p, tempfile.TemporaryDirectory() as tmp:
        browser=p.chromium.launch()
        page=browser.new_page(viewport={"width":1366,"height":900},reduced_motion="reduce")
        page.set_default_timeout(6000)
        errors=[]
        page.on("pageerror",lambda e:errors.append(str(e)))
        page.on("console",lambda msg:errors.append(msg.text) if msg.type=="error" else None)
        page.on("request",lambda req:errors.append(req.url) if req.url.startswith("http") else None)
        page.goto((folder/"arbol.html").as_uri())
        page.wait_for_selector("#targets .active")
        assert not errors, errors
        assert page.evaluate("populationByPeriod.at(-1).population")==total
        assert page.evaluate("populationByPeriod.reduce((n,r)=>n+r.born,0)")==total-1
        assert page.evaluate("route.length")==len(state["periodos"])
        data=page.evaluate("""ids=>ids.map(id=>{
            const r=resolve(id),last=r.at(-1);
            return {points:last.scores,pending:last.pending,codes:r.map(t=>t.choice),e:r.map(t=>t.e.id),
                    paired:r.every((t,i)=>!t.alt || (resolve(t.alt.uid)[i].e.id===t.e.id &&
                        resolve(t.alt.uid)[i].choice!==t.choice && t.alt.count+t.right-t.left+1===(i?r[i-1].right-r[i-1].left+1:n)))};
        })""",sample)
        for uid,entry in zip(sample,data):
            assert (entry["points"],entry["pending"])==actual[uid],(uid,entry,actual[uid])
            route=list(path_choices(events,state["modo"],uid,total))
            assert [e["id"] for e,_ in route]==entry["e"]
            assert [e["opciones"].index(o) for e,o in route]==entry["codes"]
            assert entry["paired"]
        results=page.evaluate("items=>items.map(([id,i])=>bestFamily(id,i))",[list(k) for k in families])
        for family,res in zip(families.values(),results):
            assert family[2]==res,(family,res)
        print("Muestra contrastada en navegador",len(sample),"rutas y",len(families),"máximos de familia")
        loc=page.locator
        previous=page.evaluate("[uid,at]")
        loc("#tree").click()
        assert previous==page.evaluate("[uid,at]")
        assert loc("#tree").get_attribute("aria-pressed")=="true"
        loc("#full").click()
        assert page.evaluate("document.querySelector('#map').classList.contains('enlarged')")
        page.keyboard.press("Escape")
        assert not page.evaluate("document.querySelector('#map').classList.contains('enlarged')")
        loc("#jump").click()
        loc("#body input").fill(str(total+1))
        loc("#body input").press("Enter")
        assert loc("#body .error").inner_text()
        loc("#body input").fill("U"+str(total))
        loc("#body input").press("Enter")
        assert page.evaluate("uid")==total
        if total>1:
            i=page.evaluate("route.findIndex(t=>t.alt)")
            page.evaluate("i=>go(i)",i)
            other=page.evaluate("route[at].alt.uid")
            loc("#compare").click()
            assert loc(".comparison").count()==2
            loc(".comparison:not(.current) button").click()
            assert page.evaluate("[uid,at]")==[other,i]
            page.wait_for_timeout(160)
            loc(".target.alt").first.click()
            assert loc("#modal").is_visible()
            loc("#close").click()
        for i in range(5):
            loc("#tabs button").nth(i).click()
            want=page.evaluate("route.filter(t=>t.alt).length" if i==3 else "route.length")
            assert loc(".entry").count()==want,(i,loc(".entry").count(),want)
        loc("#all").click()
        assert loc(".entry").count()==len(events)
        loc("#tabs button").nth(3).click()
        assert loc(".entry").count()==state["restricciones"]
        loc("#search").fill("ZZZ-no-debe-coincidir-000")
        assert not loc(".entry").count()
        loc("#search").fill("")
        loc("#here").click()
        page.evaluate("go(0)")
        assert loc("#compare").is_visible()==bool(events[0]["restriccion"])
        if len(state["periodos"])>1:
            loc("#speed").click()
            loc("#speed").click()
            loc("#play").click()
            loc(".target.active:not([data-index='0'])").wait_for()
            if page.evaluate("timer!==null"):
                loc("#play").click()
            loc("#slider").focus()
            page.keyboard.press("End")
            assert page.evaluate("at")==len(state["periodos"])-1
        with page.expect_download() as exp:
            loc("#export").click()
        saved=Path(tmp)/"ruta.md"
        exp.value.save_as(saved)
        assert saved.read_text("utf8").count("**Pregunta**")==len(state["periodos"])
        loc("#feedback").click()
        message='Nota de prueba ñ "cita" <hola>\nSegunda línea'
        loc("textarea").fill(message)
        with page.expect_download() as exp:
            page.get_by_text("Descargar nota para continuar",exact=True).click()
        note=Path(tmp)/"nota.toml"
        exp.value.save_as(note)
        feedback=get_feedback(note,folder.parent)
        assert feedback["nota"]==message
        assert feedback["universo"]==page.evaluate("uid")
        assert feedback["hito"]==len(state["periodos"])
        loc("#close").click()
        page.reload()
        page.wait_for_selector(".target.active")
        assert page.evaluate("uid")==feedback["universo"]
        assert page.evaluate("at+1")==feedback["hito"]
        assert page.evaluate("tree")
        for width in (320,390,700,768,1024,1152,1440,1920):
            page.set_viewport_size({"width":width,"height":850})
            page.wait_for_timeout(120)
            assert page.evaluate("document.documentElement.scrollWidth")<=width, width
            assert not page.evaluate("""()=>[...document.querySelectorAll('.target:not([hidden])')].some(b=>{
              const rect=b.getBoundingClientRect(),p=document.querySelector('#sky').getBoundingClientRect();
              return rect.x+rect.width/2<p.left || rect.x+rect.width/2>p.right||rect.y+rect.height/2>p.bottom;
            })""")
        assert not errors,errors
        browser.close()
        print("OK · mapas, comparación, filtros, reproducción, descargas, notas, resoluciones, uso sin red")


if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("carpetas",type=Path,nargs="+")
    args=parser.parse_args()
    for folder in args.carpetas:
        folder=folder.resolve()
        state=tomllib.loads((folder/"estado.toml").read_text("utf8"))
        random.seed(101)
        total=state["universos"]
        ids=sorted(set([1,total,*state["ganadores"],*random.sample(range(1,total+1),min(total,160))]))
        actual,families=verify_data(folder,state,ids)
        verify_browser(folder,state,ids,actual,families)
