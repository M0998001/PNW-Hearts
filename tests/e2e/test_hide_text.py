# Hide the dialogue box to look at the scene, then bring it back without advancing or choosing anything.
from common import *
SEEN = "seen:{prologue:1,intro_evening:1,intro_night:1,danny_jobs:1,danny_romance_tips:1}"
SCENE = """() => { PNW.playScene({ id: 'hide_test', script: [
  { bg: 'beach' }, { say: 'First line.', who: 'hannah', pose: 'happy' }, { say: 'Second line.', who: 'hannah', pose: 'shy' },
  { choice: [{ text: 'Option one', fx: { flag: 'test.one' } }, { text: 'Option two', fx: { flag: 'test.two' } }] },
  { say: 'After the choice.', who: 'hannah', pose: 'happy' } ] }, {}); }"""

async def visible(pg, sel):
    return await pg.evaluate(f"(() => {{ const e = document.querySelector('{sel}'); if (!e) return false; const s = getComputedStyle(e); if (s.visibility === 'hidden') return false; for (let n = e; n; n = n.parentElement) if (getComputedStyle(n).opacity === '0') return false; return true; }})()")
async def text(pg):
    t = await pg.evaluate("document.querySelector('.dlg:not(.out) .dlg-text').textContent")
    return t.split(': ', 1)[-1]  # the text carries the speaker's name for screen readers

async def main():
    fails = []
    def ok(c, m):
        if not c: fails.append(m)
    async with async_playwright() as p:
        b, pg = await page(p, 390, 844)
        await pg.evaluate('localStorage.clear(); localStorage.setItem("pnwh.prefs", JSON.stringify({warningsSeen:true}))')
        await seed_save(pg, 'auto', 'Viewer', 3, "{" + SEEN + "}")
        await to_title(pg); await pg.click('[data-t=continue]'); await pg.wait_for_selector('.hud')
        await pg.evaluate(SCENE); await pg.wait_for_selector('.dlg .dlg-next'); await pg.wait_for_timeout(300)
        ok(await text(pg) == 'First line.', 'scene started')

        # Hide: the box and the other tools go away; the portrait and background stay; Show text is offered
        await pg.click('.dlg-hide-btn'); await pg.wait_for_timeout(250)
        ok(not await visible(pg, '.dlg:not(.out) .dlg-box'), 'text box hidden')
        ok(not await visible(pg, '.dlg-skip-btn') and not await visible(pg, '.dlg-log-btn'), 'skip/log hidden')
        ok(await visible(pg, '.dlg-portrait') and await visible(pg, '.dlg-bg'), 'character and background still shown')
        ok(await pg.locator('.dlg-hide-btn').inner_text() == 'Show text' and await pg.locator('.dlg-hide-btn').get_attribute('aria-pressed') == 'true', 'button offers Show text')
        await pg.screenshot(path='/tmp/hide_on.png')

        # a tap anywhere brings it back without advancing
        await pg.mouse.click(195, 300); await pg.wait_for_timeout(250)
        ok(await visible(pg, '.dlg:not(.out) .dlg-box') and await text(pg) == 'First line.', 'tap shows the text again, same line')
        # keyboard: H hides, Enter only unhides
        await pg.keyboard.press('h'); await pg.wait_for_timeout(300)
        ok(not await visible(pg, '.dlg:not(.out) .dlg-box'), 'H hides')
        await pg.keyboard.press('Enter'); await pg.wait_for_timeout(300)
        ok(await visible(pg, '.dlg:not(.out) .dlg-box') and await text(pg) == 'First line.', 'Enter only unhides')
        # normal advancing still works
        await pg.keyboard.press('Enter'); await pg.wait_for_timeout(250)
        ok(await text(pg) == 'Second line.', 'Enter advances once shown')
        await pg.keyboard.press('Enter'); await pg.wait_for_selector('.dlg:not(.out) .choice')
        # at a choice: hide, then a number key only unhides (no choice made)
        await pg.keyboard.press('h'); await pg.wait_for_timeout(300)
        ok(not await visible(pg, '.dlg:not(.out) .dlg-choices'), 'choices hidden too')
        await pg.keyboard.press('1'); await pg.wait_for_timeout(250)
        ok(await pg.locator('.dlg:not(.out) .choice').count() == 2 and not await pg.evaluate("PNW.G.s.flags['test.one']"), 'a number key while hidden does not choose')
        # Escape also unhides; then choosing works
        await pg.keyboard.press('h'); await pg.keyboard.press('Escape'); await pg.wait_for_timeout(300)
        ok(await visible(pg, '.dlg:not(.out) .dlg-choices'), 'Escape shows the text')
        await pg.keyboard.press('2'); await pg.wait_for_timeout(300)
        ok(await pg.evaluate("PNW.G.s.flags['test.two'] === true"), 'choosing works after showing')
        # hiding pauses Skip
        # hiding pauses Skip (clicked together so Skip cannot reach the end of the scene first)
        pressed = await pg.evaluate("(() => { document.querySelector('.dlg-skip-btn').click(); document.querySelector('.dlg-hide-btn').click(); return document.querySelector('.dlg-skip-btn').getAttribute('aria-pressed'); })()")
        ok(pressed == 'false', 'hiding pauses skip')
        ok(not pg.errors, 'no page errors: ' + '; '.join(pg.errors))
        await b.close()
    return fails
run(main)
