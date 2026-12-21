"""Transporte local para el motor opcional. Solo se envían identificadores y números."""
from __future__ import annotations

import os
import struct
import subprocess
from pathlib import Path

import numpy as np

BATCH = 32768
RECORD = struct.Struct("<IIqqq")
MODES = ("auto", "python", "rust")


def executable(mode):
    if mode not in MODES:
        raise ValueError("Motor desconocido.")
    if mode == "python":
        return None
    configured = os.environ.get("YGGDRASIL_RUST")
    if configured:
        path = Path(configured).expanduser()
        if not path.is_absolute():
            raise ValueError("YGGDRASIL_RUST requiere la ruta absoluta de un ejecutable de confianza.")
    elif mode == "auto":
        return None
    else:
        filename = "yggdrasil-motor.exe" if os.name == "nt" else "yggdrasil-motor"
        path = Path(__file__).resolve().parents[1] / "native" / "target" / "release" / filename
    if not path.is_file() or (os.name == "nt" and path.suffix.lower() != ".exe"):
        raise ValueError("Compila native/Cargo.toml o indica el ejecutable en YGGDRASIL_RUST.")
    return path


def encode(plans, pending, facts, units):
    forbidden = {k for k, v in facts.items() if not v["valor"]}
    bits = {key: 1 << i for i, key in enumerate(reversed(pending))}
    payload = bytearray(12)
    for p in plans:
        if not forbidden.isdisjoint(p["requisitos"]):
            continue
        required = 0
        for key in p["requisitos"]:
            required |= bits.get(key, 0)
        cost = p["total"]
        payload.extend(RECORD.pack(p["plan"], required, cost, cost - units * p["equilibrio"],
                                   cost - units * p["comodidad"]))
    struct.pack_into("<4sII", payload, 0, b"YGG1", len(pending), (len(payload) - 12) // RECORD.size)
    return payload


def batches(path, plans, pending, facts, units):
    """Lee lotes acotados. Antes de responder el motor consume toda la entrada."""
    data = encode(plans, pending, facts, units)
    worlds = 1 << len(pending)
    with subprocess.Popen([str(path)], stdin=subprocess.PIPE, stdout=subprocess.PIPE) as child:
        try:
            child.stdin.write(data)
            child.stdin.close()
            for offset in range(0, worlds, BATCH):
                count = min(BATCH, worlds - offset)
                buf = child.stdout.read(count * 16)
                if len(buf) != count * 16:
                    raise ValueError("El motor Rust entregó un lote incompleto.")
                rows = np.frombuffer(buf, dtype="<i4").reshape(count, 4)
                if rows.min() < 0 or rows.max() > len(plans):
                    raise ValueError("El motor Rust devolvió un recuento o plan inválido.")
                yield rows
            if child.stdout.read(1) or child.wait():
                raise ValueError("Error al finalizar el motor Rust.")
        finally:
            if child.poll() is None:
                child.kill()
                child.wait()
