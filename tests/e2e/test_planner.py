# Round 2, item 9: the Journal and the weekly planner agree with the engine on rent and on where people are.
from common import *
SEEN = "seen:{prologue:1,intro_evening:1,intro_night:1,danny_jobs:1,danny_romance_tips:1}"

async def journal(pg, extra, day):
    await pg.evaluate('localStorage.clear(); localStorage.setItem("pnwh.prefs", JSON.stringify({warningsSeen:true}))')
    await seed_save(pg, 'auto', 'Plan', day, "{" + SEEN + ", " + extra + "}")
    await to_title(pg); await pg.click('[data-t=continue]'); await pg.wait_for_selector('.hud')
    await pg.evaluate("document.querySelector('[data-tab=phone]').click()"); await pg.wait_for_timeout(150)
    await pg.evaluate("document.querySelector('[data-act=ptab][data-id=journal]').click()"); await pg.wait_for_timeout(250)
    return await pg.locator('.view').inner_text()

async def main():
    fails = []
    def ok(c, m):
        if not c: fails.append(m)
    async with async_playwright() as p:
        b, pg = await page(p)
        # Hannah during the Portland residency (Mon-Wed away), Remy after LA (weekends only). Day 3 is a Wednesday.
        t = await journal(pg, "flags:{'hannah.went':true,'remy.went':true}, chars:{hannah:{met:true}, remy:{met:true}}", 3)
        haunts = t.split('Usual haunts')[1] if 'Usual haunts' in t else ''
        han = haunts.split('Hannah')[1].split('Remy')[0] if 'Hannah' in haunts else haunts
        ok('Wed: out of town' in han and 'Mon–Tue: out of town' in han, f'Hannah out of town Mon-Wed: {han[:300]!r}')
        ok('Portland' in han, 'the residency note is shown')
        rem = haunts.split('Remy')[1] if 'Remy' in haunts else ''
        ok('Wed–Fri: out of town' in rem and 'Sat–Sun' in rem and 'out of town' not in rem.split('Sat–Sun')[1].split('\n')[0], f'Remy home on weekends only: {rem[:300]!r}')
        # day 1 (Monday): no rent today, next in 7 days; no 'Rent $325' chip for today
        t = await journal(pg, "money:600", 1)
        ok('No rent today' in t and 'in 7 days' in t, f'day 1: {t[:400]!r}')
        ok('Rent paid this morning' not in t and 'bounced' not in t, 'day 1 claims no payment')
        # day 8 paid
        t = await journal(pg, "money:275", 8)
        ok('was paid this morning' in t and 'Rent paid this morning' in t and 'in 7 days' in t, f'day 8 paid: {t[:500]!r}')
        ok(t.count('Rent $325 (automatic)') == 0, 'no second payment shown this week (next one is day 15)')
        # day 8 late, with debt
        t = await journal(pg, "money:-90, vars:{'rent.lateDay':8}", 8)
        ok('bounced this morning' in t and 'You owe $90' in t, f'day 8 late: {t[:500]!r}')
        # a later Monday (day 15) paid, and a Sunday (day 14) shows 'tomorrow'
        t = await journal(pg, "money:400", 14)
        ok('tomorrow' in t and 'Rent $325 (automatic)' in t, f'day 14: {t[:400]!r}')
        ok(not pg.errors, 'no page errors: ' + '; '.join(pg.errors))
        await b.close()
    return fails
run(main)
