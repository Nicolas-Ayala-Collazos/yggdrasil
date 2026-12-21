"""Inspecciona y filtra los Parquet de una simulación local sin cargar el visor."""
from __future__ import annotations

import argparse
from pathlib import Path

import pyarrow as pa
import pyarrow.dataset as ds
import pyarrow.parquet as pq

TABLES = ("universos", "planes", "preguntas", "recomendaciones", "hitos", "evolucion", "grafo", "herencia",
          "embeddings", "afinidades", "puntuacion_viaje", "rutas_viaje",
          "lugares", "platos", "turnos_comida", "reglas_comida")
PROFILES = ("ahorro", "equilibrio", "comodidad")


def source(folder, name):
    if name not in TABLES:
        raise ValueError("Tabla desconocida.")
    path = Path(folder) / (name + ".parquet")
    if not path.is_file() or path.is_symlink():
        raise ValueError(f"No se encontró la tabla local {name}.")
    return path


def inventory(folder):
    for name in TABLES:
        if not (Path(folder) / (name + ".parquet")).is_file():
            continue
        with pq.ParquetFile(source(folder, name)) as table:
            meta = table.metadata
            yield name, meta.num_rows, table.schema_arrow.names


def condition(schema, filters):
    expr = None
    for clause in filters:
        name, equals, value = clause.partition("=")
        if not equals or name not in schema.names:
            raise ValueError(f"Filtro inválido «{clause}». Usa columna=valor.")
        kind = schema.field(name).type
        if pa.types.is_integer(kind):
            value = int(value)
        elif pa.types.is_boolean(kind):
            options = {"true": True, "false": False, "1": True, "0": False}
            if value.lower() not in options:
                raise ValueError("Usa true o false para una columna booleana.")
            value = options[value.lower()]
        elif not pa.types.is_string(kind):
            raise ValueError(f"No se admite comparación directa para {kind}.")
        check = ds.field(name) == pa.scalar(value, type=kind)
        expr = check if expr is None else expr & check
    return expr


def query(folder, name, filters=(), columns=None, limit=5):
    """Lee las columnas y filas solicitadas. Los filtros se pasan al lector de Parquet."""
    if not 1 <= limit <= 10000:
        raise ValueError("El límite debe estar entre 1 y 10000 filas.")
    table = ds.dataset(str(source(folder, name)), format="parquet")
    if columns is not None and (not columns or len(columns) != len(set(columns))
                                or set(columns) - set(table.schema.names)):
        raise ValueError("Revisa las columnas elegidas en el inventario.")
    scanner = table.scanner(columns=columns, filter=condition(table.schema, filters),
                            batch_size=min(limit * 16, 8192), batch_readahead=1)
    return scanner.head(limit)


def overview(folder, number):
    if number < 1:
        raise ValueError("El número de universo empieza en 1.")
    rows = query(folder, "universos", [f"universo={number}"], limit=1).to_pylist()
    if not rows:
        raise ValueError("El universo está fuera de la simulación.")
    world = rows[0]
    result = [f"U{number}"]
    if "planes" not in world:
        return result + [f"{key} = {value}" for key, value in world.items()]
    result.append(f"{world['planes']} planes compatibles")
    for profile in PROFILES:
        pid = world[profile]
        if pid:
            plan = query(folder, "planes", [f"plan={pid}"], ["total"], 1).to_pylist()
            if not plan:
                raise ValueError(f"Faltan datos para P{pid}.")
            result.append(f"{profile} · P{pid} · {plan[0]['total']}")
    if (Path(folder) / "rutas_viaje.parquet").is_file():
        rows = query(folder, "rutas_viaje", [f"universo={number}"], limit=1).to_pylist()
        if rows:
            for label in ("precio", "afinidad", "experiencia"):
                pid = rows[0][label]
                if pid:
                    found = query(folder, "planes", [f"plan={pid}"], ["total"], 1).to_pylist()
                    if not found:
                        raise ValueError(f"Faltan datos para P{pid}.")
                    result.append(f"viaje/{label} · P{pid} · {found[0]['total']}")
    return result


def export(table, destination):
    dest = Path(destination)
    if dest.suffix.lower() != ".parquet":
        raise ValueError("La exportación debe terminar en .parquet.")
    with dest.open("xb") as stream:
        pq.write_table(table, stream, compression="zstd")


def main(argv=None):
    parser = argparse.ArgumentParser(prog="yggdrasil datos" if __package__ else None, description=__doc__)
    parser.add_argument("carpeta", type=Path, help="Carpeta de la simulación.")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--tabla", choices=TABLES)
    mode.add_argument("--universo", type=int, help="Resumen de planes ganadores de un universo.")
    parser.add_argument("--donde", action="append", default=[], metavar="COLUMNA=VALOR",
                        help="Se puede repetir para combinar filtros de igualdad.")
    parser.add_argument("--columnas", nargs="+")
    parser.add_argument("--limite", type=int, help="Máximo de filas a mostrar o exportar. Por defecto 5.")
    parser.add_argument("--exportar", type=Path, help="Guarda la selección en un Parquet nuevo con Zstandard.")
    args = parser.parse_args(argv)
    try:
        if not args.tabla and (args.donde or args.columnas or args.limite is not None or args.exportar):
            parser.error("Para filtrar, limitar o exportar elige --tabla.")
        if args.universo is not None:
            print("\n".join(overview(args.carpeta, args.universo)))
        elif args.tabla:
            data = query(args.carpeta, args.tabla, args.donde, args.columnas,
                         5 if args.limite is None else args.limite)
            if args.exportar:
                export(data, args.exportar)
                print(f"{len(data)} filas · {args.exportar}")
            else:
                print(" | ".join(data.column_names))
                for row in data.to_pylist():
                    print(" | ".join(map(str, row.values())))
        else:
            rows = list(inventory(args.carpeta))
            if not rows:
                raise ValueError("La carpeta no contiene resultados Parquet de Yggdrasil.")
            for name, size, fields in rows:
                print(f"{name} · {size} filas · {', '.join(fields)}")
    except (OSError, ValueError, TypeError, OverflowError, pa.ArrowException) as exc:
        parser.error(str(exc))


if __name__ == "__main__":
    main()
