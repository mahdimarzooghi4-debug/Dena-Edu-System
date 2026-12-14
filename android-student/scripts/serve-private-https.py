"""Provide only a local, fixed-origin TLS fixture (not a general forwarding proxy)."""
import socketserver
import ssl
import sys

tls = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
tls.load_cert_chain(sys.argv[1], sys.argv[2])
host = b"student.example.test"
form = b"""<!doctype html><meta charset=utf-8><title>Dena student fixture</title>
<h1>Student login fixture</h1><form action="/student/courses" method="post">
<label>Mobile <input name="mobile" type="tel" required></label>
<button>Continue</button></form>
<script>fetch('/student/ping').then(res => res.text()).then(text => document.body.dataset.ping = text)</script>"""


class Fixture(socketserver.BaseRequestHandler):
    def handle(self):
        self.request.settimeout(8)
        try:
            with self.request.makefile("rb", buffering=0) as headers:
                start = headers.readline(4096).strip().split()
                if len(start) != 3 or start[:2] != [b"CONNECT", host + b":443"]:
                    self.request.sendall(b"HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n")
                    return
                while headers.readline(4096).strip():
                    pass
            self.request.sendall(b"HTTP/1.1 200 Connection Established\r\n\r\n")
            with tls.wrap_socket(self.request, server_side=True) as conn, conn.makefile("rb") as req:
                request = req.readline(4096).strip().split()
                if len(request) != 3:
                    return
                method, path, _ = request
                headers = {}
                for line in iter(lambda: req.readline(4096).strip(), b""):
                    key, sep, value = line.partition(b":")
                    if sep:
                        headers[key.lower()] = value.strip()
                body = b""
                if method == b"POST":
                    size = int(headers.get(b"content-length", b"0"))
                    if 0 < size < 512:
                        body = req.read(size)
                code = b"200 OK"
                if path == b"/student" and method == b"GET":
                    content = form
                elif path == b"/student/ping" and method == b"GET":
                    content = b"fixture-ok"
                elif path == b"/student/courses" and body == b"mobile=09000000000":
                    content = b"<!doctype html><title>Dena course fixture</title><h1>Student course fixture</h1>"
                else:
                    code, content = b"404 Not Found", b"Not found"
                conn.sendall(b"HTTP/1.1 " + code + b"\r\nContent-Type: text/html; charset=utf-8"
                             + b"\r\nContent-Length: " + str(len(content)).encode()
                             + b"\r\nConnection: close\r\n\r\n" + content)
        except (OSError, ValueError):
            return


with socketserver.ThreadingTCPServer(("127.0.0.1", 18888), Fixture) as server:
    server.serve_forever()
