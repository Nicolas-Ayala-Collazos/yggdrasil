"""Pruebas del reloj virtual, límites, correcciones, planes y persistencia."""
import sys
import tempfile
import tomllib
import unittest
from pathlib import Path
import pyarrow.parquet as pq

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/"scripts"))
import consultas as engine
import tiempo
import vista


def rows(folder,stem):
    return pq.read_table(folder/(stem+".parquet")).to_pylist()


class Consultas(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root=Path(tmp.name)
        self.sample=(ROOT/"references"/"consultas.md").read_text("utf8").split("```toml")[1].split("```")[0]
        self.case=self.root/"caso.toml"
        self.case.write_text(self.sample,encoding="utf8")

    def run_case(self, body=None, correction=None):
        if body is not None:
            self.case.write_text(body,encoding="utf8")
        note=None
        if correction is not None:
            note=self.root/"correccion.toml"
            note.write_text(correction,encoding="utf8")
        return engine.run(self.case,note,self.root)

    def test_clock(self):
        data=tiempo.calendar_rows("2024-02-29",["Inicio","Mes 2","Año 1","Década 1","2 siglos","2 milenios"])
        self.assertEqual([r["fecha"] for r in data],["2024-02-29","2024-04-29","2025-02-28","2034-02-28","2224-02-29","4024-02-29"])
        with self.assertRaises(ValueError):
            tiempo.calendar_rows("2026-12-20",["Milenio 8"])
        with self.assertRaises(ValueError):
            tiempo.calendar_rows("2026-12-20",["Año 10","1 década"])

    def test_guide(self):
        r=self.run_case()
        s=engine.read(r/"estado.toml")
        self.assertEqual((s["universos"],s["preguntas"],s["planes"]),(2,8,2))
        self.assertIn("7 de mayo de 2027",s["caso_fijo"])
        self.assertEqual([x["equilibrio"] for x in rows(r,"universos")],[2,1])
        self.assertEqual([x["planes"] for x in rows(r,"universos")],[2,1])
        self.assertEqual([x["total"] for x in rows(r,"planes")],[0,55000])
        steps=rows(r,"preguntas")
        self.assertEqual(steps[-1]["fecha_virtual"],"4026-12-20")
        self.assertEqual(steps[-1]["dias_virtuales"],730485)
        self.assertEqual([x["turno"] for x in steps],list(range(1,9)))
        self.assertEqual(len({x["pregunta"] for x in steps}),8)
        self.assertTrue(all(a["fecha_virtual"]<=b["fecha_virtual"] for a,b in zip(steps,steps[1:])))
        self.assertEqual(rows(r,"hitos")[-1]["acumuladas"],8)
        self.assertIn("sala",steps[3]["recomendacion"])
        graph=tiempo.read_graph(r)
        self.assertEqual([o["accion"] for o in graph[1]["opciones"]],["Sí","No"])
        self.assertEqual(len({o["efecto"] for o in graph[1]["opciones"]}),2)
        self.assertEqual(len(rows(r,"recomendaciones")),6)
        self.assertEqual(len(rows(r,"evolucion")),2)
        for x in r.glob("*.parquet"):
            self.assertEqual(pq.ParquetFile(x).metadata.row_group(0).column(0).compression,"ZSTD")
        vista.refresh(r)
        note=tiempo.get_feedback(dict(corrida=r.name,universo=2,hito=2,nota="Revisar"),self.root)
        self.assertEqual(note["historial"][-1]["accion"],"No")
        self.assertIn("7 de mayo",note["contexto"])

    def test_confirmed(self):
        original=self.run_case()
        before=(original/"estado.toml").read_bytes()
        r=self.run_case(self.sample.replace('"2026-12-20"','2026-12-20'),
                        '[sala]\nvalor=false\nfuente="Confirmado en el ejemplo"\nfecha=2026-12-20')
        self.assertEqual((original/"estado.toml").read_bytes(),before)
        self.assertNotEqual(original,r)
        self.assertEqual(engine.read(r/"estado.toml")["restricciones"],0)
        self.assertEqual(rows(r,"universos")[0]["planes"],1)
        self.assertNotIn("aún no",rows(r,"recomendaciones")[1]["respuesta"])
        self.assertIn("Confirmado",rows(r,"recomendaciones")[1]["respuesta"])
        self.assertFalse(any(q["plan"]==2 for q in rows(r,"preguntas")))

    def test_extend(self):
        parent=self.run_case(correction='[sala]\nvalor=false\nfuente="Ejemplo"')
        more=self.root/"mas.toml"
        more.write_text('[[consulta]]\nperiodo="Milenio 3"\ntitulo="Tercera revisión"\npregunta="¿Qué cambió?"\nrespuesta="El reloj."\nrecomendacion="Conservar la fecha."\n',encoding="utf8")
        r=engine.run(parent/"consultas.toml",root=self.root,extend=more)
        self.assertEqual(engine.read(r/"estado.toml")["amplia"],parent.name)
        self.assertEqual(len(rows(r,"hitos")),6)
        self.assertEqual(rows(r,"preguntas")[:-1],rows(parent,"preguntas"))
        self.assertEqual(rows(r,"universos"),rows(parent,"universos"))
        self.assertEqual(rows(r,"hitos")[-1]["fecha"],"5026-12-20")

    def test_sin_plan(self):
        r=self.run_case(self.sample.replace('nombre = "Virtual"','nombre = "Virtual"\nrequiere = ["sala"]'),
                        '[sala]\nvalor=false\nfuente="Sin cupo"')
        s=engine.read(r/"estado.toml")
        self.assertEqual((s["sin_plan"],s["viables"]),(1,0))
        self.assertEqual(rows(r,"universos")[0]["ahorro"],0)

    def test_no_catalog(self):
        r=self.run_case(self.sample.split("[[grupo]]")[0].replace('revisar = "total"','').replace('revisar = "lugar"',''))
        self.assertFalse((r/"planes.parquet").exists())
        self.assertNotIn("P1 · $0",(r/"recomendaciones.md").read_text("utf8"))
        self.assertEqual(engine.read(r/"estado.toml")["planes"],0)

    def test_validation(self):
        for before,after in [('tipo = "verificar"','tipo = "gusto"'),
                             ('clave = "sala"',''),
                             ('revisar = "total"','revisar = "lugar"'),
                             ('requiere = ["sala"]','requiere = ["secreto"]'),
                             ('importe = 50000','importe = -10')]:
            with self.assertRaises(ValueError):
                self.run_case(self.sample.replace(before,after))
        with self.assertRaises(ValueError):
            self.run_case(self.sample,'[sala]\nvalor=true')
        self.assertEqual(list(self.root.glob("20*")),[])

    def test_plan_logic(self):
        c=dict(base=[dict(nombre="Común",importe=90)],consulta=[],grupo=[
            dict(id="uno",nombre="Primero",opcion=[dict(id=k,nombre=k,importe=10,detalle="a",excluye=["d"] if k=="a" else []) for k in "ab"]),
            dict(id="dos",nombre="Segundo",opcion=[dict(id=k,nombre=k,importe=5,detalle="b",junto=["b"] if k=="d" else []) for k in "cd"])])
        _,_,plans,_=engine.catalog(c,[])
        self.assertEqual([p["opciones"] for p in plans],[["a","c"],["b","c"],["b","d"]])
        self.assertEqual({p["total"] for p in plans},{105})

    def test_prefixes(self):
        plans=[dict(plan=1,total=20,equilibrio=4,comodidad=0,requisitos=["x","y"]),
               dict(plan=2,total=10,equilibrio=1,comodidad=4,requisitos=["y"]),
               dict(plan=3,total=12,equilibrio=1,comodidad=3,requisitos=["x"])]
        events=[dict(id=i,restriccion="dato") for i in (1,2)]
        engine.store_worlds(self.root,plans,["x","y"],{},10)
        engine.evolution(self.root,events,["x","y"],{"y"})
        worlds=rows(self.root,"universos")
        self.assertEqual([w["planes"] for w in worlds],[3,1,1,0])
        history=rows(self.root,"evolucion")
        self.assertEqual(len(history),6)
        self.assertEqual([w["referencia"] for w in history if w["hito"]==1],[2,4])
        for row in history:
            self.assertTrue(row["primero"]<=row["referencia"]<=row["ultimo"])
            self.assertEqual(row["equilibrio"],worlds[row["referencia"]-1]["equilibrio"])

    def test_html(self):
        r=self.run_case(self.sample.replace("Una tarde","</script><img src=x> Una tarde"))
        for name in ["consultas.html","arbol.html","reporte.html"]:
            self.assertNotIn("<img src=x>",(r/name).read_text("utf8"))


if __name__=="__main__":
    unittest.main()
