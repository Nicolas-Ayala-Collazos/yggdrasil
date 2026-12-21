"""Pruebas locales del selector de rutas. No descargan ni ejecutan modelos."""
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

import numpy as np
import pyarrow.parquet as pq

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
import itinerario as engine
import consultas
import datos


class Itinerario(unittest.TestCase):
    def test_demo_offline(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(engine, "urlopen") as api:
            folder = consultas.run(ROOT / "examples" / "san-andres.toml", root=Path(tmp), engine="python")
            with (folder / "estado.toml").open("a", encoding="utf8") as stream:
                stream.write("\n[notas_privadas]\nfecha = 2026-12-21\n")
            page = engine.demo(folder)
            self.assertNotIn("notas_privadas", page.read_text(encoding="utf8"))
            api.assert_not_called()
            self.assertEqual(len(list(datos.inventory(folder))), 15)
            payload = page.read_text(encoding="utf8").split('id="data">', 1)[1].split('</script>', 1)[0]
            result = json.loads(payload)
            self.assertEqual(result["dim"], 768)
            self.assertEqual(len(result["p"]), 11664)
            self.assertIn("viaje/afinidad · P8090 · 2965600", datos.overview(folder, 49485))
            self.assertIn("viaje/afinidad · P8000 · 2657600", datos.overview(folder, 49997))
            routes = pq.read_table(folder / "rutas_viaje.parquet")
            self.assertEqual(routes.num_rows, 131072)
            masks = np.array([0] + [p[1] for p in result["p"]])
            worlds = routes["universo"].to_numpy() - 1
            for col in engine.PROFILES:
                ids = routes[col].to_numpy()
                self.assertFalse(np.any(worlds & masks[ids]))
                np.testing.assert_array_equal(ids == 0, routes["planes"].to_numpy() == 0)
            self.assertEqual(engine.read(folder / "itinerario.toml")["referencia"], {
                "precio": 7994, "afinidad": 8090, "experiencia": 10266, "universo": 49485})

    def test_fichas_y_turnos(self):
        case = engine.read(ROOT / "examples" / "san-andres.toml")
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            engine.guide_tables(folder, case)
            for table, size in (("lugares", 16), ("platos", 20), ("turnos_comida", 9),
                                ("reglas_comida", len(case["viaje"]["guia"]["regla"]))):
                data = pq.read_metadata(folder / (table + ".parquet"))
                self.assertEqual(data.num_rows, size)
                self.assertEqual(data.row_group(0).column(0).compression, "ZSTD")

    def test_guia_opcional(self):
        with tempfile.TemporaryDirectory() as tmp:
            engine.guide_tables(Path(tmp), {"viaje": {}})
            self.assertEqual(list(Path(tmp).iterdir()), [])

    def test_fichas_invalidas(self):
        for table, key, value in (("lugar", "url", "http://example.org"),
                                  ("lugar", "carta", "https://example.org/no-registrado"),
                                  ("plato", "lugar", "sin_origen"),
                                  ("plato", "importe", -1), ("plato", "importe", 1.2),
                                  ("plato", "importe", True), ("turno", "dia", 5),
                                  ("turno", "opciones", ["ausente"]),
                                  ("regla", "turnos", ["sin_turno"]),
                                  ("regla", "modo", "desconocido")):
            with self.subTest(table=table, key=key, value=value), tempfile.TemporaryDirectory() as tmp:
                case = engine.read(ROOT / "examples" / "san-andres.toml")
                case["viaje"]["guia"][table][0][key] = value
                with self.assertRaises(ValueError):
                    engine.guide_tables(Path(tmp), case)
                self.assertEqual(list(Path(tmp).iterdir()), [])

    def test_texto_desconocido_offline(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(engine, "urlopen") as api:
            with self.assertRaisesRegex(ValueError, "regenerar"):
                engine.embed(Path(tmp), [("conversacion", "texto nuevo")], offline=True)
            api.assert_not_called()

    def test_todos_los_subconjuntos(self):
        rng = np.random.default_rng(124)
        for n in range(8):
            codes = rng.integers(1 << n, size=62)
            scores = rng.integers(-5, 9, size=len(codes))
            tie = rng.integers(21, size=len(codes))
            result = engine.winners(codes, scores, tie, n)
            for world in range(1 << n):
                valid = [i for i, mask in enumerate(codes) if not world & mask]
                expected = min(valid, key=lambda i: (-scores[i], tie[i], i), default=-1)
                self.assertEqual(result[world], expected+1)

    def test_sin_plan(self):
        empty = np.array([], dtype=int)
        np.testing.assert_array_equal(engine.winners(empty, empty, empty, 3), np.zeros(8))

    def test_cache_del_modelo_y_normalizacion(self):
        docs = [("d", "search_document: paseo"), ("q", "search_query: paseo")]
        with tempfile.TemporaryDirectory() as tmp, patch.object(engine, "urlopen") as api:
            folder = Path(tmp)
            api.return_value.__enter__.return_value.read.return_value = json.dumps(
                {"embeddings": [[4, 3], [0, 1]]}).encode()
            first = engine.embed(folder, docs)
            np.testing.assert_allclose(first, [[0.8, 0.6], [0, 1]])
            np.testing.assert_allclose(engine.embed(folder, docs[::-1]), first[::-1])
            api.assert_called_once()
            with pq.ParquetFile(folder / "embeddings.parquet") as artifact:
                self.assertEqual(artifact.metadata.row_group(0).column(0).compression, "ZSTD")

    def test_afinidad_acotada_por_grupo(self):
        case = {
            "grupo": [{"id": "dia", "opcion": [
                {"id": "playa", "nombre": "Playa"}, {"id": "tren", "nombre": "Tren"}]}],
            "consulta": [{"pregunta": "Playa", "revisar": "dia"}],
            "viaje": {"consulta": "Playa", "interes": [
                {"nombre": "Mar", "texto": "Playa", "grupos": ["dia"]}]}
        }
        vectors = np.array([[1, 0], [0, 1], [1, 0], [1, 0], [1, 0]], dtype=float)
        with tempfile.TemporaryDirectory() as tmp, patch.object(engine, "embed", return_value=vectors):
            weights, dim = engine.affinities(Path(tmp), case)
            self.assertEqual(dim, 2)
            self.assertEqual(weights["Mar"], {"playa": 1400, "tren": 0})
            self.assertEqual(weights["Q1"], weights["Mar"])

    def test_enlace_y_embebido_idempotente(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            book = folder / "consultas.html"
            book.write_text((ROOT / "assets" / "consultas.html").read_text(encoding="utf8")
                            .replace("{{datos}}", "{}"), encoding="utf8")
            for _ in range(2):
                engine.render(folder, {"texto": "</script><script>fallar()"})
            self.assertEqual(book.read_text("utf8").count('id="viaje"'), 1)
            self.assertNotIn("<script>fallar()", (folder / "viaje.html").read_text("utf8"))
