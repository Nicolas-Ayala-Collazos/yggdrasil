"""Interacciones con ratón y pantalla táctil en el HTML, sin consultas a Ollama."""
import argparse
import sys
import tempfile
import tomllib
from pathlib import Path

from playwright.sync_api import sync_playwright
import pyarrow.parquet as pq

sys.path.insert(0, str(Path(__file__).resolve().parents[1]/"scripts"))
from tiempo import ROOT
from plataforma import catalog


def check(browser, folder, cpu=False):
    state=tomllib.loads((folder/"estado.toml").read_text("utf8"))
    levels=pq.read_table(folder/"hitos.parquet").to_pylist()
    page=browser.new_page(viewport={"width":1440,"height":970},reduced_motion="reduce",has_touch=True)
    page.set_default_timeout(6000)
    errors=[]
    page.on("pageerror",lambda err:errors.append(str(err)))
    page.on("console",lambda e:errors.append(e.text) if e.type=="error" else None)
    page.on("request",lambda req:errors.append(req.url) if req.url.startswith("http") else None)
    page.goto((folder/"arbol.html").resolve().as_uri())
    loc=page.locator
    loc(".target.active").wait_for()
    backend=loc("#orbitCanvas").get_attribute("data-backend")
    print("Render",backend,flush=True)
    if cpu: assert backend=="Perspectiva CPU"
    assert page.evaluate("tree&&dimension===3")
    def frame():
        page.evaluate("()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(1)))))")
    def centers():
        return page.evaluate("""()=>[...document.querySelectorAll("#targets .target:not([hidden])")].map(b=>{
          const r=b.getBoundingClientRect();return [b.dataset.index,r.x,r.y,b.classList.contains('alt')]})""")
    def drag(dx,dy,shift=False):
        box=loc("#sky").bounding_box()
        x,y=box["x"]+box["width"]*.37,box["y"]+box["height"]*.48
        if shift:page.keyboard.down("Shift")
        page.mouse.move(x,y)
        page.mouse.down()
        page.mouse.move(x+dx,y+dy,steps=4)
        page.mouse.up()
        if shift:page.keyboard.up("Shift")
        frame()
    frame()
    initial=centers()
    base=page.evaluate("[uid,at]")
    drag(124,45)
    assert centers()!=initial and page.evaluate("[uid,at]")==base
    assert not loc("#modal").is_visible()
    rotated=centers()
    drag(-48,35,True)
    assert rotated!=centers()
    loc("#fit").click()
    frame()
    assert centers()==initial
    loc("#magnify").click()
    frame()
    assert "1,28" in loc("#zoomReadout").inner_text()
    loc("#shrink").click()
    frame()
    assert "1,00" in loc("#zoomReadout").inner_text()
    loc("#sky").hover()
    page.mouse.wheel(0,-135)
    page.wait_for_timeout(180)
    frame()
    assert loc("#zoomReadout").inner_text()!="1,00×"
    loc("#follow").click()
    frame()
    assert loc("#follow").get_attribute("aria-pressed")=="true"
    for i in [0,len(levels)-1]:
        page.evaluate("i=>go(i)",i)
        frame()
        box=loc("#sky").bounding_box()
        pos=loc(".target.active").bounding_box()
        assert abs(pos["x"]+pos["width"]/2-box["x"]-box["width"]/2)<2
        assert abs(pos["y"]+pos["height"]/2-box["y"]-box["height"]/2)<2
    loc("#fit").click()
    frame()
    loc("#spin").click()
    start=centers()
    page.wait_for_timeout(300)
    frame()
    assert centers()!=start
    loc("#spin").click()
    loc("#fit").click()
    for name in ("dim2","dim3","dim4","dim2","dim4"):
        loc("#"+name).click()
        frame()
        loc(".target.active").wait_for()
        assert loc("#"+name).get_attribute("aria-pressed")=="true"
        assert loc("#orbitCanvas").is_visible()==(name!="dim2")
    for i in reversed(range(len(levels))):
        page.evaluate("i=>go(i)",i)
        frame()
        children=page.evaluate("""()=>({pop:1+route.reduce((s,p,i)=>p.alt?s+orbit.currentCount(i):s,0),
            shown:[...document.querySelectorAll('#targets .target:not([hidden])')].map(b=>Number(b.dataset.index)),
            birth:populationByPeriod[at].born})""")
        assert children["pop"]==levels[i]["universos"],(i,children,levels[i])
        assert children["birth"]==levels[i]["nuevas"]
        assert children["shown"] and max(children["shown"])<=i
    print("4D · poblaciones por fecha",len(levels),"hitos",flush=True)
    loc("#line").click()
    loc("#full").click()
    frame()
    loc(".target.active").click()
    assert loc("#modal").is_visible()
    loc("#close").click()
    page.keyboard.press("Escape")
    loc("#dim3").click()
    frame()
    if state["universos"]>1:
        loc(".target.alt").first.click()
        assert loc(".comparison").count()==2
        loc(".comparison:not(.current) button").first.click()
        assert page.evaluate("uid")!=base[0]
    loc("#dim4").click()
    loc("#replayStart").click()
    frame()
    if len(levels)>1:
        loc("#speed").click()
        loc("#speed").click()
        loc("#play").click()
        loc(".target.active:not([data-index='0'])").wait_for()
        if page.evaluate("timer!==null"):loc("#play").click()
    page.reload()
    loc(".target.active").wait_for()
    assert page.evaluate("!tree&&dimension===4")
    loc("#report").click()
    assert loc(".rep-timeline tbody tr").count()==len(levels)
    assert loc(".rep-case").count()==state["restricciones"]
    assert loc(".rep-metrics div").count()==5
    assert loc(".rep-event").count()==state["eventos"]
    assert loc(".rep-continuation").count()==state["eventos"]-state["restricciones"]
    assert loc(".rep-maplink").count()==state["eventos"]
    if state.get("consultas"):
        assert loc(".rep-notebook").count()==1
        loc("#close").click()
        page.evaluate("openUniverse(state.referencia,state.periodos.length-1)")
    else:
        loc(".rep-rank .rep-jump").last.click()
    assert page.evaluate("[uid,at]")==[state["ganadores"][-1],len(levels)-1]
    assert not loc("#modal").is_visible()
    loc("#report").click()
    loc(".rep-timeline .rep-jump").first.click()
    assert page.evaluate("[uid,at]")==[state["ganadores"][-1],0]
    loc("#report").click()
    assert page.evaluate("""()=>[...document.querySelectorAll('.rep-event')].every(card=>{
        const b=card.querySelector('.rep-maplink').dataset;
        const entry=resolve(+b.dest)[+b.hito-1].e;
        return entry.pregunta===card.querySelector('h4').textContent&&+b.dest>=+b.first&&+b.dest<=+b.last;
    })""")
    card=loc(".rep-event").last
    question=card.locator("h4").text_content()
    card.locator(".rep-maplink").click()
    assert page.evaluate("route[at].e.pregunta")==question
    loc("#report").click()
    with tempfile.TemporaryDirectory() as tmp:
        with page.expect_download() as dl:
            page.get_by_text("Guardar Markdown",exact=True).click()
        target=Path(tmp)/"informe.md"
        dl.value.save_as(target)
        assert target.read_text("utf8")== (folder/"reporte.md").read_text("utf8")
    page.get_by_text("Explorar universos",exact=True).click()
    assert loc(".rep-index tbody tr").count()<=12
    loc(".rep-index select").select_option("1")
    loc(".rep-index input").fill("0")
    loc(".rep-index input").press("Enter")
    assert loc(".rep-index .error").inner_text()
    loc(".rep-index select").select_option("0")
    loc(".rep-index input").fill(str(state["universos"]))
    loc(".rep-index input").press("Enter")
    assert loc(".rep-index .rep-selected").count()==1
    loc(".rep-index .rep-selected button").click()
    assert page.evaluate("uid")==state["universos"]
    page.set_viewport_size({"width":390,"height":850})
    loc("#tree").tap()
    loc("#dim3").tap()
    frame()
    assert page.evaluate("document.documentElement.scrollWidth")==390
    cdp=page.context.new_cdp_session(page)
    rect=loc("#sky").bounding_box()
    def touch(event,offset):
        pts=[] if not offset else [dict(id=i,x=rect["x"]+rect["width"]/2+s*offset,
             y=rect["y"]+rect["height"]/2) for i,s in enumerate((-1,1))]
        cdp.send("Input.dispatchTouchEvent",dict(type=event,touchPoints=pts))
    touch("touchStart",38)
    touch("touchMove",74)
    touch("touchEnd",0)
    frame()
    assert loc("#zoomReadout").inner_text()!="1,00×"
    loc("#fit").tap()
    frame()
    if state["universos"]>1:
        loc(".target.alt").first.tap()
        assert loc("#modal").is_visible()
        loc("#close").tap()
    page.goto((folder/"reporte.html").resolve().as_uri())
    assert loc(".rep-event").count()==state["eventos"]
    card=loc(".rep-continuation").first if loc(".rep-continuation").count() else loc(".rep-case").first
    question=card.locator("h4").text_content()
    card.locator(".rep-maplink").click()
    loc(".target.active").wait_for()
    assert page.evaluate("dimension===4 && tree")
    assert page.evaluate("route[at].e.pregunta")==question
    assert not errors,errors
    page.close()
    print("OK · cámara, órbita, seguimiento, 2D/3D/4D, familias, reproducción, reporte y tacto")


if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("folder",nargs="?",type=Path)
    parser.add_argument("--browser",default="chrome",choices=["chrome","msedge","chromium"])
    parser.add_argument("--cpu",action="store_true")
    args=parser.parse_args()
    folder=args.folder or ROOT/max(catalog(ROOT).values(),key=lambda r:r["universos"])["corrida"]
    with sync_playwright() as pw:
        b=pw.chromium.launch(channel=args.browser if args.browser!="chromium" else None,
                             args=["--disable-webgl"] if args.cpu else [])
        check(b,folder,args.cpu)
        b.close()
