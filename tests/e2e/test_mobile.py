# Mobile layout and basic accessibility on every main screen, at iPhone SE size (320x568) and at 390x844 with
# large text: no sideways overflow, tap targets at least 40px, every control and image named, System tab on-screen.
import json
from common import *
SEEN="seen:{prologue:1,intro_evening:1,intro_night:1,danny_jobs:1,danny_romance_tips:1}"
AUDIT = """() => {
  const out = {overflow: document.documentElement.scrollWidth > innerWidth + 1, small: [], unnamed: [], lowContrast: 0};
  for (const b of document.querySelectorAll('button, [role=button], a, input, select, summary')) {
    const r = b.getBoundingClientRect(); if (!r.width || !r.height) continue;
    if (getComputedStyle(b).visibility === 'hidden' || b.closest('[inert],.hidden')) continue;
    const name = (b.getAttribute('aria-label') || b.textContent || b.title || b.value || b.placeholder || '').trim();
    if (!name) out.unnamed.push(b.outerHTML.slice(0, 90));
    if (r.height < 40 || r.width < 40) out.small.push(`${Math.round(r.width)}x${Math.round(r.height)} ${(name||b.className).slice(0,30)}`);
  }
  for (const im of document.querySelectorAll('img')) if (!im.hasAttribute('alt')) out.unnamed.push('img no alt ' + im.src.slice(-30));
  out.small = [...new Set(out.small)].slice(0, 12); return out;
}"""
async def screens(pg, tag):
    res = {}
    await pg.evaluate('localStorage.clear(); localStorage.setItem("pnwh.prefs", JSON.stringify({warningsSeen:true' + (', text:"large"' if 'large' in tag else '') + '}))')
    await to_title(pg); res['title'] = await pg.evaluate(AUDIT)
    await pg.screenshot(path=f'/tmp/pnwh_m_{tag}_title.png')
    await seed_save(pg, 'auto', 'Mobile', 3, "{"+SEEN+", jobs:{barista:{level:0,perf:0,shifts:0,shiftsAtLevel:0}}, chars:{wren:{met:true,aff:40}, bree:{met:true}}, location:'curios'}")
    await to_title(pg); await pg.click('[data-t=continue]'); await pg.wait_for_selector('.hud'); await pg.wait_for_timeout(300)
    res['here'] = await pg.evaluate(AUDIT); await pg.screenshot(path=f'/tmp/pnwh_m_{tag}_here.png')
    await pg.evaluate("document.querySelector('[data-tab=map]')?.click()"); await pg.wait_for_timeout(250); res['map'] = await pg.evaluate(AUDIT); await pg.screenshot(path=f'/tmp/pnwh_m_{tag}_map.png')
    for t in ['journal','stats','contacts','jobs','bag','home','saves']:
        await pg.evaluate("document.querySelector('[data-tab=phone]')?.click()"); await pg.wait_for_timeout(150)
        await pg.evaluate(f"document.querySelector('[data-act=ptab][data-id={t}]')?.click()"); await pg.wait_for_timeout(250)
        res[t] = await pg.evaluate(AUDIT); await pg.screenshot(path=f'/tmp/pnwh_m_{tag}_{t}.png', full_page=False)
        res[t]['systemTabVisible'] = await pg.evaluate("(() => { const r = document.querySelector('[data-act=ptab][data-id=saves]')?.getBoundingClientRect(); return !!r && r.right <= innerWidth && r.left >= 0; })()")
    await pg.screenshot(path=f'/tmp/pnwh_m_{tag}_saves.png')
    await pg.evaluate("() => { PNW.playScene(PNW.D.scenes.danny_romance_tips, {}); }"); await pg.wait_for_selector('.dlg .dlg-next'); await pg.wait_for_timeout(500)
    res['dialogue'] = await pg.evaluate(AUDIT); await pg.screenshot(path=f'/tmp/pnwh_m_{tag}_dlg.png')
    return res
async def main():
    fails = []
    async with async_playwright() as p:
        for tag, w, h in [('se', 320, 568), ('large', 390, 844)]:
            b, pg = await page(p, w, h, 2)
            r = await screens(pg, tag)
            for k, v in r.items():
                if v['overflow'] or v['small'] or v['unnamed'] or v.get('systemTabVisible') is False: fails.append(f'{tag} {k}: ' + json.dumps(v)[:400])
            # full-size CG viewer on this screen: fits, closable, and explains an image that can't load
            if tag == 'se':
                await pg.evaluate("localStorage.setItem('pnwh.gallery', JSON.stringify({intro_golden_hour: 1, intro_last_mile: 1}))")
                await to_title(pg); await pg.click('[data-t=gallery]')
                await pg.evaluate("document.querySelectorAll('details.gal').forEach(d => d.open = true)")
                await pg.locator('.cg-thumb:not(.locked)').first.click(); await pg.wait_for_selector('.cg-view img')
                await pg.wait_for_function("document.querySelector('.cg-view img').complete")
                box = await pg.evaluate("(() => { const r = document.querySelector('.cg-view img').getBoundingClientRect(), c = document.querySelector('.cg-close').getBoundingClientRect(); return { fits: r.width <= innerWidth + 1 && r.height <= innerHeight + 1, close: c.top >= 0 && c.right <= innerWidth && c.height >= 40 }; })()")
                if not (box['fits'] and box['close']): fails.append(f'CG viewer at 320px: {box}')
                await pg.keyboard.press('Escape')
                # an illustration that can't be fetched (offline, not saved): block it before the gallery draws it
                cg = await pg.evaluate("Object.keys(PNW.D.cg).find(k => k.startsWith('ivy_'))")
                await pg.evaluate(f"localStorage.setItem('pnwh.gallery', JSON.stringify({{'{cg}': 1}}))")
                await pg.route(f'**/art/cg/{cg}.jpg', lambda r: r.abort())
                await to_title(pg); await pg.click('[data-t=gallery]')
                await pg.evaluate("document.querySelectorAll('details.gal').forEach(d => d.open = true)")
                await pg.locator(f'.cg-thumb[data-id="{cg}"]').click(); await pg.wait_for_timeout(800)
                if not await pg.locator('.cg-missing:not(.hidden)').count(): fails.append('CG viewer: no explanation when the image cannot load')
                await pg.keyboard.press('Escape')
            if pg.errors: fails.append(f'{tag} page errors: ' + '; '.join(pg.errors))
            await b.close()
    return fails
run(main)
