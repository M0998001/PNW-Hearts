# Round 2, items 7-8: offline artwork download and retry after reconnecting.
# Uses a small manifest (served in place of art/manifest.json) so every failure path runs quickly:
# 404, network loss, storage quota, cache-open rejection, cancellation, retry, stale copies, offline use through the
# service worker, and a portrait that failed offline loading after reconnection.
import json, os
from common import *

MAN = json.load(open(os.path.join(ROOT, 'art/manifest.json')))
ITEMS = MAN['items'][:4]
def manifest(files, extra_hashes=None):
    h = {f: MAN['hashes'][f] for f in files if f in MAN['hashes']}
    h.update(extra_hashes or {})
    return json.dumps({'characters': {}, 'npcs': {}, 'backgrounds': [], 'items': files, 'ui': [], 'cg': [], 'bytes': 12345, 'hashes': h, 'version': 'test'})

async def main():
    fails = []
    def ok(c, m):
        if not c: fails.append(m)
    srv_url = f'http://localhost:{PORT}'
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={'width': 390, 'height': 844})
        pg = await ctx.new_page(); errors = []
        pg.on('pageerror', lambda e: errors.append(str(e)))
        state = {'man': manifest(ITEMS), 'block': set(), 'abort': set(), 'hits': {}, 'delay': 0}
        async def handle(route):
            url = route.request.url; rel = url.split(f'{srv_url}/')[-1].split('?')[0]
            if rel == 'art/manifest.json': return await route.fulfill(status=200, content_type='application/json', body=state['man'])
            state['hits'][rel] = state['hits'].get(rel, 0) + 1
            if rel in state['abort']: return await route.abort('internetdisconnected')
            if rel in state['block']: return await route.fulfill(status=404, body='nope')
            if state['delay']: await asyncio.sleep(state['delay'])
            await route.continue_()
        await ctx.route('**/art/**', handle)
        await pg.goto(f'{srv_url}/index.html?sw'); await pg.wait_for_function('window.PNW && PNW.D.endings.length > 0')
        run = """async () => { const ctrl = new AbortController(); window.__ctrl = ctrl;
            const res = await fetch('art/manifest.json'); const m = await res.json(); const files = [...m.items];
            return await PNW.art.runArtDownload({ files, bytes: m.bytes, hashes: m.hashes, version: m.version }, { ctrl, concurrency: 2 }); }"""
        clear = "async () => { await caches.delete('pnwh-art'); }"

        # 404 counts as a failure; success is not claimed
        state['man'] = manifest(ITEMS + ['art/items/not_a_real_item.png'])
        r = await pg.evaluate(run)
        ok(not r['ok'] and 'art/items/not_a_real_item.png' in r['failed'] and r['saved'] == len(ITEMS), f'404 reported, rest saved: {r}')
        st = await pg.evaluate("PNW.art.artStatus().then(s => s)")
        ok(st['state'] == 'partial', f'status partial after a 404: {st}')

        # network loss for one file
        await pg.evaluate(clear); state['man'] = manifest(ITEMS); state['abort'] = {ITEMS[1]}
        r = await pg.evaluate(run)
        ok(not r['ok'] and ITEMS[1] in r['failed'], f'network loss reported: {r}')
        # retry after reconnecting finishes the set
        state['abort'] = set(); r = await pg.evaluate(run)
        ok(r['ok'] and r['saved'] == len(ITEMS), f'retry completes the set: {r}')
        st = await pg.evaluate("PNW.art.artStatus()")
        ok(st['state'] == 'complete', f'status complete: {st}')

        # already-current files are not downloaded again
        r = await pg.evaluate(run)
        ok(r['ok'] and r['fetched'] == 0, f'current files skipped on re-check: {r}')

        # a stale copy (saved at an older version than the manifest names) is fetched again and verified
        await pg.evaluate("""async f => { const c = await caches.open('pnwh-art'); const i = await (await c.match('__pnwh_art_index__')).json(); i.files[f] = 'changedhash00'; await c.put('__pnwh_art_index__', new Response(JSON.stringify(i))); }""", ITEMS[0])
        r = await pg.evaluate(run)
        idx = await pg.evaluate("caches.open('pnwh-art').then(c => c.match('__pnwh_art_index__')).then(r => r.json())")
        ok(r['ok'] and r['fetched'] == 1 and idx['files'][ITEMS[0]] == MAN['hashes'][ITEMS[0]], f'only the stale file is re-downloaded, at the verified version: {r}')
        state['man'] = manifest(ITEMS)

        # storage quota failure: keeps what was saved, says so, no false success
        await pg.evaluate(clear)
        await pg.evaluate("""(() => { const real = Cache.prototype.put; let n = 0; window.__restorePut = () => (Cache.prototype.put = real);
            Cache.prototype.put = function (k, v) { if (String(k).includes('art/items/') && ++n > 2) return Promise.reject(new DOMException('full', 'QuotaExceededError')); return real.call(this, k, v); }; })()""")
        r = await pg.evaluate(run)
        ok(not r['ok'] and r['error'] and 'space' in r['error'] and r['saved'] == 2, f'quota failure handled: {r}')
        await pg.evaluate("void window.__restorePut()")

        # cache-open rejection
        await pg.evaluate("""(() => { const real = caches.open.bind(caches); window.__restoreOpen = () => (caches.open = real); caches.open = () => Promise.reject(new DOMException('denied', 'SecurityError')); })()""")
        r = await pg.evaluate(run)
        ok(not r['ok'] and r['error'] and 'storage' in r['error'], f'cache open rejection handled: {r}')
        await pg.evaluate("void window.__restoreOpen()")

        # cancellation: keeps finished files, reports canceled
        await pg.evaluate(clear); state['delay'] = 0.6
        r = await pg.evaluate("""async () => { const p = (""" + run + """)(); await new Promise(r => setTimeout(r, 900)); window.__ctrl.abort(); return await p; }""")
        ok(r['canceled'] and not r['ok'] and r['saved'] < len(ITEMS), f'cancel stops and reports: {r}')
        state['delay'] = 0
        r = await pg.evaluate(run)
        ok(r['ok'], f'retry after cancel completes: {r}')

        # the Settings sheet: size and status shown, Retry/Remove available
        await pg.evaluate('localStorage.setItem("pnwh.prefs", JSON.stringify({warningsSeen:true}))')
        await seed_save(pg, 'auto', 'Offline', 3, "{seen:{prologue:1,intro_evening:1,intro_night:1,danny_jobs:1,danny_romance_tips:1}}")
        await pg.goto(f'{srv_url}/index.html?sw'); await pg.wait_for_selector('.title-menu')
        await pg.click('[data-t=continue]'); await pg.wait_for_selector('.hud')
        await pg.evaluate("document.querySelector('[data-tab=phone]').click()"); await pg.wait_for_timeout(150)
        await pg.evaluate("document.querySelector('[data-act=ptab][data-id=saves]').click()"); await pg.wait_for_timeout(200)
        await pg.click('[data-act=offlineart]'); await pg.wait_for_selector('.sheet .art-status')
        txt = await pg.locator('.sheet').inner_text()
        ok('All artwork is saved' in txt and 'MB' in txt and 'Remove saved artwork' in txt, f'sheet shows status, size and remove: {txt[:200]!r}')
        await pg.click('[data-a=close]')

        # offline use through the service worker
        await pg.evaluate("navigator.serviceWorker.ready.then(() => true)")
        if not await pg.evaluate("!!navigator.serviceWorker.controller"):
            await pg.reload(); await pg.wait_for_function('window.PNW && PNW.D.endings.length > 0')
        ok(await pg.evaluate("!!navigator.serviceWorker.controller"), 'service worker controls the page')
        await ctx.set_offline(True)
        got = await pg.evaluate(f"fetch('{ITEMS[2]}').then(r => r.ok && r.status).catch(e => 'error ' + e)")
        ok(got == 200, f'saved art served offline: {got}')
        not_saved = MAN['characters']['wren'][0]
        got = await pg.evaluate(f"fetch('{not_saved}').then(r => r.status).catch(e => 'error')")
        ok(got == 'error', f'unsaved art fails offline (so the placeholder shows): {got}')

        # item 8: a portrait that failed offline loads after reconnection, without restarting
        await pg.evaluate("document.querySelector('[data-tab=here]')?.click()")
        await pg.evaluate("""() => { PNW.playScene({ id: 'test_wren', script: [{ say: 'Hi.', who: 'wren', pose: 'neutral' }, { say: 'Still here.', who: 'wren', pose: 'neutral' }] }, {}); }""")
        await pg.wait_for_selector('.dlg-portrait .ph-portrait', timeout=8000)
        ok(True, '')
        await ctx.set_offline(False)
        await pg.evaluate("window.dispatchEvent(new Event('online'))")
        try:
            await pg.wait_for_selector('.dlg-portrait img.portrait', timeout=8000)
            ok(await pg.evaluate("document.querySelector('.dlg-portrait img.portrait').naturalWidth > 0 || new Promise(r => document.querySelector('.dlg-portrait img.portrait').onload = () => r(true))"), 'portrait image loads')
        except Exception as e:
            fails.append(f'portrait did not come back after reconnecting: {e}')

        ok(not errors, 'no page errors: ' + '; '.join(errors))
        await b.close()
    return fails
run(main)
