"""Pruebas sin red ni modelos. Ejecutar desde la raíz con python -m unittest discover -s tests."""
import argparse
import copy
import json
import sys
import tempfile
import tomllib
import unittest
from datetime import date
from pathlib import Path
from unittest.mock import patch

import numpy as np
import pyarrow.parquet as pq

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import escala
import informe
import simular
import tiempo
import vista


def answer(block="", kind="ninguno", revision="Tomar una nota breve"):
    return dict(titulo="Prueba", pregunta="¿Qué cambiarías?", reaccion="Prefiero que sea una prueba pequeña.",
                tipo=kind, restriccion=block, efecto_aceptar="El plan inicial continúa.",
                aprendizaje_aceptar="Valorar el coste.", valores_aceptar=[8, 6, 7],
                revision=revision, efecto_revision="Se reduce el alcance del plan.",
                aprendizaje_revision="Priorizar la corrección.", valores_revision=[7, 9, 8])


def settings(**extra):
    return argparse.Namespace(**dict(dict(meta="Meta", plan="Plan", contexto="", minutos=None, limite=31,
                                          periodos=["Día 1", "Mes 1", "Año 1"], inicio="2024-02-29",
                                          semilla=0, preguntas=None, todo=True, desde=None), **extra))


class Motor(unittest.TestCase):
    def setUp(self):
        self.case = tomllib.loads(escala.DEMO.read_text("utf8"))
        self.a = settings()
        self.dates = tiempo.calendar_rows(self.a.inicio, self.a.periodos)
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)

    def tearDown(self):
        self.tmp.cleanup()

    def test_calendar(self):
        jan = tiempo.calendar_rows("2024-01-31", ["Inicio","Día 1","Semana 2","Mes 1","Mes 2","Año 1"])
        self.assertEqual([r["fecha"] for r in jan],
                         ["2024-01-31","2024-02-01","2024-02-14","2024-02-29","2024-03-31","2025-01-31"])
        self.assertEqual(sum(r["salto"] for r in jan),366)
        self.assertEqual(self.dates[-1]["fecha"],"2025-02-28")
        with self.assertRaises(ValueError):
            tiempo.calendar_rows("2024-01-31",["Mes 1","29 días"])
        with self.assertRaises(ValueError):
            tiempo.calendar_rows("2024-01-31",["Luego"])

    def test_no_forced_branch_even_with_legacy_todo(self):
        events = simular.explore(self.a,self.dates,"",model_fn=lambda *_:answer())
        self.assertEqual(len(simular.paths_and_ranges(events)),1)
        self.assertTrue(all(e["tipo"]=="ninguno" and len(e["opciones"])==1 for e in events))
        raw = answer("5 minutos","seguridad")
        event = simular.make_event(1,self.dates[0],"Plan",raw,None)
        self.assertFalse(event["restriccion"])

    def test_isolation_and_final_fork(self):
        calls = []
        def generate(ctx,seed):
            calls.append(copy.deepcopy(ctx))
            if seed in (1,4):
                return answer("El presupuesto resulta insuficiente.","coste")
            return answer()
        events = simular.explore(self.a,self.dates,"",model_fn=generate)
        routes = simular.paths_and_ranges(events)
        self.assertEqual(len(events),5)
        self.assertEqual(len(routes),3)
        self.assertEqual(calls[1]["historial_simulado"]["ultimos_intercambios"][0]["accion"],"Aceptar")
        self.assertEqual(calls[2]["historial_simulado"]["ultimos_intercambios"][0]["accion"],"Adaptar")
        self.assertNotEqual(calls[1]["plan_actual"],calls[2]["plan_actual"])
        for uid, route in enumerate(routes,1):
            self.assertEqual(route,[o for _,o in tiempo.path_choices(events,"dialogo",uid,3)])
        self.assertEqual(events[0]["opciones"][0]["ultimo"],2)
        self.assertEqual(events[0]["opciones"][1]["primero"],3)

    def test_capacity(self):
        self.a.limite=2
        events=simular.explore(self.a,self.dates,"",model_fn=lambda *_:answer("Falta autorización de acceso.","permiso"))
        self.assertEqual(len(events),1)
        routes=simular.paths_and_ranges(events)
        self.assertEqual(len(routes),2)
        self.assertTrue(routes[0][0]["condicional"])

    def test_short_restriction_and_question_in_assumed_branch(self):
        ans = answer("Sin permiso", "permiso")
        event = simular.make_event(1, self.dates[0], "Editar en remoto", ans, None)
        self.assertEqual(len(event["opciones"]),2)
        self.assertTrue(event["opciones"][0]["condicional"])
        ans = answer("Mi disponibilidad cambió y no puedo revisar el jueves.", "tiempo")
        event = simular.make_event(2, self.dates[1], "Revisar el jueves", ans, 105, True)
        self.assertEqual(len(event["opciones"]),2)
        self.assertEqual(event["pregunta"],ans["pregunta"])
        self.assertEqual(event["reaccion"],ans["reaccion"])

    def test_time_guard(self):
        self.assertEqual(simular.minutes_needed("Entrevista diaria de 15 minutos"),105)
        self.assertEqual(simular.minutes_needed("Media hora: 0,5 horas semanales"),30)
        self.assertTrue(simular.time_block("10 minutos quincenales",5))
        self.assertFalse(simular.time_block("5 minutos por semana",5))
        event=simular.make_event(1,self.dates[0],"10 minutos al día",answer(revision="5 minutos diarios"),5)
        self.assertTrue(event["opciones"][0]["condicional"])
        self.assertFalse(event["opciones"][1]["condicional"])
        self.assertEqual(simular.minutes_needed(event["opciones"][1]["decision"]),5)

    def test_inconsistent_case(self):
        self.case["hito"][1]["restriccion"]=""
        with self.assertRaises(ValueError):
            escala.parse_case(self.case,date.today())

    def test_all_combinations_and_batch_boundaries(self):
        self.case["hito"]=self.case["hito"][:7]
        events, forks=escala.parse_case(self.case,date(2026,12,20))
        self.assertEqual(forks,5)
        count=1<<forks
        viable,winners,hist=escala.calculate(self.root,events,forks,3)
        table=pq.read_table(self.root/"universos.parquet").to_pylist()
        self.assertEqual((len(table),sum(hist),viable),(count,count,8))
        for row in table:
            route=list(tiempo.path_choices(events,"lote",row["universo"],count))
            encoded="".join(str(int(o["accion"]=="Adaptar")) for _,o in route if o["accion"]!="Continuar")
            self.assertEqual(int(encoded,2),row["codigo"])
            self.assertEqual(row["condicional"],any(o["condicional"] for _,o in route))
        for key,winner in zip(tiempo.CRITERIA,winners):
            self.assertEqual(winner,max((r for r in table if not r["condicional"]),key=lambda r:r[key])["universo"])
        self.assertEqual(escala.calculate(self.root,events,forks,32),(viable,winners,hist))
        self.assertEqual(pq.read_table(self.root/"universos.parquet").to_pylist(),table)

    def test_no_restrictions_single_route(self):
        folder=escala.run(escala.DEMO,root=self.root,until="Día 1")
        state=tomllib.loads((folder/"estado.toml").read_text("utf8"))
        self.assertEqual(state["universos"],1)
        self.assertEqual(state["restricciones"],0)
        self.assertEqual(state["ganadores"],[1,1,1])
        self.assertEqual(np.load(folder/"tensor.npy").shape,(1,2,3))

    def test_full_live_without_ollama(self):
        def api(route,**kw):
            self.assertEqual(route,"embed")
            return {"embeddings":[[0.5,1.0]]*len(kw["input"])}
        def synth(ctx,seed):
            return answer("Se necesita un permiso de escritura.","permiso") if seed==1 else answer()
        with patch.object(simular,"simulate",synth),patch.object(simular,"api",api):
            folder=simular.run(self.a,root=self.root)
            state=tomllib.loads((folder/"estado.toml").read_text("utf8"))
            self.assertEqual(state["ganadores"],[2]*3)
            events=tiempo.read_graph(folder)
            self.assertEqual(len(events),5)
            self.assertEqual(np.load(folder/"tensor.npy").shape,(2,3,4))
            note=dict(corrida=folder.name,universo=1,hito=2,nota="Corregir la fecha de la próxima revisión.")
            past=tiempo.get_feedback(note,self.root)
            self.assertEqual(len(past["historial"]),2)
            self.assertTrue(past["condicional"])
            follow=simular.run(settings(desde=note,meta=None,plan=None,inicio=None,periodos=["Día 1"]),self.root)
            info=tomllib.loads((follow/"estado.toml").read_text("utf8"))
            self.assertEqual(info["viables"],0)
            self.assertEqual(info["dias_previos"],self.dates[1]["dias"])
            self.assertEqual(info["inicio"],self.dates[1]["fecha"])
            self.assertEqual(len(tiempo.get_feedback(dict(note,corrida=follow.name,hito=1),self.root)["historial"]),3)
            with self.assertRaises(ValueError):
                tiempo.get_feedback(dict(note,universo=3),self.root)
            with self.assertRaises(ValueError):
                tiempo.get_feedback(dict(note,corrida="../perfil.md"),self.root)

    def test_report_with_shared_forks(self):
        folder=escala.run(escala.DEMO,root=self.root,until="Mes 1")
        info=tomllib.loads((folder/"estado.toml").read_text("utf8"))
        events=tiempo.read_graph(folder)
        timeline=pq.read_table(folder/"hitos.parquet").to_pylist()
        self.assertEqual([r["universos"] for r in timeline],[1,2,4,8,16])
        self.assertEqual(sum(r["nuevas"] for r in timeline),15)
        self.assertEqual(sum(r["restricciones"] for r in timeline),4)
        self.assertEqual(timeline[-1]["dias"],31)
        self.assertEqual(timeline[-1]["sin_condiciones"],4)
        self.assertIn("Tiempo simulado",(folder/"reporte.html").read_text("utf8"))
        self.assertIn("Tiempo de cálculo",(folder/"reporte.md").read_text("utf8"))
        self.assertEqual(informe.duration("2024-02-29","2025-02-28"),"1 año")
        self.assertEqual(informe.duration("2026-01-31","2026-03-01"),"1 mes 1 día")
        info["universos"]+=1
        with self.assertRaises(ValueError):
            informe.levels(events,info)

    def test_safe_offline_html(self):
        data=[dict(opciones=[dict(vector=[12345678],decision="</script><img src=x>")])]
        page=vista.page_html(data,dict(meta="</script>"))
        self.assertNotIn("<img src=x>",page)
        self.assertNotIn("12345678",page)
        self.assertIn("connect-src 'none'",page)


if __name__ == "__main__":
    unittest.main()
