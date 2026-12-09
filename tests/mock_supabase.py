# Minimaler PostgREST-Nachbau für kueche_sync + RPC-Funktionen (nur für Tests)
import json, sys, re, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs
KEY = 'sb_publishable_testkey123'
DB = {}        # id -> data
META = {}      # 'legacy_claimed'
VERLAUF = []   # {id, fam, ts, data}
ARCHIV = []    # {fam, cid, datum, eintrag}
LOG = []
FAM_RX = re.compile(r'^[A-Za-z0-9_-]{24,64}$')

class Err(Exception):
    def __init__(self, msg): self.msg = msg

def check(fam):
    if fam == 'familie':
        if META.get('legacy_claimed'): raise Err('familie_umgezogen')
    elif not fam or not FAM_RX.match(fam): raise Err('ungueltiger_schluessel')

def snap(fam, data):
    VERLAUF.append({'id': len(VERLAUF) + 1, 'fam': fam, 'ts': time.strftime('%Y-%m-%dT%H:%M:%S+00:00', time.gmtime(time.time() + len(VERLAUF))), 'data': data})

def rpc(fn, a):
    fam = a.get('p_fam')
    if fn == 'kueche_get':
        check(fam); return {'data': DB[fam], 'updated_at': 'x'} if fam in DB else None
    if fn == 'kueche_put':
        check(fam)
        if fam in DB and DB[fam] != a['p_data']: snap(fam, DB[fam])
        DB[fam] = a['p_data']; return '2026-12-08T12:00:00+00:00'
    if fn == 'kueche_snapshot':
        check(fam)
        if fam in DB: snap(fam, DB[fam])
        return None
    if fn == 'kueche_verlauf_list':
        check(fam)
        out = []
        for v in reversed(VERLAUF):
            if v['fam'] != fam: continue
            d = v['data'] or {}
            out.append({'id': v['id'], 'ts': v['ts'], 'termine': len(d.get('events') or []), 'rezepte': len(d.get('myRecipes') or {}), 'wochen': len(d.get('plans') or {}), 'artikel': len(((d.get('shop') or {}).get('custom')) or [])})
        return out
    if fn == 'kueche_verlauf_get':
        check(fam)
        for v in VERLAUF:
            if v['fam'] == fam and v['id'] == a['p_id']: return v['data']
        return None
    if fn == 'kueche_archiv_add':
        check(fam); n = 0
        for e in a['p_entries']:
            if not e.get('cid') or not re.match(r'^\d{4}-\d{2}-\d{2}$', e.get('datum') or ''): continue
            if any(x['fam'] == fam and x['cid'] == e['cid'] for x in ARCHIV): continue
            ARCHIV.append({'fam': fam, 'cid': e['cid'], 'datum': e['datum'], 'eintrag': e}); n += 1
        return n
    if fn == 'kueche_archiv_list':
        check(fam)
        rows = sorted([x for x in ARCHIV if x['fam'] == fam], key=lambda x: x['datum'], reverse=True)
        return [x['eintrag'] for x in rows[:a.get('p_limit', 1000)]]
    if fn == 'kueche_claim':
        new = a.get('p_new')
        if not new or not FAM_RX.match(new): raise Err('ungueltiger_schluessel')
        if META.get('legacy_claimed'): raise Err('familie_umgezogen')
        old = DB.pop('familie', None)
        DB.setdefault(new, old or {})
        for v in VERLAUF:
            if v['fam'] == 'familie': v['fam'] = new
        for x in ARCHIV:
            if x['fam'] == 'familie': x['fam'] = new
        if old is not None: snap(new, old)
        META['legacy_claimed'] = True
        return True
    return 'NOFN'

class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def cors(self):
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Headers', 'apikey, authorization, content-type, prefer')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, PATCH, OPTIONS')
    def reply(self, code, body=None, raw=False):
        self.send_response(code); self.cors()
        if body is not None or raw:
            b = json.dumps(body).encode(); self.send_header('Content-Type','application/json'); self.send_header('Content-Length', str(len(b))); self.end_headers(); self.wfile.write(b)
        else:
            self.send_header('Content-Length','0'); self.end_headers()
    def do_OPTIONS(self): self.reply(200)
    def auth(self):
        LOG.append({'m': self.command, 'path': urlparse(self.path).path, 'auth': self.headers.get('Authorization'), 'prefer': self.headers.get('Prefer')})
        if self.headers.get('apikey') != KEY: self.reply(401, {'message': 'Invalid API key'}); return False
        if self.headers.get('Authorization','').startswith('Bearer sb_'): self.reply(401, {'message': 'Invalid JWT'}); return False
        return True
    def do_GET(self):
        u = urlparse(self.path)
        if u.path == '/__state': return self.reply(200, {'db': DB, 'log': LOG[-80:], 'meta': META, 'verlauf': len(VERLAUF), 'archiv': [x['eintrag'] for x in ARCHIV]})
        if not self.auth(): return
        self.reply(404, {'message': 'Tabellen-Zugriff gesperrt'})
    def body(self):
        n = int(self.headers.get('Content-Length') or 0); return json.loads(self.rfile.read(n) or b'{}')
    def do_POST(self):
        u = urlparse(self.path)
        if u.path == '/__reset': DB.clear(); LOG.clear(); META.clear(); VERLAUF.clear(); ARCHIV.clear(); return self.reply(200, {})
        if u.path == '/__seed': b = self.body(); DB.update(b.get('db', {})); return self.reply(200, {})
        if not self.auth(): return
        m = re.match(r'^/rest/v1/rpc/(\w+)$', u.path)
        if not m: return self.reply(404, {'message': 'nicht gefunden'})
        try:
            res = rpc(m.group(1), self.body())
        except Err as e:
            return self.reply(400, {'code': 'P0001', 'message': e.msg})
        if res == 'NOFN': return self.reply(404, {'code': 'PGRST202', 'message': 'Could not find the function'})
        self.reply(200, res, raw=True)
ThreadingHTTPServer(('127.0.0.1', int(sys.argv[1])), H).serve_forever()
