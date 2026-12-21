"""Compara resultados completos y mide ejecuciones alternadas sobre el mismo caso."""
import argparse
import contextlib
import io
from pathlib import Path
from statistics import median
import sys
import tempfile
import time

import pyarrow.parquet as pq

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
import consultas
import itinerario


def compare(left, right):
    files = sorted(path.name for path in left.glob("*.parquet"))
    if not files or files != sorted(path.name for path in right.glob("*.parquet")):
        raise AssertionError("Inventarios de tablas diferentes o vacíos.")
    for name in files:
        a = pq.read_table(left / name)
        b = pq.read_table(right / name)
        if not a.equals(b):
            raise AssertionError(f"Datos diferentes en {name}.")
    return len(files)


def benchmark(case, times, answers=None):
    samples = {"python": [], "rust": []}
    for i in range(times):
        with tempfile.TemporaryDirectory() as temp:
            results = {}
            for name in (list(samples) if i % 2 == 0 else list(reversed(samples))):
                with contextlib.redirect_stdout(io.StringIO()):
                    start = time.perf_counter()
                    results[name] = consultas.run(case, answers, root=Path(temp), engine=name)
                    samples[name].append(time.perf_counter() - start)
                    if case.resolve() == (ROOT / "examples" / "san-andres.toml").resolve():
                        itinerario.prepare(results[name], offline=True)
            tables = compare(results["python"], results["rust"])
    print(f"{tables} tablas idénticas en cada una de las {times} comparaciones.")
    for name, values in samples.items():
        print(f"{name} · mediana {median(values):.3f} s · muestras " +
              ", ".join(f"{v:.3f}" for v in values))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--caso", type=Path, default=ROOT / "examples" / "san-andres.toml")
    parser.add_argument("--respuestas", type=Path)
    parser.add_argument("--repeticiones", type=int, default=3)
    args = parser.parse_args()
    if args.repeticiones < 1:
        parser.error("Indica al menos una repetición.")
    benchmark(args.caso, args.repeticiones, args.respuestas)
