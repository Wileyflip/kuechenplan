# Sicherheitsnetz: hält das Format der gespeicherten Daten und des Sync-Payloads fest.
#   python3 format.py save  -> schreibt format_ref.json (vom aktuellen Stand)
#   python3 format.py       -> vergleicht mit format_ref.json
import asyncio, subprocess, time, json, datetime, urllib.request, sys, re
from playwright.async_api import async_playwright
import os as _os
HERE = _os.path.dirname(_os.path.abspath(__file__))
APP_DIR_DEFAULT = _os.environ.get('APP_DIR', _os.path.dirname(HERE))
OUT = _os.environ.get('OUT_DIR', '/tmp')
APP_DIR = sys.argv[2] if len(sys.argv) > 2 else APP_DIR_DEFAULT
APP='http://127.0.0.1:8797/index.html'; SB='http://127.0.0.1:8796'; KEY='sb_publishable_testkey123'
def server(): return json.loads(urllib.request.urlopen(SB + '/__state').read())
DYN = re.compile(r'\d|^[a-z0-9]{8,}$')
def shape(v, depth=0):
    if isinstance(v, dict):
        out = {}
        for k, x in v.items():
            last = k.split(':')[-1]
            kk = '*' if (DYN.search(k) and len(k) > 3 and k not in ('v',)) or re.match(r'^[a-z0-9]{10,}$', last) else k
            s = shape(x, depth+1)
            if kk in out and out[kk] != s:
                out[kk] = merge(out[kk], s)
            else: out[kk] = s
        return dict(sorted(out.items()))
    if isinstance(v, list):
        if not v: return []
        s = shape(v[0], depth+1)
        for x in v[1:]: s = merge(s, shape(x, depth+1))
        return [s]
    if v is None: return 'null'
    if isinstance(v, bool): return 'bool'
    if isinstance(v, (int, float)): return 'num'
    return 'str'
def merge(a, b):
    if a == b: return a
    if isinstance(a, dict) and isinstance(b, dict):
        o = dict(a)
        for k, v in b.items(): o[k] = merge(o[k], v) if k in o else v
        return dict(sorted(o.items()))
    if isinstance(a, list) and isinstance(b, list): return [merge(a[0], b[0])] if a and b else (a or b)
    sa = a if isinstance(a, str) else json.dumps(a, sort_keys=True); sb = b if isinstance(b, str) else json.dumps(b, sort_keys=True)
    return '|'.join(sorted(set(sa.split('|')) | set(sb.split('|'))))
