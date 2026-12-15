"""Private CI-only CONNECT shim; Caddy terminates all TLS and serves all content."""
import http.server
import ipaddress
import select
import socket
import sys

HOST = "student.example.test:443"
edge = ipaddress.IPv4Address(sys.argv[1])
if not any(edge in ipaddress.ip_network(net) for net in
           ("10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16")):
    raise SystemExit("Expected disposable Docker bridge address")


class Tunnel(http.server.BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def setup(self):
        super().setup()
        self.connection.settimeout(8)

    def log_message(self, *_):
        # Do not log request/endpoint contents or headers.
        return

    def do_CONNECT(self):
        self.close_connection = True
        if self.path != HOST:
            self.send_error(403)
            return
        try:
            upstream = socket.create_connection((str(edge), 443), timeout=5)
        except OSError:
            self.send_error(502)
            return
        with upstream:
            self.send_response_only(200, "Connection Established")
            self.end_headers()
            self.wfile.flush()
            peers = {self.connection: upstream, upstream: self.connection}
            while True:
                ready, _, _ = select.select(peers, [], [], 12)
                if not ready:
                    return
                for source in ready:
                    data = source.recv(65536)
                    if not data:
                        return
                    peers[source].sendall(data)

    def do_GET(self):
        self.send_error(403)


with http.server.ThreadingHTTPServer(("127.0.0.1", 18888), Tunnel) as server:
    server.serve_forever()
