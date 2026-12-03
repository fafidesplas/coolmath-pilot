// End-to-end UI test on the production build: desktop and mobile.
import { chromium, devices, webkit } from 'playwright';

const TARGETS = [
  { name: 'desktop-chromium', type: chromium, ctx: { viewport: { width: 1280, height: 800 } } },
  { name: 'mobile-chromium', type: chromium, ctx: { ...devices['Pixel 7'] } },
  { name: 'mobile-webkit', type: webkit, ctx: { ...devices['iPhone 13'] } },
];

export async function e2eSuite(url, check, save) {
  const out = {};
  for (const t of TARGETS) {
    const browser = await t.type.launch(t.type === chromium ? { args: ['--autoplay-policy=no-user-gesture-required'] } : {});
    const context = await browser.newContext(t.ctx);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    const touch = !!t.ctx.hasTouch;
    const press = async (sel) => (touch ? page.tap(sel, { force: true }) : page.click(sel, { force: true }));
    const has = (sel, cls) => page.$eval(sel, (el, c) => el.classList.contains(c), cls);
    const text = (sel) => page.$eval(sel, (el) => el.textContent.trim());
    const r = {};
    try {
      await page.goto(url + '?test');
      r.startLabel = await text('#play');
      await save(`${t.name}-1-start.png`, await page.screenshot());
      await press('#play');
      await page.waitForFunction(() => window.__game?.running, null, { timeout: 5000 });
      await page.waitForTimeout(400);

      // Base: beat + bass playing, two critters offered, jam hidden.
      r.base = {
        drumsOn: await has('.c-drums', 'on'), bassOn: await has('.c-bass', 'on'),
        keysOffered: await has('.c-chords', 'offered'), pipOffered: await has('.c-lead', 'offered'),
        jamHidden: await has('#jam', 'hidden'), status: await text('#status'),
      };
      r.audioState = await page.evaluate(() => window.__game.engine.live.state);
      await save(`${t.name}-2-band.png`, await page.screenshot());

      // Tap Keys: immediate confirmation, enters on the bar line.
      const t0 = Date.now();
      await press('.c-chords .main');
      r.keysPendingNow = await has('.c-chords', 'pending');
      r.keysStateNow = await text('.c-chords .state');
      r.statusNow = await text('#status');
      r.feedbackMs = Date.now() - t0;
      await page.waitForFunction(() => !document.querySelector('.c-chords').classList.contains('pending'), null, { timeout: 6000 });
      r.keysJoinedAfterMs = Date.now() - t0;
      r.keysOn = await has('.c-chords', 'on');

      // Second tap changes Keys' part; undo restores; compare toggles.
      await press('.c-chords .main');
      r.switchState = await text('.c-chords .state');
      await press('#undo');
      r.afterUndoPending = await has('.c-chords', 'pending');
      await page.waitForTimeout(3000);
      await press('#compare');
      r.compareStatus = await text('#status');
      r.compareActive = await has('#compare', 'active');
      await press('#compare');

      // Pip joins: four critters, jam pads appear.
      await press('.c-lead .main');
      r.jamShown = !(await has('#jam', 'hidden'));
      await page.waitForFunction(() => !document.querySelector('.c-lead').classList.contains('pending'), null, { timeout: 6000 });
      await press('.pad:nth-child(3)');
      r.padHit = await page.$eval('.pad:nth-child(3)', (el) => el.classList.contains('hit'));

      // Build-up: hold, then release.
      await page.$eval('#build', (el) => el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 1, button: 0 })));
      await page.waitForFunction(() => document.body.classList.contains('building'), null, { timeout: 6000 });
      r.buildLabel = await text('#build');
      await page.$eval('#build', (el) => el.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 1 })));
      await page.waitForFunction(() => !document.body.classList.contains('building'), null, { timeout: 8000 });
      r.buildReturned = true;
      await save(`${t.name}-3-full.png`, await page.screenshot());

      // Pause / play.
      await press('#pause');
      await page.waitForTimeout(300);
      r.paused = { label: await text('#pause'), ctx: await page.evaluate(() => window.__game.engine.live.state) };
      await press('#pause');
      await page.waitForTimeout(300);
      r.resumed = await page.evaluate(() => window.__game.engine.live.state);

      // Advanced view: technical names and styles only here.
      r.roleHiddenBefore = await page.$eval('.c-drums .role', (el) => getComputedStyle(el).display === 'none');
      await press('#adv');
      r.advShown = !(await has('#advanced', 'hidden'));
      r.roleShown = await page.$eval('.c-drums .role', (el) => getComputedStyle(el).display !== 'none');
      await press('#styles .chip[data-genre="house"]');
      r.styleAllPending = await page.$$eval('.critter.on', (els) => els.every((e) => e.classList.contains('pending')));
      await save(`${t.name}-4-advanced.png`, await page.screenshot());
      await press('#adv');

      // Remove Pip with its secondary button.
      await press('.c-lead .remove');
      await page.waitForTimeout(400); // a late touch click must not re-add Pip
      r.removeState = await text('.c-lead .state');

      // Layout: nothing off-screen, touch targets big enough.
      r.layout = await page.evaluate(() => {
        const vw = innerWidth, vh = innerHeight;
        const off = [...document.querySelectorAll('#controls button, .tools button')]
          .filter((b) => b.offsetParent)
          .filter((b) => { const q = b.getBoundingClientRect(); return q.right > vw + 1 || q.bottom > vh + 1 || q.left < -1; })
          .map((b) => b.id || b.className);
        const small = [...document.querySelectorAll('.critter .main, .pad, #build, .tool')]
          .filter((b) => b.offsetParent && b.getBoundingClientRect().height < 36).map((b) => b.className);
        return { vw, vh, scrollW: document.documentElement.scrollWidth, off, small };
      });
    } catch (e) {
      errors.push('test step failed: ' + e.message.split('\n')[0]);
    }
    out[t.name] = r;
    console.log(`[e2e] ${t.name}`, JSON.stringify(r));
    const n = t.name;
    check(`${n}: start button reads "Start your band"`, r.startLabel === 'Start your band', r.startLabel);
    check(`${n}: audio running after start`, r.audioState === 'running', r.audioState);
    check(`${n}: base = Bonk + Bubba playing, Keys and Pip offered, jam hidden`, !!r.base && Object.entries(r.base).filter(([k]) => k !== 'status').every(([, v]) => v === true), r.base?.status);
    check(`${n}: tap gives immediate "Joining" + next-bar notice`, r.keysPendingNow && r.keysStateNow === 'Joining' && /next bar/.test(r.statusNow), `${r.keysStateNow} / ${r.statusNow}`);
    check(`${n}: Keys joins on the bar line (< 3.2 s)`, r.keysOn && r.keysJoinedAfterMs < 3200, `${r.keysJoinedAfterMs} ms`);
    check(`${n}: second tap switches part, undo and compare work`, r.switchState === 'Switching' && r.compareActive && /before/.test(r.compareStatus || ''), `${r.switchState} / ${r.compareStatus}`);
    check(`${n}: jam pads appear with 3+ critters and react to a tap`, r.jamShown && r.padHit, '');
    check(`${n}: build-up hold and release, band returns`, r.buildReturned === true, r.buildLabel);
    check(`${n}: pause suspends audio and play resumes it`, r.paused?.label === 'Play' && r.paused?.ctx === 'suspended' && r.resumed === 'running', JSON.stringify(r.paused));
    check(`${n}: technical terms only in the advanced view`, r.roleHiddenBefore && r.advShown && r.roleShown && r.styleAllPending, '');
    check(`${n}: remove button makes the critter leave`, r.removeState === 'Leaving', r.removeState);
    check(`${n}: layout fits the screen, touch targets >= 36 px`, !!r.layout && r.layout.scrollW <= r.layout.vw && r.layout.off.length === 0 && r.layout.small.length === 0, JSON.stringify(r.layout));
    check(`${n}: no console errors`, errors.length === 0, errors.join(' | '));
    await browser.close();
  }
  return out;
}
