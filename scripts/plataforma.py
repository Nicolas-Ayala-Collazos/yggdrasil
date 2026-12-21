"""Interfaz local para diálogos y casos por lotes. Solo inicia cálculos mediante solicitudes explícitas."""
import argparse
import json
import re
import secrets
import threading
import time
import tomllib
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit

if __package__:
    from . import simular
    from . import escala
    from .tiempo import ROOT, read_graph
    from .vista import page_html
else:
    import simular
    import escala
    from tiempo import ROOT, read_graph
    from vista import page_html

DATES = [
    ["Día 1"],
    ["Día 1", "Mes 1", "Año 1"],
    ["Día 1", "Día 7", "Mes 1", "Año 1", "Año 5"],
    ["Día 1", "Mes 1", "Mes 6", "Año 1", "Año 5", "Año 10", "Año 20"],
    ["Mes 1", "Mes 6", "Año 1", "Década 1", "Siglo 1", "Milenio 1", "Milenio 2"],
]


def catalog(root):
    results = {}
    for folder in sorted(root.glob("????????-??????-??????"), reverse=True):
        if not re.fullmatch(r"\d{8}-\d{6}-\d{6}", folder.name) or folder.resolve().parent != root.resolve():
            continue
        try:
            state = tomllib.loads((folder/"estado.toml").read_text("utf8"))
            if (state.get("version") == 2 and state.get("corrida") == folder.name
                    and (folder/"grafo.parquet").is_file() and (folder/"arbol.html").is_file()
                    and not state.get("ensayo")):
                results[folder.name] = state
        except (OSError, ValueError):
            continue
    return results


def launch_request(data, root):
    if isinstance(data, dict) and data.get("accion") == "lote":
        case = data.get("caso")
        if not isinstance(case, dict) or type(case.get("hito")) is not list:
            raise ValueError("Falta el caso que se va a calcular.")
        if not isinstance(case.get("contexto", ""), str):
            raise ValueError("El contexto debe ser texto.")
        return escala.run(case, root=root).name
    if type(data) is not dict or type(data.get("horizonte")) is not int or data["horizonte"] not in range(len(DATES)):
        raise ValueError("Elige un horizonte de simulación.")
    a = argparse.Namespace(meta=None, plan=None, desde=None, minutos=None, contexto="",
                           periodos=DATES[data["horizonte"]], inicio=None, preguntas=None,
                           semilla=42, limite=31, todo=False)
    if data.get("accion") == "continuar":
        if data["corrida"] not in catalog(root) or not isinstance(data.get("nota"), str):
            raise ValueError("La nota o la corrida no está disponible.")
        a.desde = {key: data[key] for key in ("nota", "universo", "hito", "corrida")}
    elif data.get("accion") == "nuevo":
        a.meta, a.plan, a.contexto = (data[key].strip() for key in ("meta", "plan", "contexto"))
        if data.get("minutos") is not None:
            a.minutos = float(data["minutos"])
    else:
        raise ValueError("Acción desconocida.")
    return simular.run(a, root=root).name


class View(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def send_payload(self, code, body, html=False):
        payload = (body if html else json.dumps(body, ensure_ascii=False)).encode("utf8")
        self.send_response(code)
        self.send_header("Content-Type", ("text/html" if html else "application/json")+"; charset=utf-8")
        self.send_header("Content-Length", str(len(payload)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.end_headers()
        try:
            self.wfile.write(payload)
        except (ConnectionError, TimeoutError):
            pass

    def do_GET(self):
        srv = self.server
        if self.headers.get("Host") != srv.host:
            return self.send_payload(403, {})
        name = urlsplit(self.path).path.removeprefix("/")
        if name == "favicon.ico":
            return self.send_payload(204, {})
        runs = catalog(srv.root)
        name = name or next(iter(runs), None)
        if name and "/" in name:
            run, _, page = name.partition("/")
            if (run not in runs or not runs[run].get("consultas")
                    or page not in {"consultas.html","reporte.html","viaje.html"}):
                return self.send_payload(404, {"error":"Página no encontrada."})
            path = srv.root / run / page
            if not path.is_file() or path.resolve().parent != (srv.root/run).resolve():
                return self.send_payload(404, {"error":"Falta el archivo."})
            srv.activity = time.monotonic()
            return self.send_payload(200, path.read_text("utf8"), html=True)
        if name not in runs:
            return self.send_payload(404, {"error": "Simulación no encontrada."})
        srv.activity = time.monotonic()
        index = [{k: s[k] for k in ("corrida", "meta", "modo", "universos", "periodos")} for s in runs.values()]
        session = dict(token=srv.token, runs=index, dates=DATES,
                       demo=tomllib.loads(escala.DEMO.read_text("utf8")))
        case = srv.root / name / "caso.toml"
        if runs[name]["modo"] == "lote" and case.exists():
            session["contexto"] = tomllib.loads(case.read_text("utf-8-sig")).get("contexto","")
        html = page_html(read_graph(srv.root/name), runs[name], session)
        self.send_payload(200, html, html=True)

    def do_POST(self):
        srv = self.server
        if (self.path != "/simular" or self.headers.get("Host") != srv.host or
                self.headers.get("Origin") != "http://"+srv.host or
                self.headers.get("Content-Type") != "application/json" or
                not secrets.compare_digest(self.headers.get("X-Yggdrasil", "").encode(), srv.token.encode())):
            return self.send_payload(403, {"error": "Abre la sesión actual desde el lanzador local."})
        if not srv.busy.acquire(blocking=False):
            return self.send_payload(409, {"error": "Ya hay una simulación en marcha. Espera a que termine."})
        try:
            self.connection.settimeout(20)
            length = int(self.headers.get("Content-Length", 0))
            if not 0 < length <= 262144:
                raise ValueError("Tamaño de solicitud no válido.")
            data = json.loads(self.rfile.read(length))
            name = launch_request(data, srv.root)
            self.send_payload(200, dict(corrida=name))
        except (KeyError, TypeError, ValueError, AttributeError, OverflowError) as exc:
            self.send_payload(400, {"error": str(exc)})
        except OSError as exc:
            self.send_payload(503, {"error": f"Comprueba Ollama y la carpeta de simulaciones. {exc}"})
        finally:
            srv.activity = time.monotonic()
            srv.busy.release()


def build_server(root=ROOT):
    server = ThreadingHTTPServer(("127.0.0.1", 0), View)
    server.host = "127.0.0.1:" + str(server.server_port)
    server.token = secrets.token_urlsafe(32)
    server.activity = time.monotonic()
    server.busy = threading.Lock()
    server.root = root
    server.timeout = 1
    return server


def main(argv=None):
    parser = argparse.ArgumentParser(prog="yggdrasil visor" if __package__ else None, description=__doc__)
    parser.add_argument("--sin-abrir", action="store_true")
    parser.add_argument("--corrida", help="Nombre de carpeta de la simulación inicial")
    args = parser.parse_args(argv)
    runs = catalog(ROOT)
    if not runs:
        escala.run(escala.DEMO, until="Año 20")
        runs = catalog(ROOT)
    if args.corrida and args.corrida not in runs:
        parser.error("La corrida no está disponible.")
    with build_server() as srv:
        url = "http://" + srv.host + "/" + (args.corrida or next(iter(runs)))
        print("Yggdrasil ·", url, flush=True)
        print("Ctrl+C para cerrar. Se apaga tras 30 minutos sin solicitudes.")
        if not args.sin_abrir:
            webbrowser.open(url)
        try:
            while srv.busy.locked() or time.monotonic()-srv.activity < 1800:
                srv.handle_request()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