async def main():
    mock = subprocess.Popen(['python3',_os.path.join(HERE, 'mock_supabase.py'),'8796'])
    app = subprocess.Popen(['python3','-m','http.server','8797','-d',APP_DIR],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
    errs = []
    try:
      async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={'width':1194,'height':834}, has_touch=True)
        A = await ctx.new_page(); A.on('pageerror', lambda e: errs.append(str(e)))
        await A.route('**/api.open-meteo.com/**', lambda r: r.fulfill(content_type='application/json', body='{"current_weather":{"temperature":2.4,"weathercode":61,"is_day":1}}', headers={'Access-Control-Allow-Origin':'*'}))
        await A.clock.install(time=datetime.datetime(2026,12,8,9,0))
        await A.goto(APP); await A.wait_for_timeout(900)
        await A.click('#syncBtn'); await A.fill('#syUrl', SB + '/rest/v1/'); await A.fill('#syKey', KEY); await A.click('[data-action=sync-save]'); await A.wait_for_timeout(900)
        await A.click('#syncModal [data-action=sync-close] >> nth=0')
        await A.click('.tab[data-view=today]'); await A.click('.today-events [data-action=ev-new]')
        await A.fill('#evTitle', 'Zahnarzt'); await A.fill('#evTime', '10:00'); await A.click('[data-action=ev-save]'); await A.wait_for_timeout(200)
        await A.click('.tab[data-view=shop]'); await A.click('[data-action=shop-quick][data-q=mo-mi]')
        await A.click('li:has(.shop-item:has-text("Butter")) [data-action=shop-hide]')
        await A.click('li:has(.shop-item:has-text("Karotten")) [data-action=shop-edit]'); await A.fill('#seQty','1 kg'); await A.click('[data-action=shop-edit-save]')
        await A.fill('#shopInput','Hafer-Kekse'); await A.click('[data-action=shop-add]'); await A.wait_for_timeout(100)
        await A.click('.shop-item >> nth=0')
        await A.click('.tab[data-view=week]'); await A.click('#view-week [data-action=plan-week]'); await A.click('.plan-cell[data-slot="dinner"] >> nth=0'); await A.click('#pickModal [data-action=pick-filter][data-f=all]'); await A.click('#pkList .pk-item:has-text("Quesadillas")')
        await A.click('.tab[data-view=book]'); await A.click('#bookGrid .rc >> nth=0 >> .fav')
        await A.click('[data-action=rec-new]')
        await A.fill('#reTitle', 'Ofen-Gnocchi mit Kürbis'); await A.select_option('#reCat','abend'); await A.fill('#reTime','30'); await A.fill('#reServ','3')
        await A.fill('#reIng', '500 g Gnocchi\n300 g Hokkaido-Kürbis (gewürfelt)\n2 EL Olivenöl\nSalz'); await A.fill('#reSteps', 'Ofen auf 200 °C vorheizen.\nAlles mischen und 25 Minuten backen.')
        await A.click('[data-action=rec-save]'); await A.wait_for_timeout(200)
        await A.fill('#search', 'Gnocchi'); await A.wait_for_timeout(100); await A.click('#bookGrid .rc >> nth=0')
        await A.click('.ing >> nth=0'); await A.click('#cook .seg button >> nth=1'); await A.click('[data-action=cook-close]')
        await A.wait_for_timeout(2500)
        ls = await A.evaluate("Object.fromEntries(Object.keys(localStorage).filter(k=>k.startsWith('kueche.')).map(k=>{let v=localStorage.getItem(k);try{v=JSON.parse(v)}catch(e){};return [k,v]}))")
        st = server()
        # kueche.plan.v1 ist nur eine Kopie von plan.json (Inhalt ändert sich gewollt) – nicht vergleichen
        res = {'localStorage': {k: shape(v) for k, v in sorted(ls.items()) if k != 'kueche.plan.v1'}, 'payload': shape(list(st['db'].values())[0]),
               'values': {'events': ls.get('kueche.events.v1'), 'myrecipe': (ls.get('kueche.myrecipes.v1') or {}).get('ofen-gnocchi-mit-kurbis'), 'shop_custom': (ls.get('kueche.shop.v2') or {}).get('custom')}}
        for e in res['values']['events'] or []:
            for k in ('id','created','updated','ts','mod'):
                if k in e: e[k] = '*'
        for c in res['values']['shop_custom'] or []:
            for k in ('id','ts','added'):
                if isinstance(c, dict) and k in c: c[k] = '*'
        await b.close()
    finally:
        mock.terminate(); app.terminate()
    if errs: print('JS-Fehler:', errs)
    if len(sys.argv) > 1 and sys.argv[1] == 'save':
        json.dump(res, open(_os.path.join(HERE, 'format_ref.json'),'w'), indent=1, ensure_ascii=False, sort_keys=True); print('Referenz gespeichert:', len(res['localStorage']), 'Schlüssel')
        return
    ref = json.load(open(_os.path.join(HERE, 'format_ref.json')))
    cur = json.loads(json.dumps(res, sort_keys=True, ensure_ascii=False))
    bad = []
    for sect in ('localStorage', 'payload', 'values'):
        a, b2 = ref[sect], cur[sect]
        if a != b2:
            if isinstance(a, dict):
                for k in sorted(set(a) | set(b2)):
                    if a.get(k) != b2.get(k): bad.append(f'{sect}.{k}:\n   vorher {json.dumps(a.get(k), ensure_ascii=False)[:400]}\n   jetzt  {json.dumps(b2.get(k), ensure_ascii=False)[:400]}')
            else: bad.append(sect)
    print('FORMAT gleich ✓' if not bad else 'FORMAT-ABWEICHUNG:\n' + '\n'.join(bad))
asyncio.run(main())
