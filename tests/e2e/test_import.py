# Round 2, item 12: importing a backup validates first, explains, and writes only what the player chooses.
import json, os, tempfile
from common import *
SEEN = "seen:{prologue:1,intro_evening:1,intro_night:1,danny_jobs:1,danny_romance_tips:1}"
TMP = tempfile.mkdtemp()
def file(name, obj):
    p = os.path.join(TMP, name)
    with open(p, 'w') as f: f.write(obj if isinstance(obj, str) else json.dumps(obj))
    return p

async def open_system(pg):
    await pg.evaluate("document.querySelector('[data-tab=phone]').click()"); await pg.wait_for_timeout(150)
    await pg.evaluate("document.querySelector('[data-act=ptab][data-id=saves]').click()"); await pg.wait_for_timeout(200)

async def do_import(pg, path):
    async with pg.expect_file_chooser() as fc:
        await pg.click('[data-act=import]')
    await (await fc.value).set_files(path)
    await pg.wait_for_timeout(400)

async def snapshot(pg):
    return await pg.evaluate("JSON.stringify(Object.fromEntries(Object.keys(localStorage).filter(k => k !== 'pnwh.save.auto').sort().map(k => [k, localStorage.getItem(k)])))")

async def main():
    fails = []
    def ok(c, m):
        if not c: fails.append(m)
    async with async_playwright() as p:
        b, pg = await page(p)
        await pg.evaluate('localStorage.clear(); localStorage.setItem("pnwh.prefs", JSON.stringify({warningsSeen:true}))')
        await pg.evaluate("localStorage.setItem('pnwh.endings', JSON.stringify({ivy_perennial:{title:'x',kind:'good',char:'ivy',at:1}}))")
        await seed_save(pg, 'auto', 'Home', 4, "{" + SEEN + "}")
        await to_title(pg); await pg.click('[data-t=continue]'); await pg.wait_for_selector('.hud')
        await open_system(pg)
        good_state = await pg.evaluate("JSON.parse(localStorage.getItem('pnwh.save.auto')).state")
        good_state['name'] = 'Traveler'; good_state['day'] = 9; good_state['pid'] = 'other-device'

        # not JSON: refused, nothing changes
        before = await snapshot(pg)
        await do_import(pg, file('bad.json', '{not json'))
        ok(await snapshot(pg) == before and not await pg.locator('.sheet').count(), 'garbage file: nothing changed, no sheet')

        # a full backup: summary first; Cancel leaves everything untouched
        full = {'app': 'pnw-hearts', 'format': 3, 'state': good_state, 'collection': {'endings': {'jules_coop_mode': {'title': 'HACKED', 'kind': 'bad', 'at': 5}, 'fake_end': {}}, 'gallery': {'not_a_cg': 1}, 'read': {'prologue': ['0123abcd']}}, 'prefs': {'text': 'large'}}
        await do_import(pg, file('full.json', full))
        t = await pg.locator('.sheet').inner_text()
        ok('Traveler' in t and 'Day 9' in t and '1 new ending' in t and 'read line' in t and 'ignored' in t, f'summary explains what will change: {t!r}')
        await pg.click('[data-i=no]'); await pg.wait_for_timeout(300)
        ok(await snapshot(pg) == before, 'Cancel: nothing changed')

        # collection only
        await do_import(pg, file('full.json', full))
        await pg.click('[data-i=col]'); await pg.wait_for_timeout(400)
        if await pg.locator('.sheet >> text=Keep mine').count(): await pg.click('.sheet >> text=Keep mine')
        e = await pg.evaluate("JSON.parse(localStorage.getItem('pnwh.endings'))")
        ok('jules_coop_mode' in e and e['jules_coop_mode']['title'] != 'HACKED' and e['jules_coop_mode']['kind'] == 'good', f'canonical ending metadata used: {e.get("jules_coop_mode")}')
        ok('fake_end' not in e and 'ivy_perennial' in e, 'unknown ids ignored; existing discoveries kept')
        ok(not await pg.evaluate("localStorage.getItem('pnwh.save.1')"), 'collection only: no save written')
        ok(await pg.evaluate("JSON.parse(localStorage.getItem('pnwh.prefs')).text") != 'large', 'settings untouched when declined')

        # a broken save with a valid collection: explains, offers collection only
        broken = {'app': 'pnw-hearts', 'format': 3, 'state': {'name': 'Broken', 'day': 'soon'}, 'collection': {'gallery': {await pg.evaluate("Object.keys(PNW.D.cg)[3]"): 1}}}
        await do_import(pg, file('broken.json', broken))
        t = await pg.locator('.sheet').inner_text()
        ok('none usable' in t and 'Add to my collection' in t and 'Import save' not in t, f'broken save explained: {t!r}')
        await pg.click('[data-i=no]')

        # an older format-2 backup: save imports into a slot; old step-index read history is ignored
        old = {'app': 'pnw-hearts', 'format': 2, 'state': good_state, 'collection': {'read': {'prologue': [0, 1, 2]}}}
        await do_import(pg, file('old.json', old))
        t = await pg.locator('.sheet').inner_text()
        ok('Import save' in t and '3 entries' in t, f'old format accepted, old read entries ignored: {t!r}')
        await pg.click('[data-i=all]'); await pg.wait_for_timeout(300)
        await pg.click('.sheet >> text=Import'); await pg.wait_for_timeout(400)
        ok(await pg.evaluate("JSON.parse(localStorage.getItem('pnwh.save.1')).meta.name") == 'Traveler', 'save imported into slot 1')

        # storage failure while merging: reported, and the collection is rolled back
        before_end = await pg.evaluate("localStorage.getItem('pnwh.endings')")
        await pg.evaluate("""(() => { const real = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k === 'pnwh.read') throw new DOMException('full', 'QuotaExceededError'); return real.call(this, k, v); }; })()""")
        fail_col = {'app': 'pnw-hearts', 'format': 3, 'collection': {'endings': {'rox_last_job': {}}, 'read': {'prologue': ['89abcdef']}}}
        await do_import(pg, file('fail.json', fail_col))
        await pg.click('[data-i=col]'); await pg.wait_for_timeout(500)
        toasts = ' '.join(await pg.locator('.toast').all_inner_texts())
        ok('nothing was added' in toasts, f'storage failure reported: {toasts!r}')
        ok(await pg.evaluate("localStorage.getItem('pnwh.endings')") == before_end, 'endings rolled back after the failed read write')

        ok(not pg.errors, 'no page errors: ' + '; '.join(pg.errors))
        await b.close()
    return fails
run(main)
