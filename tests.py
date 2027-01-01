import core as c, tempfile
from pathlib import Path
with tempfile.TemporaryDirectory() as tmp:
    c.ROOT=Path(tmp)
    k=c.ingest(b'127.0.0.1 - - [01/Jan/2027:02:00:00 -0800] "GET /a?secret=abc HTTP/1.1" 200 4 "-" "test"','Nginx','example.org')
    f=c.ROOT/k/'requests.json'
    assert not c.check(k) and 'secret' not in f.read_text() and '10:00:00' in f.read_text()
    f.write_bytes(b'changed')
    assert c.check(k)==['requests.json']
    h=c.ingest(b'{"log":{"entries":[{"startedDateTime":"2027-01-01T10:00:00Z","request":{"url":"https://darkentropy.org/a?private=1"},"response":{"status":200,"content":{"size":4}}}]}}','HAR')
    assert not c.check(h)
    assert c.report(b'{"a":{"x":2,"y":1}}')==c.report(b'{"a":{"y":1,"x":2}}')
    assert c.report(b'{"a":1}')!=c.report(b'{"a":2}')
    assert c.compare([], [dict(resource='x',bytes=120)]) [0]['delta']==120
print('Passed')
from lab import *
from http.server import BaseHTTPRequestHandler,HTTPServer
import threading
class Mock(BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200)
        if self.path.startswith('/api/social-tags?url='):
            data=b'{"ogTitle":"Demo"}'
            self.send_header('Content-Type','application/json')
        else:
            data=b'<title>Example</title><h1>Test</h1>'
            self.send_header('Content-Type','text/html')
        self.end_headers()
        self.wfile.write(data)
server=HTTPServer(('127.0.0.1',0),Mock)
threading.Thread(target=server.serve_forever,daemon=True).start()
assert json.loads(social('example.org',server.server_port))['ogTitle']=='Demo'
assert decode('SGVsbG8=','Base64')==b'Hello'
assert decode('4869','Hex')==b'Hi'
assert decode('%41%42','URL escapes')==b'AB'
assert decode('&amp;','HTML entities')==b'&'
with tempfile.TemporaryDirectory() as tmp:
    c.ROOT=Path(tmp)
    key=c.ingest(b'<title>Hello</title>','HTML','example.com')
    assert page_report(c.ROOT/key,[dict(status=None,bytes=20)])['source']['title']=='Hello'
    if '--browser' in c.sys.argv:
        k=c.capture(url=f'http://127.0.0.1:{server.server_port}/',exe=c.os.getenv('TEST_CHROMIUM'))
        assert not c.check(k)
        assert page_report(c.ROOT/k,[])['rendered']['title']=='Example'
server.shutdown()
print('Lab checks passed')
