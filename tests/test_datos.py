"""Pruebas de la consulta local y la equivalencia del motor nativo."""
import os
from pathlib import Path
import random
import sys
import tempfile
import unittest
from unittest.mock import patch

import pyarrow as pa
import pyarrow.parquet as pq

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
import datos
import consultas
import motor


class Data(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.folder = Path(temp.name)
        self.plans = [
            dict(plan=1, total=99, equilibrio=10, comodidad=8, requisitos=["a"]),
            dict(plan=2, total=50, equilibrio=2, comodidad=6, requisitos=[]),
        ]
        consultas.store_worlds(self.folder, self.plans, ["a"], {}, 10)
        consultas.save(self.folder, "planes", self.plans)

    def test_select_and_export(self):
        self.assertEqual([x[0] for x in datos.inventory(self.folder)], ["universos", "planes"])
        table = datos.query(self.folder, "universos", ["planes=1", "condicional=true"], ["universo"])
        self.assertEqual(table.to_pylist(), [{"universo": 2}])
        path = self.folder / "muestra.parquet"
        datos.export(table, path)
        self.assertTrue(pq.read_table(path).equals(table))
        self.assertEqual(pq.read_metadata(path).row_group(0).column(0).compression, "ZSTD")
        with self.assertRaises(FileExistsError):
            datos.export(table, path)
        self.assertEqual(len(datos.query(self.folder, "planes", limit=1)), 1)

    def test_overview(self):
        self.assertIn("equilibrio · P1 · 99", datos.overview(self.folder, 1))
        self.assertIn("equilibrio · P2 · 50", datos.overview(self.folder, 2))
        with self.assertRaises(ValueError):
            datos.overview(self.folder, 3)

    def test_bad_input(self):
        for kw in [dict(columns=["unknown"]), dict(filters=["condicional=nope"]),
                   dict(filters=["unknown=3"]), dict(limit=0), dict(filters=["plan=1"])]:
            with self.assertRaises(ValueError):
                datos.query(self.folder, "universos", **kw)
        with self.assertRaises(ValueError):
            datos.query(self.folder, "../plan")
        with self.assertRaises(ValueError):
            datos.export(pa.table({"x": [1]}), self.folder / "x.csv")

    def test_binary_choice(self):
        with patch.dict(os.environ, {"YGGDRASIL_RUST": ""}):
            self.assertIsNone(motor.executable("auto"))
        with patch.dict(os.environ, {"YGGDRASIL_RUST": "relative"}):
            with self.assertRaises(ValueError):
                motor.executable("rust")
            self.assertIsNone(motor.executable("python"))

    def test_native(self):
        try:
            binary = motor.executable("rust")
        except ValueError as exc:
            if os.environ.get("YGGDRASIL_RUST"):
                raise
            self.skipTest(str(exc))
        rng = random.Random(179)
        for n in [0, 1, 5, 8, 16]:
            keys = [f"k{i}" for i in range(n)]
            choices = [*keys, "known", "off"]
            plans = [dict(plan=i+1, total=rng.randrange(5), equilibrio=rng.randrange(3),
                          comodidad=rng.randrange(3),
                          requisitos=rng.sample(choices, rng.randrange(min(5, len(choices)+1))))
                     for i in range(42)]
            facts = {"off": {"valor": False}, "known": {"valor": True}}
            args = plans, keys, facts, 10
            expected = list(consultas.scenario_rows(*args))
            actual = [row for batch in motor.batches(binary, *args) for row in batch.tolist()]
            self.assertEqual(actual, expected)
        self.assertEqual(next(motor.batches(binary, [], [], {}, 1)).tolist(), [[0, 0, 0, 0]])


if __name__ == "__main__":
    unittest.main()
