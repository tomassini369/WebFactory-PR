"""Restricted same-island OSRM gateway. GPS coordinates never enter access logs."""
import hmac
import json
import math
import os
import signal
import subprocess
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.request import urlopen

OSRM = "http://127.0.0.1:5000"
MAX_RESULT = 768 * 1024
TOKEN = os.environ.get("WF_ROUTING_TOKEN", "")
slots = threading.BoundedSemaphore(1)
limit_lock = threading.Lock()
requests = []
MAX_PER_MINUTE = 20
MAX_PER_DAY = 300
TERMINAL = "-65.618355,18.229968"

def island(point):
    if not isinstance(point, dict):
        return None
    lat, lng = point.get("lat"), point.get("lng")
    if any(type(v) not in (int, float) or not math.isfinite(v) for v in (lat, lng)):
        return None
    if 18.265 <= lat <= 18.37 and -65.38 <= lng <= -65.18:
        return "culebra"
    if 18.065 <= lat <= 18.17 and -65.62 <= lng <= -65.25:
        return "vieques"
    if 17.90 <= lat <= 18.56 and -67.31 <= lng <= -65.58:
        return "mainland"
    return None

def is_allowed(now):
    with limit_lock:
        requests[:] = [t for t in requests if now - t < 86400]
        if len(requests) >= MAX_PER_DAY or sum(now - t < 60 for t in requests) >= MAX_PER_MINUTE:
            return False
        requests.append(now)
        return True

def osrm_request(path):
    with urlopen(OSRM + path, timeout=6) as response:
        data = response.read(MAX_RESULT + 1)
    if len(data) > MAX_RESULT:
        raise ValueError("response limit")
    return json.loads(data)

class Gateway(BaseHTTPRequestHandler):
    server_version = "WebFactoryRouting"
    def log_message(self, *_args):
        pass

    def reply(self, status, body):
        data = json.dumps(body, separators=(",", ":")).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if self.path != "/healthz":
            return self.reply(404, {"ok": False})
        try:
            ready = osrm_request("/nearest/v1/driving/" + TERMINAL).get("code") == "Ok"
        except Exception:
            ready = False
        self.reply(200 if ready else 503, {"ok": ready})

    def do_POST(self):
        if self.path != "/route":
            return self.reply(404, {"ok": False})
        auth = self.headers.get("Authorization", "")
        if len(TOKEN) < 32 or not hmac.compare_digest(auth, "Bearer " + TOKEN):
            return self.reply(403, {"ok": False})
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if not 0 < size <= 1024 or not self.headers.get("Content-Type", "").startswith("application/json"):
                return self.reply(400, {"ok": False})
            self.connection.settimeout(5)
            data = json.loads(self.rfile.read(size))
            start, end = data["from"], data["to"]
            start_island = island(start)
            if not start_island or start_island != island(end):
                return self.reply(400, {"ok": False})
        except (ValueError, TypeError, KeyError, OSError):
            return self.reply(400, {"ok": False})
        if not slots.acquire(blocking=False):
            return self.reply(429, {"ok": False})
        try:
            if not is_allowed(time.monotonic()):
                return self.reply(429, {"ok": False})
            pair = ";".join(f'{p["lng"]:.6f},{p["lat"]:.6f}' for p in (start, end))
            result = osrm_request("/route/v1/driving/" + pair + "?overview=full&geometries=geojson&steps=false&alternatives=false")
            if result.get("code") != "Ok":
                return self.reply(422, {"ok": False})
            # Forward only the fields used by the Marketplace; no waypoints or extras.
            route = result["routes"][0]
            self.reply(200, {"code": "Ok", "routes": [{key: route[key] for key in ("geometry", "distance", "duration")}]})
        except Exception:
            self.reply(503, {"ok": False})
        finally:
            slots.release()

def main():
    if len(TOKEN) < 32:
        raise SystemExit("Routing token must be configured before startup")
    process = subprocess.Popen(["osrm-routed", "--algorithm", "mld", "--ip", "127.0.0.1", "--port", "5000", "--threads", "1", "/data/puerto-rico.osrm"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    server = ThreadingHTTPServer(("0.0.0.0", int(os.environ.get("PORT", "10000"))), Gateway)
    def terminate(_signum, _frame):
        raise SystemExit(0)
    signal.signal(signal.SIGTERM, terminate)
    try:
        server.serve_forever()
    finally:
        server.server_close()
        process.terminate()
        process.wait(timeout=10)
if __name__ == "__main__":
    main()
