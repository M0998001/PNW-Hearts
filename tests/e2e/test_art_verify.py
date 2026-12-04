# Round 3, items 2-3: explicit artwork downloads verify the bytes they save (with the service worker active), keep
# valid art when an update fails verification, report status from what's really cached, and work offline for
# inspection and removal without touching saves or collection progress.
import json, os, hashlib
from common import *

MAN = json.load(open(os.path.join(ROOT, 'art/manifest.json')))
ITEMS = MAN['items'][:3]
def h12(b): return hashlib.sha256(b).hexdigest()[:12]
REAL = {f: open(os.path.join(ROOT, f), 'rb').read() for f in ITEMS}
def manifest(hashes):
    return json.dumps({'characters': {}, 'npcs': {}, 'backgrounds': [], 'items': ITEMS, 'ui': [], 'cg': [], 'bytes': sum(len(v) for v in REAL.values()), 'hashes': hashes, 'version': h12(json.dumps(hashes).encode())})

async def main():
    fails = []
    def ok(c, m):
        if not c: fails.append(m)
    url = f'http://localhost:{PORT}'
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={'width': 390, 'height': 844})
        pg = await ctx.new_page(); errors = []
        pg.on('pageerror', lambda e: errors.append(str(e)))
        state = {'man': manifest({f: h12(REAL[f]) for f in ITEMS}), 'serve': {}}
        async def handle(route):
            rel = route.request.url.split(f'{url}/')[-1].split('?')[0]
            if rel == 'art/manifest.json': return await route.fulfill(status=200, content_type='application/json', body=state['man'])
            if rel in state['serve']: return await route.fulfill(status=200, content_type='image/png', body=state['serve'][rel])
            await route.continue_()
        await ctx.route('**/art/**', handle)
        await pg.goto(f'{url}/index.html?sw'); await pg.wait_for_function('window.PNW && PNW.D.endings.length > 0')
        await pg.evaluate("navigator.serviceWorker.ready")
        if not await pg.evaluate("!!navigator.serviceWorker.controller"):
            await pg.reload(); await pg.wait_for_function('window.PNW && PNW.D.endings.length > 0')
        ok(await pg.evaluate("!!navigator.serviceWorker.controller"), 'service worker controls the page')
        run = """async () => { const m = await (await fetch('art/manifest.json')).json();
            return await PNW.art.runArtDownload({ files: [...m.items], bytes: m.bytes, hashes: m.hashes, version: m.version, manifest: m }, { concurrency: 2 }); }"""
        cached_hash = """async f => { const c = await caches.open('pnwh-art'); const r = await c.match(f); if (!r) return null;
            const d = await crypto.subtle.digest('SHA-256', await r.arrayBuffer()); return [...new Uint8Array(d)].map(x => x.toString(16).padStart(2, '0')).join('').slice(0, 12); }"""

        # 1. genuine replacement with the worker active: an old image sits in the art cache (the worker would serve it
        #    first); the manifest now names the real file. The download must store the real bytes.
        old = b'\x89PNG\r\n\x1a\n' + b'old-image' * 20
        await pg.evaluate("""async ([f, bytes]) => { const c = await caches.open('pnwh-art'); await c.put(f, new Response(new Uint8Array(bytes), { headers: { 'Content-Type': 'image/png' } }));
            await c.put('__pnwh_art_index__', new Response(JSON.stringify({ files: { [f]: 'oldhash00000' } }))); }""", [ITEMS[0], list(old)])
        ok(await pg.evaluate(cached_hash, ITEMS[0]) == h12(old), 'setup: the stale image is cached')
        r = await pg.evaluate(run)
        got = await pg.evaluate(cached_hash, ITEMS[0])
        ok(r['ok'] and got == h12(REAL[ITEMS[0]]), f'stale cached image replaced by the verified current one (cached {got}, want {h12(REAL[ITEMS[0]])}): {r}')

        # 1b. same, but the network can't deliver the file: the stale cached copy must not be marked current
        await pg.evaluate("""async ([f, bytes]) => { const c = await caches.open('pnwh-art'); await c.put(f, new Response(new Uint8Array(bytes), { headers: { 'Content-Type': 'image/png' } }));
            const i = await (await c.match('__pnwh_art_index__')).json(); i.files[f] = 'oldhash00000'; await c.put('__pnwh_art_index__', new Response(JSON.stringify(i))); }""", [ITEMS[0], list(old)])
        state['serve'][ITEMS[0]] = None
        async def abort_one(route):
            await route.abort('internetdisconnected')
        await ctx.route(f'**/{ITEMS[0]}*', abort_one)
        r = await pg.evaluate(run)
        idx = await pg.evaluate("caches.open('pnwh-art').then(c => c.match('__pnwh_art_index__')).then(r => r.json())")
        ok(not r['ok'] and ITEMS[0] in r['failed'] and idx['files'][ITEMS[0]] == 'oldhash00000', f'unreachable update: not marked current (index {idx["files"].get(ITEMS[0])}): {r}')
        await ctx.unroute(f'**/{ITEMS[0]}*', abort_one); del state['serve'][ITEMS[0]]
        r = await pg.evaluate(run); ok(r['ok'], f'retry once reachable: {r}')

        # 2. an update whose bytes don't match the manifest: rejected; the existing valid image stays
        state['man'] = manifest({**{f: h12(REAL[f]) for f in ITEMS}, ITEMS[1]: 'ffffffffffff'})
        r = await pg.evaluate(run)
        ok(not r['ok'] and ITEMS[1] in r['failed'], f'mismatched download reported as failed: {r}')
        ok(await pg.evaluate(cached_hash, ITEMS[1]) == h12(REAL[ITEMS[1]]), 'the previous valid image is preserved')
        st = await pg.evaluate("PNW.art.artStatus()")
        ok(st['state'] == 'outdated', f'status: outdated (an update failed): {st}')
        state['man'] = manifest({f: h12(REAL[f]) for f in ITEMS})

        # 3. status checks the cache, not just the index
        r = await pg.evaluate(run); ok(r['ok'], f'complete again: {r}')
        ok((await pg.evaluate("PNW.art.artStatus()"))['state'] == 'complete', 'status complete')
        await pg.evaluate("f => caches.open('pnwh-art').then(c => c.delete(f))", ITEMS[2])
        st = await pg.evaluate("PNW.art.artStatus()")
        ok(st['state'] == 'partial' and st['saved'] == 2, f'a file missing from the cache is not counted: {st}')
        await pg.evaluate(run)

        # 4. offline: the last verified manifest is kept, status and removal work, saves/collection untouched
        await pg.evaluate("""() => { localStorage.setItem('pnwh.save.1', '{"meta":{"name":"Keep"},"state":{}}'); localStorage.setItem('pnwh.endings', '{"ivy_perennial":{"at":1}}'); }""")
        await ctx.unroute('**/art/**', handle)  # routes answer even offline; let the network really fail
        await ctx.set_offline(True)
        st = await pg.evaluate("PNW.art.artStatus()")
        ok(st['state'] == 'complete' and st.get('offline'), f'offline status from the retained manifest: {st}')
        await seed_save(pg, 'auto', 'Off', 3, "{seen:{prologue:1,intro_evening:1,intro_night:1,danny_jobs:1,danny_romance_tips:1}}")
        await pg.evaluate("localStorage.setItem('pnwh.prefs', JSON.stringify({warningsSeen:true}))")
        await pg.reload(); await pg.wait_for_selector('.title-menu', timeout=15000)
        await pg.click('[data-t=continue]'); await pg.wait_for_selector('.hud')
        await pg.evaluate("document.querySelector('[data-tab=phone]').click()"); await pg.wait_for_timeout(150)
        await pg.evaluate("document.querySelector('[data-act=ptab][data-id=saves]').click()"); await pg.wait_for_timeout(200)
        await pg.click('[data-act=offlineart]'); await pg.wait_for_selector('.sheet .art-status', timeout=5000)
        t = await pg.locator('.sheet').inner_text()
        ok('All artwork is saved' in t and 'Remove saved artwork' in t and 'offline' in t.lower(), f'offline sheet: {t[:300]!r}')
        ok(await pg.locator('.sheet [data-a=go][disabled]').count() == 1, 'download disabled while offline')
        await pg.click('[data-a=clear]'); await pg.click('.sheet button:text-is("Remove")'); await pg.wait_for_timeout(500)
        ok(not await pg.evaluate("caches.has('pnwh-art')"), 'saved artwork removed offline')
        ok(await pg.evaluate("localStorage.getItem('pnwh.save.1')") is not None and await pg.evaluate("localStorage.getItem('pnwh.endings')") is not None, 'saves and collection untouched')
        st = await pg.evaluate("PNW.art.artStatus()")
        ok(st['state'] in ('none', 'unverifiable'), f'after removal offline: {st}')
        ok(not errors, 'no page errors: ' + '; '.join(errors))
        await b.close()
    return fails
run(main)
