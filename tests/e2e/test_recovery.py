# Bad ending right after loading a manual save: recovery must restore *that* playthrough.
from common import *
SEEN = "Object.fromEntries((PNW.D.pools._story.auto||[]).map(s=>[s.id,1]))"
async def main():
    fails = []
    def ok(c, m):
        if not c: fails.append(m)
    async with async_playwright() as p:
        b, pg = await page(p)
        await pg.evaluate('localStorage.clear()')
        await seed_save(pg, 'auto', 'Other', 30)
        await seed_save(pg, '1', 'Roxfan', 20, "{flags:{'rox.ultimatum':true}, vars:{'rox.heat':95,'rox.debt':80,'rox.deadline':60}, chars:{rox:{met:true}}, seen:" + SEEN + "}")
        pid1 = await pg.evaluate("JSON.parse(localStorage.getItem('pnwh.save.1')).meta.pid")
        await to_title(pg)
        await pg.click('[data-t=load]'); await pg.click('text=Slot 1: Roxfan')
        await pg.click('.sheet >> text=Continue without keeping it')
        ok(await advance_dialogue(pg, '.ending'), 'the bust plays')
        ok(await pg.locator('.ending >> text=BAD ENDING').count() == 1, 'it is a bad ending')
        await pg.click('.ending >> text=Load last autosave')
        await pg.wait_for_selector('.hud', timeout=5000)
        st = await pg.evaluate("({name: PNW.G.s.name, pid: PNW.G.s.pid, heat: PNW.G.s.vars['rox.heat'], grace: PNW.G.s.vars['_grace.rox_ev_bust'], day: PNW.G.s.day})")
        ok(st['name'] == 'Roxfan' and st['pid'] == pid1, f'restored the same playthrough: {st}')
        ok(st['heat'] == 70 and st['grace'] == st['day'] + 2, f'second chance applied: {st}')
        await pg.wait_for_timeout(400)
        ok(await pg.locator('.dlg').count() == 0, 'no scene replays after recovery: ' + str(await pg.locator('.dlg-text').all_inner_texts()))
        await pg.click('.tabbar >> text=Phone'); await pg.click('[data-id=journal]')
        ok(await pg.locator('.card.recover >> text=Second chance').count() == 1, 'journal shows the hint')
        ok(await pg.evaluate("!!JSON.parse(localStorage.getItem('pnwh.endings')).rox_doing_time"), 'ending recorded in the gallery')
        ok(not pg.errors, 'no page errors: ' + '; '.join(pg.errors))
        await b.close()
    return fails
run(main)
