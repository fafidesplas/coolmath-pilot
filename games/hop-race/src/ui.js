/*
    HOP RACE - screens, HUD and menus (GDD §8), drawn in screen space (canvas pixels, y down).
    Each screen lists its buttons in hrUiButtons(); the same list drives hit tests, keyboard
    focus and drawing, so what you see is what you can press.
*/

'use strict';

let hrScreen = 'title', hrScreenT = 0, hrFocus = -1;
let hrPress = null;            // button being pressed: it bounces, then acts
let hrSettingsFrom = 'title';
let hrMenuVersus = false, hrMenuWorld = 0;
let hrLevelPage = 0;   // the level select shows HR_LEVELS_PER_WORLD levels a page; arrows turn the page
let hrStoreScroll = 0;         // how far the store grid is scrolled, in design units (hrUnit)
let hrStoreDrag = null;        // a pointer held on the store grid: a drag scrolls, a press without one picks the tile
let hrHover = null;            // the button under the mouse: {id, blinkAt}; it grows and opens a blinking eye

const HR_WORLD_SCREENS = ['playing', 'paused', 'complete', 'round', 'match'];
const HR_LOCKED_SCREENS = ['complete', 'round', 'match'];   // 0.6 s input lock on results
function hrInWorld() { return HR_WORLD_SCREENS.includes(hrScreen) && !!hrRun; }

function hrGo(screen)
{
    hrScreen = screen;
    hrScreenT = 0;
    hrPress = null;
    if (screen == 'store') hrStoreScroll = 0, hrStoreDrag = null, hrStoreCursorReset(hrStoreLayout().cols);
    if (screen == 'levels') hrLevelPage = hrLevelPageOf(hrMenuVersus ? 0 : hrCardLevel(hrMenuWorld));
    const list = hrUiButtons();
    hrFocus = list.findIndex(b => b.focus);
    if (hrFocus < 0 && screen != 'playing' && screen != 'store') hrFocus = list.findIndex(b => b.enabled !== false);
}

function hrUiAdvance(dt)
{
    hrScreenT += dt;
    if (hrScreen == 'complete')
    {
        // a fanfare for a new best, once the time has counted up and the gap shows
        const r = hrResult;
        if (r.best && !r.fanfare && hrScreenT >= .9) { r.fanfare = true; hrSfx.newBest.play(); }
        if (r.coins && !r.medalSfx && hrScreenT >= HR_MEDAL_POP_T) { r.medalSfx = true; hrSfx.coin.play(); }   // the coins pop in with the medal
    }
    if (hrPress && (hrPress.t += dt) > .09)
    {
        const act = hrPress.act;
        hrPress = null;
        act();
    }
}

///////////////////////////////////////////////////////////////////////////////
// layout

function hrUiButtons()
{
    const W = mainCanvasSize.x, H = mainCanvasSize.y, u = hrUnit(), list = [];
    const add = b => (list.push(b), b);
    const hud = hrButtonSize(56);
    const back = () => add({id: 'back', x: hud * .9, y: hud * .9, w: hud, h: hud, icon: 'back', act: hrBack});

    if (hrScreen == 'title')
    {
        add({id: 'play1', x: W / 2 - 170 * u, y: H * .38, w: 310 * u, h: 100 * u, label: 'Play 1P', big: true, focus: true,
            act: () => hrPlay(false)});
        add({id: 'play2', x: W / 2 + 170 * u, y: H * .38, w: 310 * u, h: 100 * u, label: 'Play 2P', big: true,
            act: () => hrPlay(true)});
        // the worlds are on the title so new players see them; a card starts that world's next level (solo)
        const shown = HR_WORLDS.map((w, i) => i).filter(i => !HR_WORLDS[i].hidden);
        const n = shown.length, cw = min(200 * u, W / (n + 1.2)), gap = cw * 1.12;
        shown.forEach((i, k) => add({id: 'world' + i, card: i, x: W / 2 + (k - (n - 1) / 2) * gap, y: H * .72, w: cw, h: 250 * u,
            enabled: hrLevelsOf(i, false).length > 0,
            act: () => hrStartLevel(i, hrCardLevel(i), false)}));
        add({id: 'settings', x: W - 110 * u, y: 50 * u, w: 180 * u, h: 56 * u, label: 'Settings', act: () => hrOpenSettings('title')});
        add({id: 'store', x: 110 * u, y: 50 * u, w: 180 * u, h: 56 * u, label: 'Store', act: () => hrGo('store')});
    }
    else if (hrScreen == 'store')
    {
        back();
        // a grid that scrolls between the coin balance and the ad button (hrStoreLayout); a tile equips what you own
        // and buys what you can afford. Tiles are drawn and pressed only inside the grid's window (clip)
        const L = hrStoreLayout();
        HR_STORE.forEach((it, i) =>
        {
            const col = i % L.cols, row = floor(i / L.cols);
            add({id: 'item:' + it.id, item: it, x: W / 2 + (col - (L.cols - 1) / 2) * L.tw * 1.07,
                y: L.top + L.pad + L.th / 2 + row * L.pitch - hrStoreScroll * u, w: L.tw, h: L.th, clip: [L.top, L.bottom],
                enabled: hrStoreOwned(it.id) || hrStoreCanBuy(it.id), storeIndex: i,
                act: () => { hrStoreCursor.p1 = i; hrStorePick(it.id, 'p1'); }});   // the mouse and touch pick for P1
        });
        // dimmed when the Coolmath SDK is missing (offline, file://) or an ad is already running
        add({id: 'watchAd', x: W / 2, y: H * .88, w: 420 * u, h: 66 * u, label: `Watch an ad: +${HR_STORE_AD_COINS} coins`,
            enabled: hrCmgCanReward(), storeIndex: HR_STORE.length, act: hrStoreWatchAd});
    }
    else if (hrScreen == 'levels')
    {
        back();
        const tw = 160 * u, th = 140 * u, first = hrLevelPage * HR_LEVELS_PER_WORLD;
        for (let k = 0; k < HR_LEVELS_PER_WORLD; k++)
        {
            const i = first + k, col = k % 5, row = floor(k / 5);
            add({id: 'level' + i, tile: i, x: W / 2 + (col - 2) * tw * 1.12, y: H * .42 + row * th * 1.18, w: tw, h: th,
                enabled: isUnlocked(hrMenuWorld, i, hrMenuVersus), focus: i == (hrMenuVersus ? 0 : hrNextLevel(hrMenuWorld)),
                act: () => hrStartLevel(hrMenuWorld, i, hrMenuVersus)});
        }
        // more than one page of levels: arrows left and right of the grid, dimmed on the first and last page.
        // Added after the tiles, so a keyboard press on one keeps the focus on it for the next press
        const pages = hrLevelPages();
        if (pages > 1)
        {
            const ax = 2 * tw * 1.12 + tw / 2 + 70 * u, ay = H * .42 + th * 1.18 / 2, as = 72 * u;
            add({id: 'pagePrev', x: W / 2 - ax, y: ay, w: as, h: as, icon: 'back', enabled: hrLevelPage > 0,
                act: () => hrLevelPage--});
            add({id: 'pageNext', x: W / 2 + ax, y: ay, w: as, h: as, icon: 'next', enabled: hrLevelPage < pages - 1,
                act: () => hrLevelPage++});
        }
    }
    else if (hrScreen == 'settings')
    {
        const s = hrSave.settings;
        const row = (id, label, key, y, ga) => add({id, x: W / 2, y: H * y, w: 380 * u, h: 72 * u, label, on: s[key], toggle: true, side: true,
            act: () => { s[key] = !s[key]; if (!s[key] && ga) hrGaDesign(ga); hrApplySound(); hrSaveWrite(); }});
        row('sfx', 'Sound', 'sfx', .36, 'settings:sfx:off');
        row('music', 'Music', 'music', .5, 'settings:music:off');
        row('ghost', 'Ghost', 'ghost', .64);
        add({id: 'done', x: W / 2, y: H * .82, w: 240 * u, h: 72 * u, label: 'Done', side: true, act: hrBack});
    }
    else if (hrScreen == 'playing')
    {
        const y = hud * .8;
        const x = hrVersus ? W / 2 + hud * .6 : W - hud * .8;
        add({id: 'pause', x, y, w: hud, h: hud, icon: 'pause', chip: true, act: () => hrGo('paused')});
        add({id: 'restart', x: x - hud * 1.2, y, w: hud, h: hud, icon: 'restart', chip: true, act: hrRestart});
    }
    else if (hrScreen == 'paused')
    {
        const labels = [['Resume', () => hrGo('playing')], ['Restart', hrRestart],
            ['Levels', () => { hrLeaveAttempt(); hrMenuWorld = hrWorld; hrMenuVersus = hrVersus; hrGo('levels'); }],
            ['Settings', () => hrOpenSettings('paused')],
            ['Title Screen', () => { hrLeaveAttempt(); hrGo('title'); }]];
        labels.forEach(([label, act], i) => add({id: label, x: W / 2, y: H * (.38 + i * .11), w: 300 * u, h: 66 * u, label, act,
            focus: i == 0, side: true}));
    }
    else if (hrScreen == 'complete')
    {
        const next = isUnlocked(hrWorld, hrLevelIndex + 1);   // false past the world's last level
        const acts = [['Menu', () => hrGo('title')], ['Retry', () => hrStartLevel(hrWorld, hrLevelIndex, false)],
            ['Next', () => next ? hrStartLevel(hrWorld, hrLevelIndex + 1, false) : hrToLevels()]];
        // no midroll after a rewarded ad on this screen
        acts.forEach(([label, act], i) => add({id: label, x: W / 2 + (i - 1) * 230 * u, y: H * .8, w: 210 * u, h: 76 * u,
            label, act: hrResult.tripled ? act : hrThenAdBreak(act), big: i == 2, focus: i == 2}));
        // triple this finish's coins for a rewarded ad: only with the Coolmath SDK, gone once used
        if (hrFinishCanTriple())
            add({id: 'tripleAd', x: W / 2, y: H * .92, w: 420 * u, h: 58 * u, label: `Watch an ad: ${HR_FINISH_AD_MULT}x coins`,
                act: hrFinishWatchAd});
    }
    else if (hrScreen == 'match')
    {
        const acts = [['Menu', () => hrGo('title')], ['Levels', hrToLevels],
            ['Rematch', () => { hrMatch = null; const n = hrNextVersusLevel(); hrStartLevel(n.world, n.index, true); }]];
        acts.forEach(([label, act], i) => add({id: label, x: W / 2 + (i - 1) * 230 * u, y: H * .78, w: 210 * u, h: 76 * u,
            label, act: hrThenAdBreak(act), big: i == 2, focus: i == 2}));
    }
    return list;
}

function hrPlay(versus)
{
    // Play 2P starts a match on a random Versus level of any world (rounds then mix worlds, hrNextVersusLevel).
    // Play 1P goes back to the last solo level played; a new player starts at the first level not finished yet,
    // in world and level order
    if (versus)
    {
        hrMatch = null;
        const n = hrNextVersusLevel();
        return hrStartLevel(n.world, n.index, true);
    }
    const last = hrFindLevel(hrSave.last);
    if (last && last.versus == versus && isUnlocked(last.world, last.index, versus))
        return hrStartLevel(last.world, last.index, versus);
    for (let w = 0; w < HR_WORLDS.length; w++)
        for (let i = 0; i < hrLevelsOf(w, versus).length; i++)
            if (isUnlocked(w, i, versus) && !hrSaveLevel(hrLevelsOf(w, versus)[i].id).bestMs) return hrStartLevel(w, i, versus);
    hrStartLevel(0, 0, versus);
}

// level select pages: HR_LEVELS_PER_WORLD levels each, as many as the world has levels
const hrLevelPages = () => max(1, Math.ceil(hrLevelsOf(hrMenuWorld, hrMenuVersus).length / HR_LEVELS_PER_WORLD));
const hrLevelPageOf = index => clamp(floor(index / HR_LEVELS_PER_WORLD), 0, hrLevelPages() - 1);

function hrNextLevel(world)
{
    for (let i = 0; i < hrLevelsOf(world, false).length; i++)
        if (isUnlocked(world, i, false) && !hrSaveLevel(hrLevelsOf(world, false)[i].id).bestMs) return i;
    return -1;
}

// a title card starts the world's next level; once it is all finished, the last one played there (or its first)
function hrCardLevel(world)
{
    const next = hrNextLevel(world), last = hrFindLevel(hrSave.last);
    if (next >= 0) return next;
    return last && last.world == world && !last.versus ? last.index : 0;
}

// a results screen button: do its action (start the next level, ...), then ask Coolmath for a midroll,
// which pauses the game only if an ad really shows (src/cmg.js)
const hrThenAdBreak = act => () => { act(); hrCmgAdBreak(); };

function hrToLevels() { hrMenuWorld = hrWorld; hrMenuVersus = hrVersus; hrGo('levels'); }
function hrOpenSettings(from) { hrSettingsFrom = from; hrGo('settings'); }

function hrBack()
{
    if (hrScreen == 'settings') hrGo(hrSettingsFrom);
    else hrGo('title');
}

///////////////////////////////////////////////////////////////////////////////
// input

const hrHit = (b, pos) => Math.abs(pos.x - b.x) < b.w / 2 && Math.abs(pos.y - b.y) < b.h / 2 &&
    (!b.clip || (pos.y > b.clip[0] && pos.y < b.clip[1]));

// the store grid: 6 tiles per row in a window from top to bottom (canvas pixels); max is how far it scrolls (design units)
function hrStoreLayout()
{
    const H = mainCanvasSize.y, u = hrUnit(), cols = 6, tw = 190 * u, th = 120 * u, pitch = th * 1.1, pad = 22 * u;
    const top = H * .28, bottom = H * .88 - 52 * u, rows = Math.ceil(HR_STORE.length / cols);
    const content = pad * 2 + th + (rows - 1) * pitch;
    return {cols, tw, th, pitch, pad, top, bottom, max: max(0, (content - (bottom - top)) / u)};
}

// scrolls the store grid: the mouse wheel, or a drag with the mouse or a finger. A press on the grid waits for its
// release: a tile is picked only if the pointer did not drag
function hrStoreScrollUpdate(list)
{
    const L = hrStoreLayout(), u = hrUnit();
    if (mouseWheel) hrStoreScroll += mouseWheel * 70;
    for (const t of hrTaps)
    {
        if (t.pos.y <= L.top || t.pos.y >= L.bottom) continue;
        t.used = t.scroll = true;
        const b = list.find(b => b.item && hrHit(b, t.pos));
        hrStoreDrag = {id: t.id, y0: t.pos.y, scroll0: hrStoreScroll, moved: false, tile: b && b.id};
        hrFocus = -1;
    }
    const d = hrStoreDrag;
    if (d)
    {
        const pos = hrPointers.get(d.id);
        if (pos)
        {
            if (Math.abs(pos.y - d.y0) > 12 * u) d.moved = true;
            if (d.moved) hrStoreScroll = d.scroll0 - (pos.y - d.y0) / u;
        }
        else
        {
            hrStoreDrag = null;
            const b = !d.moved && list.find(b => b.id == d.tile);
            if (b) hrUiActivate(b);
        }
    }
    hrStoreScroll = clamp(hrStoreScroll, 0, L.max);
}

// scrolls the store grid so a tile picked with the keyboard is fully in its window
function hrStoreReveal(b)
{
    if (!b || !b.item) return;
    const L = hrStoreLayout(), u = hrUnit();
    const over = b.y + b.h / 2 + L.pad - L.bottom, under = L.top + L.pad - (b.y - b.h / 2);
    if (over > 0) hrStoreScroll += over / u;
    else if (under > 0) hrStoreScroll -= under / u;
    hrStoreScroll = clamp(hrStoreScroll, 0, L.max);
}
const hrConfirmKeys = ['Enter', 'Space'];

function hrUiActivate(b)
{
    if (b.enabled === false || hrPress) return;
    hrSfx.uiClick.play();
    hrPress = {id: b.id, t: 0, act: b.act};
}

// the button under the mouse grows and opens a googly eye in its top corner that blinks as you arrive, then every
// 2.5-5 s (now and then twice), and looks at the mouse
function hrHoverUpdate(list)
{
    const b = hrMouse && list.find(b => b.enabled !== false && hrHit(b, hrMouse));
    if (!b) hrHover = null;
    else if (!hrHover || hrHover.id != b.id) hrHover = {id: b.id, blinkAt: timeReal + .12};
    else if (timeReal > hrHover.blinkAt + HR_BLINK_T) hrHover.blinkAt = timeReal + (rand() < .2 ? .3 : rand(2.5, 5));
    mainCanvas.style.cursor = b ? 'pointer' : '';
}

function hrUiUpdate()
{
    hrHoverUpdate(hrUiButtons());
    if (hrPress) { hrTaps.forEach(t => t.used = true); return; }
    const list = hrUiButtons();
    const locked = HR_LOCKED_SCREENS.includes(hrScreen) && hrScreenT < .6;
    if (locked) { hrTaps.forEach(t => t.used = true); return; }

    if (hrScreen == 'store') hrStoreScrollUpdate(list);
    for (const t of hrTaps)
    {
        if (t.scroll) continue;   // the store grid has it
        const b = list.find(b => hrHit(b, t.pos));
        if (b) { t.used = true; hrFocus = -1; hrUiActivate(b); }
        else if (hrScreen != 'playing' && hrScreen != 'round') t.used = true;
    }

    if (hrScreen == 'playing')
    {
        if (keyWasPressed('KeyP') || keyWasPressed('Escape')) hrGo('paused');
        else if (keyWasPressed('KeyR')) hrRestart();
        return;
    }
    if (hrScreen == 'paused')
    {
        if (keyWasPressed('KeyP') || keyWasPressed('Escape')) return hrGo('playing');
        if (keyWasPressed('KeyR')) return hrRestart();
    }
    else if (keyWasPressed('Escape') && ['levels', 'settings', 'store'].includes(hrScreen)) return hrBack();
    if (hrScreen == 'store') return hrStoreKeys(list);

    // keyboard focus: arrows move between enabled buttons, Enter or Space presses
    const enabled = list.map((b, i) => i).filter(i => list[i].enabled !== false && list[i].id != 'back');
    if (!enabled.length) return;
    const step = keyWasPressed('ArrowRight') || keyWasPressed('ArrowDown') ? 1 :
        keyWasPressed('ArrowLeft') || keyWasPressed('ArrowUp') ? -1 : 0;
    if (step)
    {
        const at = enabled.indexOf(hrFocus);
        hrFocus = enabled[at < 0 ? 0 : (at + step + enabled.length) % enabled.length];
        hrStoreReveal(list[hrFocus]);
    }
    const confirm = hrConfirmKeys.some(k => keyWasPressed(k)) ||
        (HR_LOCKED_SCREENS.includes(hrScreen) && (keyWasPressed('KeyA') || keyWasPressed('KeyL')));
    if (confirm)
    {
        if (!list[hrFocus] || list[hrFocus].enabled === false) hrFocus = enabled[0];
        hrUiActivate(list[hrFocus]);
    }
}

// the store's two cursors: P1 moves with WASD and picks with Space, P2 with the arrow keys and Enter. Down from the
// last row goes to the ad button; up from it goes back to the grid
const HR_STORE_KEYS = {
    p1: {left: 'KeyA', right: 'KeyD', up: 'KeyW', down: 'KeyS', pick: ['Space']},
    p2: {left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown', pick: ['Enter', 'NumpadEnter']},
};
function hrStoreKeys(list)
{
    const n = HR_STORE.length, cols = hrStoreLayout().cols, rows = Math.ceil(n / cols);
    for (const player of ['p1', 'p2'])
    {
        const k = HR_STORE_KEYS[player], was = hrStoreCursor[player];
        let c = was;
        if (c == n)
        {
            if (keyWasPressed(k.up)) c = player == 'p1' ? (rows - 1) * cols : n - 1;
        }
        else
        {
            if (keyWasPressed(k.left)) c = max(0, c - 1);
            if (keyWasPressed(k.right)) c = min(n - 1, c + 1);
            if (keyWasPressed(k.up) && c >= cols) c -= cols;
            if (keyWasPressed(k.down)) c = c + cols < n ? c + cols : floor(c / cols) < rows - 1 ? n - 1 : n;
        }
        if (c != was)
        {
            hrStoreCursor[player] = c;
            hrSfx.uiMove.play();
            hrStoreReveal(list.find(b => b.storeIndex == c));
        }
        const b = list.find(b => b.storeIndex == c);
        if (b && k.pick.some(key => keyWasPressed(key)))
            hrUiActivate(c < n ? {...b, act: () => hrStorePick(HR_STORE[c].id, player)} : b);
    }
}

// versus round result: auto-continues after 1.5 s, or on a fresh press after the input lock
function hrUiContinue()
{
    if (hrScreen != 'round' || hrScreenT < .6) return;
    if (hrScreenT > 1.5 || hrAnyPressed() || hrTaps.some(t => !t.used))
    {
        const n = hrNextVersusLevel();
        hrStartLevel(n.world, n.index, true, true);
    }
}

///////////////////////////////////////////////////////////////////////////////
// drawing helpers (screen space)

const hrRect = (x, y, w, h, c) => drawRect(vec2(x, y), vec2(w, h), c, 0, false, true);
// every text gets a halo in the opposite tone (dark text: the background color; light text: ink),
// so it stays readable where it crosses ink level pieces; on a plain background the halo is invisible
// (pass `bg` when the text sits on a panel of another color, like the world cards)
function hrHalo(c, bg = hrScreenBg())
{
    const dark = c.r + c.g + c.b < 1.5;
    return (dark ? bg : HR_INK).scale(1, c.a);
}
const HR_HALO = .14;   // halo stroke width as a share of the text size (the stroke is centered, so ~7% shows outside)
function hrDrawText(draw, t, pos, size, c, align, bg)
{
    drawContext.lineJoin = 'round';   // no miter spikes on the heavy font
    draw(t, pos, size, c, size * HR_HALO, hrHalo(c, bg), align, HR_FONT, HR_FONT_STYLE);
}
const hrText = (t, x, y, size, c = HR_INK, align = 'center', bg) => hrDrawText(drawTextScreen, t, vec2(x, y), size, c, align, bg);
const hrWorldText = (t, pos, size, c = HR_INK) => hrDrawText(drawText, t, pos, size, c, 'center');
const hrEaseOut = k => 1 - Math.pow(1 - clamp(k), 3);
const hrEaseBack = k => { k = clamp(k) - 1; return 1 + 2.7 * k * k * k + 1.7 * k * k; };
const hrFmt = ms => (ms / 1000).toFixed(1);

function hrOutline(x, y, w, h, t, c)
{
    hrRect(x, y - h / 2 + t / 2, w, t, c); hrRect(x, y + h / 2 - t / 2, w, t, c);
    hrRect(x - w / 2 + t / 2, y, t, h, c); hrRect(x + w / 2 - t / 2, y, t, h, c);
}

function hrIcon(icon, x, y, s, c)
{
    if (icon == 'pause')
    {
        hrRect(x - s * .16, y, s * .18, s * .56, c);
        hrRect(x + s * .16, y, s * .18, s * .56, c);
    }
    else if (icon == 'restart')
    {
        // open ring, clockwise from a flat-cut tail at 75 deg to the arrowhead at the top
        const ro = s * .3, ri = s * .18, a0 = 75 * PI / 180, a1 = 378 * PI / 180, pts = [];
        for (let i = 0; i <= 24; i++)
        {
            const a = a0 + (a1 - a0) * i / 24;
            pts.push(vec2(Math.sin(a) * ro, Math.cos(a) * ro));   // screen-space polygons are y up
        }
        for (let i = 24; i >= 0; i--)
        {
            const a = a0 + (a1 - a0) * i / 24;
            pts.push(vec2(Math.sin(a) * ri, Math.cos(a) * ri));
        }
        drawPoly(pts, c, 0, c, vec2(x, y), 0, false, true);
        drawPoly([vec2(0, -s * .17), vec2(s * .2, 0), vec2(0, s * .17)], c, 0, c, vec2(x + s * .06, y - s * .24), 0, false, true);
    }
    else if (icon == 'back' || icon == 'next')
    {
        const d = icon == 'back' ? 1 : -1;   // 'next' is the same chevron pointing right
        drawPoly([vec2(s * .18 * d, -s * .24), vec2(-s * .18 * d, 0), vec2(s * .18 * d, s * .24)], CLEAR_WHITE, s * .11, c,
            vec2(x, y), 0, false, true);
    }
}

function hrScreenBg() { return hrInWorld() ? hrWorldBg() : HR_YELLOW; }

function hrDrawButton(b, i)
{
    const pressed = hrPress && hrPress.id == b.id;
    const focused = i == hrFocus && b.enabled !== false;
    const hovered = hrHover && hrHover.id == b.id && b.enabled !== false;
    const s = pressed ? .9 : focused || hovered ? 1.05 : 1, w = b.w * s, h = b.h * s;
    hrDrawButtonBody(b, w, h, s, focused);
    if (b.storeIndex !== undefined && !b.item) hrDrawStoreCursors(b, w, h);   // the ad button (tiles draw theirs, clipped)
    if (hovered && !b.icon) hrDrawHoverEye(b, w, h);
}

function hrDrawButtonBody(b, w, h, s, focused)
{
    const u = hrUnit(), bg = hrScreenBg();
    if (b.icon && b.chip)
    {
        // in-play HUD: an ink disc with the icon cut out in the background color and a background rim,
        // so it reads over the background and over ink level pieces alike
        drawCircle(vec2(b.x, b.y), w * .9, HR_INK, 3 * u, bg, false, true);
        hrIcon(b.icon, b.x, b.y, w * .85, bg);
        if (focused) hrRect(b.x, b.y + h * .6, w * .6, 4 * u, HR_INK);
        return;
    }
    if (b.icon)
    {
        hrIcon(b.icon, b.x, b.y, w, b.enabled === false ? HR_INK.scale(1, .25) : HR_INK);
        if (focused) hrRect(b.x, b.y + h * .55, w * .6, 4 * u, HR_INK);
        return;
    }
    if (b.card !== undefined) return hrDrawCard(b, w, h, focused);
    if (b.tile !== undefined) return hrDrawTile(b, w, h, focused);
    if (b.item) return hrDrawStoreItem(b, w, h, focused);
    const filled = b.toggle ? true : b.on === undefined ? true : b.on;
    const c = b.enabled === false ? HR_INK.scale(1, .25) : HR_INK;
    if (filled) hrRect(b.x, b.y, w, h, c);
    else hrOutline(b.x, b.y, w, h, 5 * u, c);
    const size = (b.big ? 48 : 30) * u * s;
    if (b.toggle)
    {
        hrText(b.label, b.x - w / 2 + 28 * u, b.y, size, bg, 'left');
        hrText(b.on ? 'On' : 'Off', b.x + w / 2 - 28 * u, b.y, size, b.on ? bg : bg.scale(1, .45), 'right');
    }
    else hrText(b.label, b.x, b.y, size, filled ? bg : HR_INK);
    if (focused && !b.side) hrRect(b.x, b.y + h / 2 + 10 * u, w * .5, 5 * u, HR_INK);
    if (focused && b.side) hrRect(b.x - w / 2 - 18 * u, b.y, 10 * u, h * .5, HR_INK);
}

// the hover eye: the player's googly eye (white, ink pupil, no outline) inside the button's top right corner
function hrDrawHoverEye(b, w, h)
{
    const u = hrUnit(), d = min(min(w, h) * .34, 44 * u), m = min(w, h) * .09;
    const x = b.x + w / 2 - m - d / 2, y = b.y - h / 2 + m + d / 2;
    if (b.clip && (y - d / 2 < b.clip[0] || y + d / 2 > b.clip[1])) return;   // a store tile scrolled half out
    const t = timeReal - hrHover.blinkAt, open = t >= 0 && t <= HR_BLINK_T ? hrBlinkOpen(t) : 1;
    drawEllipse(vec2(x, y), vec2(d, d * max(open, .12)), HR_WHITE, 0, 0, BLACK, false, true);
    if (open > .5)
    {
        // the pupil leans toward the mouse, up to 0.2 of the eye
        const to = hrMouse ? hrMouse.subtract(vec2(x, y)) : vec2(), k = min(to.length() / (d * 3), 1) * d * .2;
        const look = to.length() ? to.normalize(k) : vec2();
        drawEllipse(vec2(x + look.x, y + look.y * open), vec2(d * .42, d * .42 * open), HR_INK, 0, 0, BLACK, false, true);
    }
    else drawRect(vec2(x, y), vec2(d * .7, d * .1), HR_INK, 0, false, true);   // shut: a thin ink lid line
}

function hrDrawCard(b, w, h, focused)
{
    const u = hrUnit(), world = HR_WORLDS[b.card], live = b.enabled !== false;
    hrRect(b.x, b.y, w, h, live ? HR_INK : HR_INK.scale(1, .25));
    hrRect(b.x, b.y, w - 14 * u, h - 14 * u, live ? world.bg : world.bg.scale(1, .5));
    hrText(world.name, b.x, b.y + h * .26, 40 * u, HR_INK, 'center', world.bg);
    if (world.lab) hrText('LAB', b.x, b.y - h * .39, 20 * u, HR_INK, 'center', world.bg);   // a feel test, not a finished world
    if (live)
    {
        // out of the world's live levels (drafts left out), so it follows the level files
        const levels = hrLevelsOf(b.card, false), done = levels.filter(l => hrSaveLevel(l.id).bestMs).length;
        hrText(`${done}/${levels.length} done`, b.x, b.y + h * .4, 24 * u, HR_INK, 'center', world.bg);
        hrDrawSchematic(b.card, b.x, b.y - h * .12, w * .7);
    }
    else hrText('Soon', b.x, b.y - h * .1, 28 * u, HR_INK.scale(1, .5), 'center', world.bg.scale(1, .5));
    if (focused) hrRect(b.x, b.y + h / 2 + 14 * u, w * .5, 6 * u, HR_INK);
}

// screen-space line, circle and polygon (polygon points given y down like everything else here)
const hrSLine = (x0, y0, x1, y1, t, c) => drawLine(vec2(x0, y0), vec2(x1, y1), t, c, vec2(), 0, false, true);
const hrSCircle = (x, y, d, c, lw = 0, lc = BLACK) => drawCircle(vec2(x, y), d, c, lw, lc, false, true);
const hrSPoly = (pts, c) => drawPoly(pts.map(([px, py]) => vec2(px, -py)), c, 0, c, vec2(), 0, false, true);
const hrSmooth = k => clamp(k) * clamp(k) * (3 - 2 * clamp(k));

// animated mini schematic of the world's button meaning, on a floor at y + w * .3
function hrDrawSchematic(world, x, y, w)
{
    const u = hrUnit(), s = min(26 * u, w * .18), gy = y + w * .3 - 4 * u;   // gy: top of the floor
    const id = HR_WORLDS[world].id;
    if (id == 'rocket') return hrSchemRocket(x, y, w, u, s, gy);
    if (id == 'grapple') return hrSchemGrapple(x, y, w, u, s, gy);
    if (id == 'phase') return hrSchemPhase(x, y, w, u, s, gy);
    if (id == 'climb') return hrSchemClimb(x, y, w, u, s, gy);
    if (id == 'leap') return hrSchemLeap(x, y, w, u, s, gy);

    // Hop: the square runs along the floor leaning into the run, hops over a block, lands with a squeeze and runs on
    const k = (timeReal % 2.2) / 2.2, x0 = x - w * .45, x1 = x + w * .45, px = lerp(x0, x1, k);
    const j0 = x - w * .24, j1 = x + w * .24;   // takeoff and landing
    hrRect(x, gy + 4 * u, w, 8 * u, HR_INK);
    hrRect(x, gy - s * .45, s * .8, s * .9, HR_INK);   // the block to hop
    const a = clamp(min(k, 1 - k) / .06);   // fades in at the left, out at the right
    let py = gy - s / 2, sw = s, sh = s, lean = s * .2;
    if (px > j0 && px < j1)
    {
        const t = (px - j0) / (j1 - j0);
        py -= Math.sin(t * PI) * w * .3;
        sw = s * (1 - .12 * (1 - t)); sh = s * (1 + .12 * (1 - t));   // stretched at takeoff, square at the top
        lean = 0;
    }
    else if (px >= j1)
    {
        const q = clamp((px - j1) / (w * .1));   // landing squeeze, easing back as it runs on
        sw = s * (1 + .3 * (1 - q)); sh = s * (1 - .3 * (1 - q));
        lean = s * .2 * q;
        py = gy - sh / 2;
    }
    const l = px - sw / 2, r = px + sw / 2, top = py - sh / 2, bot = py + sh / 2;
    hrSPoly([[l + lean, top], [r + lean, top], [r, bot], [l, bot]], HR_BLUE.scale(1, a));
}

// Leap: squash while charging, the dotted aim arc, then the leap (Hop's card before auto-run)
function hrSchemLeap(x, y, w, u, s, gy)
{
    const k = (timeReal % 2) / 2, x0 = x - w * .35, arc = t => gy - s / 2 - Math.sin(t * PI) * w * .32;
    const charge = clamp(k / .35);
    hrRect(x, gy + 4 * u, w, 8 * u, HR_INK);
    for (let i = 0; i < 7; i++)
        hrRect(x0 + i / 6 * w * .7, arc(i / 6), 6 * u, 6 * u, HR_INK.scale(1, k < .35 ? .6 * charge : .6));
    if (k < .35)
    {
        const sw = s * (1 + charge * .35), sh = s * (1 - charge * .35);
        hrRect(x0, gy - sh / 2, sw, sh, HR_BLUE);
    }
    else
    {
        const t = clamp((k - .35) / .5);
        hrRect(x0 + t * w * .7, arc(t), s, s, HR_BLUE);
    }
}

// Rocket: holding turns the launcher clockwise down to the square's feet; the release blasts and throws it up and over
function hrSchemRocket(x, y, w, u, s, gy)
{
    const k = (timeReal % 2.2) / 2.2, fire = .4, x0 = x - w * .25, x1 = x + w * .3;
    hrRect(x, gy + 4 * u, w, 8 * u, HR_INK);
    let px = x0, py = gy - s / 2;
    if (k >= fire)
    {
        const t = clamp((k - fire) / .45);
        px = lerp(x0, x1, t); py = gy - s / 2 - Math.sin(t * PI) * w * .42;
    }
    if (k >= fire && k < fire + .35)
    {
        // blast ring in the owner's color, where the launcher pointed (down and back)
        const t = (k - fire) / .35, e = 1 - (1 - t) * (1 - t);
        hrSCircle(x0 - s * .55, gy, s * (.6 + 2.4 * e), CLEAR_WHITE, (1 - t) * 6 * u + u, HR_BLUE.scale(1, 1 - t));
    }
    hrRect(px, py, s, s, HR_BLUE);
    const a = 3 * PI / 4 - max(0, fire - k) / fire * PI;   // screen y is down: a rising angle turns clockwise, to down and back at the release
    drawRect(vec2(px + Math.cos(a) * s * .78, py + Math.sin(a) * s * .78), vec2(s * .62, s * .25), HR_BLUE, a, false, true);
}

// Grapple: hook the ceiling, swing across the gap on the rope, let go and fly to the far ledge
function hrSchemGrapple(x, y, w, u, s, gy)
{
    const k = (timeReal % 2.4) / 2.4, ay = y - w * .42;
    hrRect(x, ay - 4 * u, w, 8 * u, HR_INK);   // ceiling
    hrRect(x - w * .38, gy + 4 * u, w * .24, 8 * u, HR_INK);   // ledges either side of the gap
    hrRect(x + w * .38, gy + 4 * u, w * .24, 8 * u, HR_INK);
    const ax = x - w * .02, x0 = x - w * .38, y0 = gy - s / 2, R = Math.hypot(x0 - ax, y0 - ay);
    const th0 = Math.atan2(x0 - ax, y0 - ay), swingAt = (t => th0 * Math.cos(t * PI * .78));
    const onRope = th => [ax + Math.sin(th) * R, ay + Math.cos(th) * R];
    let px = x0, py = y0, tip = null;
    if (k < .15) tip = [lerp(x0, ax, k / .15), lerp(y0, ay, k / .15)];
    else if (k < .6) { [px, py] = onRope(swingAt(hrSmooth((k - .15) / .45) * .92 + (k - .15) / .45 * .08)); tip = [ax, ay]; }
    else
    {
        // released: a curve from the release point up and over to the far ledge
        const [rx, ry] = onRope(swingAt(1)), lx = x + w * .38, ly = y0, t = clamp((k - .6) / .25);
        const cx = (rx + lx) / 2 + w * .05, cy = min(ry, ly) - w * .22;
        px = (1 - t) ** 2 * rx + 2 * (1 - t) * t * cx + t * t * lx;
        py = (1 - t) ** 2 * ry + 2 * (1 - t) * t * cy + t * t * ly;
    }
    if (tip)
    {
        hrSLine(px, py, tip[0], tip[1], 3 * u, HR_INK);
        hrSCircle(tip[0], tip[1], s * .42, HR_INK);
        hrSCircle(tip[0], tip[1], s * .22, HR_WHITE);
    }
    hrRect(px, py, s, s, HR_BLUE);
}

// Phase: solid -> melts into a puddle -> rises as rings of gas -> condenses into a square that falls back
function hrSchemPhase(x, y, w, u, s, gy)
{
    const k = (timeReal % 3.2) / 3.2, d = s / 3, top = y - w * .3;
    hrRect(x, gy + 4 * u, w, 8 * u, HR_INK);
    const grid = (i, cy) => [x + (i % 3 - 1) * d, cy + (floor(i / 3) - 1) * d];
    const puddle = i => [x + (i - 4) * d * 1.15, gy - d * .55];
    const cloud = i => [x + (i - 4) * d * 1.3 + Math.sin(timeReal * 3 + i * 1.7) * d * .3,
        top + Math.sin(timeReal * 2.3 + i * 2.1) * d * .5 + (i % 2) * d * .8];
    if (k < .2) return hrRect(x, gy - s / 2, s, s, HR_BLUE);
    if (k >= .82)
    {
        // the packed square falls and lands with a squash
        const t = (k - .82) / .12, land = t >= 1, sq = land ? .3 * (1 - (k - .94) / .06) : 0;
        const sh = s * (1 - sq), cy = land ? gy - sh / 2 : lerp(top, gy - s / 2, t * t);
        return hrRect(x, cy, s * (1 + sq), sh, HR_BLUE);
    }
    for (let i = 0; i < 9; i++)
    {
        let p, gas = k >= .42;
        if (k < .42) { const t = hrSmooth((k - .2) / .18), a = grid(i, gy - s / 2), b = puddle(i); p = [lerp(a[0], b[0], t), lerp(a[1], b[1], t)]; }
        else if (k < .72) { const t = 1 - (1 - (k - .42) / .3) ** 2, a = puddle(i), b = cloud(i); p = [lerp(a[0], b[0], t), lerp(a[1], b[1], t)]; }
        else { const t = hrSmooth((k - .72) / .1), a = cloud(i), b = grid(i, top); p = [lerp(a[0], b[0], t), lerp(a[1], b[1], t)]; }
        if (gas) hrSCircle(p[0], p[1], d * (k < .72 ? 1.7 : lerp(1.7, 1.1, (k - .72) / .1)), CLEAR_WHITE, 2.5 * u, HR_BLUE);
        else hrSCircle(p[0], p[1], d * 1.4, HR_BLUE);
    }
}

// Climb: the arm turns clockwise until its head sticks to the step, then the body levers up and over onto it
function hrSchemClimb(x, y, w, u, s, gy)
{
    const k = (timeReal % 2.6) / 2.6, ty = gy - w * .24, L = w * .34;
    hrRect(x, gy + 4 * u, w, 8 * u, HR_INK);
    hrRect(x + w * .28, (ty + gy) / 2, w * .44, gy - ty, HR_INK);   // the step
    const P = [x + w * .1, ty];   // where the head sticks
    const by0 = gy - s / 2, bx0 = P[0] - Math.sqrt(L * L - (P[1] - by0) ** 2);
    const phiP = Math.atan2(P[1] - by0, P[0] - bx0);
    const beta0 = Math.atan2(by0 - P[1], bx0 - P[0]), beta1 = 2 * PI + Math.atan2(-s / 2, Math.sqrt(L * L - s * s / 4));
    let bx = bx0, by = by0, hx, hy, ang = 0, stuck = k >= .35;
    if (!stuck)
    {
        const phi = lerp(-PI + .3, phiP, hrSmooth(k / .35));   // clockwise (screen y down) over the top, toward the step
        hx = bx + Math.cos(phi) * L; hy = by + Math.sin(phi) * L;
    }
    else
    {
        const t = hrSmooth((k - .35) / .4), beta = lerp(beta0, beta1, t);
        bx = P[0] + Math.cos(beta) * L; by = P[1] + Math.sin(beta) * L;
        ang = t * PI / 2;   // a quarter turn, so it lands flat
        [hx, hy] = P;
    }
    hrSLine(bx, by, hx, hy, 4 * u, HR_INK);
    if (stuck)
    {
        // suction cup: a half disc, flat side on the step
        const r = s * .26, pts = [];
        for (let i = 0; i <= 10; i++) pts.push([hx + Math.cos(PI + i / 10 * PI) * r, hy + Math.sin(PI + i / 10 * PI) * r]);
        hrSPoly(pts, HR_INK);
    }
    else hrSCircle(hx, hy, s * .4, HR_INK);
    drawRect(vec2(bx, by), vec2(s), HR_BLUE, ang, false, true);
}

function hrDrawTile(b, w, h, focused)
{
    const u = hrUnit(), live = b.enabled !== false;
    const def = hrLevelsOf(hrMenuWorld, hrMenuVersus)[b.tile], rec = def ? hrSaveLevel(def.id) : null;
    const next = !hrMenuVersus && b.tile == hrNextLevel(hrMenuWorld);
    if (!live)
    {
        hrOutline(b.x, b.y, w, h, 3 * u, HR_INK.scale(1, .25));
        hrText(String(b.tile + 1), b.x, b.y, 40 * u, HR_INK.scale(1, .25));
        return;
    }
    hrRect(b.x, b.y, w, h, HR_INK);
    if (next && !hrMenuVersus) hrOutline(b.x, b.y, w + 16 * u, h + 16 * u, 4 * u, HR_INK.scale(1, .5 + .5 * Math.sin(timeReal * 5)));
    const timed = !hrMenuVersus && rec.bestMs;   // the number moves up to make room for the best time
    hrText(String(b.tile + 1), b.x, b.y - (timed ? h * .12 : 0), 46 * u, HR_YELLOW);
    if (timed) hrText(hrFmt(rec.bestMs), b.x, b.y + h * .27, 24 * u, HR_YELLOW);
    if (timed) hrDrawMedal(rec.medal, b.x + w * .32, b.y - h * .2, 26 * u, HR_YELLOW, HR_INK);
    if (focused) hrRect(b.x, b.y + h / 2 + 14 * u, w * .5, 6 * u, HR_INK);
}

// a player as they look in a race, for the store: their square, eye and hat, S pixels wide, standing on bottom and
// facing dir (1 right, -1 left)
function hrDrawStorePortrait(player, x, bottom, S, dir)
{
    const hat = hrSave.hats[player], top = bottom - S;
    const drawHat = layer => hat && hrDrawHat(hat, vec2(x, top), (hx, hy) => vec2(hx * S * dir, hy * S), HR_INK, HR_WHITE,
        timeReal, 0, true, layer, dir);
    hrRect(x, top + S / 2, S, S, hrStoreColor(player));
    drawHat(0);
    // the eye in the top front corner, as in a race (src/render.js), blinking now and then; the two never blink together
    const d = .625 * S, m = .0625 * S, ex = x + dir * (S / 2 - m - d / 2), ey = top + m + d / 2;
    const t = (timeReal + (player == 'p2' ? 2.1 : 0)) % 4.3, open = t < HR_BLINK_T ? hrBlinkOpen(t) : 1;
    drawEllipse(vec2(ex, ey), vec2(d, d * max(open, .12)), HR_WHITE, 0, 0, BLACK, false, true);
    if (open > .5) drawEllipse(vec2(ex + dir * d * .1, ey), vec2(d * .42, d * .42 * open), HR_INK, 0, 0, BLACK, false, true);
    else drawRect(vec2(ex, ey), vec2(d * .7, d * .1), HR_INK, 0, false, true);
    drawHat(1);
}

// the store's cursors on a tile or the ad button: a ring in each player's color with a P1 or P2 tag in a bottom
// corner. When both are on it, P1's ring takes the top and left sides and P2's the bottom and right
function hrDrawStoreCursors(b, w, h)
{
    const u = hrUnit(), on = ['p1', 'p2'].filter(p => hrStoreCursor[p] == b.storeIndex);
    const o = 8 * u, t = 6 * u, W = w + 2 * o, H = h + 2 * o;
    for (const p of on)
    {
        const c = hrStoreColor(p), both = on.length > 1;
        if (!both || p == 'p1') { hrRect(b.x, b.y - H / 2 + t / 2, W, t, c); hrRect(b.x - W / 2 + t / 2, b.y, t, H, c); }
        if (!both || p == 'p2') { hrRect(b.x, b.y + H / 2 - t / 2, W, t, c); hrRect(b.x + W / 2 - t / 2, b.y, t, H, c); }
        if (b.item)
        {
            const tw = 34 * u, th = 22 * u, side = p == 'p1' ? -1 : 1;
            const tx = b.x + side * (w / 2 - 6 * u - tw / 2), ty = b.y + h / 2 - 6 * u - th / 2;
            hrRect(tx, ty, tw, th, c);
            hrText(p.toUpperCase(), tx, ty, 15 * u, HR_WHITE, 'center', c);
        }
    }
}

// store item: its hat (src/hats.js), name and state (equipped, owned or the price); what you can't afford yet is an
// outline. A hat someone wears is a panel in their color inside the ink frame, with a check badge (split blue and red
// when both wear it)
function hrDrawStoreItem(b, w, h, focused)
{
    const u = hrUnit(), it = b.item, owned = hrStoreOwned(it.id);
    const on1 = hrStoreEquipped(it.id, 'p1'), on2 = hrStoreEquipped(it.id, 'p2'), on = on1 || on2;
    const state = on1 && on2 ? 'P1 + P2' : on ? 'Equipped' : owned ? 'Owned' : `${it.price} coins`;
    const off = b.enabled === false, bg = hrScreenBg(), dim = HR_INK.scale(1, .4);
    // only what is inside the grid's window shows
    if (b.y + h < b.clip[0] || b.y - h > b.clip[1]) return;
    drawContext.save();
    drawContext.beginPath();
    drawContext.rect(0, b.clip[0], mainCanvasSize.x, b.clip[1] - b.clip[0]);
    drawContext.clip();
    if (off) hrOutline(b.x, b.y, w, h, 3 * u, HR_INK.scale(1, .25));
    else
    {
        hrRect(b.x, b.y, w, h, HR_INK);
        if (on)
        {
            const iw = w - 12 * u, ih = h - 12 * u;
            if (on1 && on2)
            {
                hrRect(b.x - iw / 4, b.y, iw / 2, ih, HR_BLUE);
                hrRect(b.x + iw / 4, b.y, iw / 2, ih, HR_RED);
            }
            else hrRect(b.x, b.y, iw, ih, hrStoreColor(on1 ? 'p1' : 'p2'));
            const r = min(w, h) * .13, cx = b.x - w / 2 + r + 12 * u, cy = b.y - h / 2 + r + 12 * u;
            hrSCircle(cx, cy, r * 2, HR_YELLOW, 3 * u, HR_INK);
            hrSLine(cx - r * .45, cy, cx - r * .1, cy + r * .38, 4 * u, HR_INK);
            hrSLine(cx - r * .1, cy + r * .38, cx + r * .5, cy - r * .36, 4 * u, HR_INK);
        }
    }
    // an outline tile shows the hat as in a level (ink with white), a filled one in the text color with ink
    hrDrawHatIcon(it.id, b.x, b.y - h * .06, h * .42, h * .36, off ? dim : HR_YELLOW, off ? bg : HR_INK);
    hrText(it.name, b.x, b.y + h * .16, 22 * u, off ? dim : on ? HR_WHITE : HR_YELLOW);
    hrText(state, b.x, b.y + h * .36, 18 * u, off ? dim : on ? HR_WHITE : HR_YELLOW.scale(1, .55));
    hrDrawStoreCursors(b, w, h);
    drawContext.restore();
}

///////////////////////////////////////////////////////////////////////////////
// screens

function hrUiRender()
{
    const W = mainCanvasSize.x, H = mainCanvasSize.y, u = hrUnit();
    if (hrIsPortrait()) return hrDrawRotate(W, H, u);

    if (hrScreen == 'playing') hrDrawHud(W, H, u);
    if (['paused', 'complete', 'round', 'match'].includes(hrScreen) || (hrScreen == 'settings' && hrSettingsFrom == 'paused'))
        hrRect(W / 2, H / 2, W, H, hrScreenBg().scale(1, .82 * hrEaseOut(hrScreenT / .2)));

    // panels slide in with an eased overshoot
    const slide = (1 - hrEaseBack(hrScreenT / .35)) * H * .25;
    const y0 = slide;
    if (hrScreen == 'title') hrDrawTitle(W, H, u);
    else if (hrScreen == 'levels')
        hrText(HR_WORLDS[hrMenuWorld].name + (hrMenuVersus ? ' · Versus' : ''), W / 2, H * .17 + y0, 54 * u);
    else if (hrScreen == 'settings') hrText('Settings', W / 2, H * .18 + y0, 54 * u);
    else if (hrScreen == 'store')
    {
        hrText('Store', W / 2, H * .14 + y0, 54 * u);
        hrText(`${hrSave.coins} coins`, W / 2, H * .23 + y0, 30 * u, HR_INK.scale(1, .7));
        // each player in their hat either side of the heading, facing in, with their name and keys on the outside
        const S = 80 * u, by = H * .25 + y0;
        for (const [player, side, move, pick] of [['p1', -1, 'WASD', 'Space'], ['p2', 1, 'Arrows', 'Enter']])
        {
            const px = W / 2 + side * 340 * u, tx = px + side * (S / 2 + 22 * u), align = side < 0 ? 'right' : 'left';
            hrDrawStorePortrait(player, px, by, S, -side);
            hrText(player.toUpperCase(), tx, by - S * .72, 40 * u, HR_INK, align);
            hrText(`${move} to move`, tx, by - S * .25, 17 * u, HR_INK.scale(1, .6), align);
            hrText(`${pick} to select`, tx, by, 17 * u, HR_INK.scale(1, .6), align);
        }
        const got = timeReal - hrStoreGotT;   // "+50" rises and fades after an ad reward
        // a scroll bar right of the grid: where the window is in the whole list
        const L = hrStoreLayout();
        if (L.max > 0)
        {
            const x = W / 2 + L.cols / 2 * L.tw * 1.07 + 14 * u, vh = L.bottom - L.top, th = vh * vh / (vh + L.max * u);
            hrRect(x, (L.top + L.bottom) / 2 + y0, 6 * u, vh, HR_INK.scale(1, .2));
            hrRect(x, L.top + th / 2 + (vh - th) * hrStoreScroll / L.max + y0, 6 * u, th, HR_INK);
        }
        if (got < 1.2) hrText(`+${HR_STORE_AD_COINS}`, W / 2 + 140 * u, H * .23 + y0 - got * 30 * u, 30 * u, HR_INK.scale(1, clamp(1.2 - got)));
    }
    else if (hrScreen == 'paused')
    {
        hrText('Paused', W / 2, H * .16 + y0, 64 * u);
        hrText(HR_WORLDS[hrWorld].hint, W / 2, H * .26 + y0, 26 * u);
    }
    else if (hrScreen == 'complete') hrDrawComplete(W, H, u, y0);
    else if (hrScreen == 'round') hrDrawRound(W, H, u, y0);
    else if (hrScreen == 'match') hrDrawMatch(W, H, u, y0);

    const list = hrUiButtons();
    list.forEach((b, i) =>
    {
        const off = b.id == 'pause' || b.id == 'restart' || b.id == 'back' ? 0 : y0;
        hrDrawButton({...b, y: b.y + off}, i);
    });
}

function hrDrawTitle(W, H, u)
{
    hrText('HOP RACE', W / 2, H * .14, 100 * u);
    hrText(`${hrSave.coins} coins`, 110 * u, 100 * u, 22 * u, HR_INK.scale(1, .7));   // under the Store button
}

function hrDrawHud(W, H, u)
{
    const top = hrButtonSize(56) * .8;
    const label = `${hrWorldNumber(hrWorld)}-${hrLevelIndex + 1}`;
    if (hrVersus)
    {
        hrText(label, W / 2 - hrButtonSize(56) * 1.6, top, 30 * u, HR_INK, 'right');
        hrPlayers.forEach((p, i) =>
        {
            const right = i == 1, x = right ? W - 40 * u : 40 * u, dir = right ? -1 : 1;
            hrText(p.letter, x, top, 44 * u, HR_INK, right ? 'right' : 'left');
            for (let k = 0; k < 3; k++)
            {
                const px = x + dir * (60 + k * 34) * u;
                if (k < hrMatch.wins[i]) hrRect(px, top, 22 * u, 22 * u, HR_INK);
                else hrOutline(px, top, 22 * u, 22 * u, 4 * u, HR_INK);
            }
        });
        hrDrawCountdown(W, H, u, hrMatch.frames);
        return;
    }
    const ms = hrFinishT >= 0 && hrResult ? hrResult.ms : hrRunMs();
    hrText(`${label}   ${hrFmt(ms)}`, W / 2, top, 34 * u);
    const id = hrLevelDef().id, rec = hrSaveLevel(id), best = rec.bestMs;
    // after the best time, the time to beat for the next medal (src/medals.js), if the level has one
    const goalMs = best && rec.medal < 3 ? hrMedalTarget(id, rec.medal + 1) : 0;
    const goal = goalMs ? `   ${HR_MEDALS[rec.medal + 1].name} ${hrFmt(goalMs)}` : '';
    if (best) hrText('Best ' + hrFmt(best) + goal, W / 2, top + 34 * u, 22 * u, HR_INK.scale(1, .6));
    else if (hrGhostBuiltInMs && hrSave.settings.ghost) hrText('Ghost ' + hrFmt(hrGhostBuiltInMs), W / 2, top + 34 * u, 22 * u, HR_INK.scale(1, .6));
    if (hrMode().countdown) hrDrawCountdown(W, H, u, hrRun.frames);
    // from level 2 on, the button hint shows for the first 3 s
    if (hrRun.hintT < 3.5 && hrLevelIndex > 0 && !hrLevelDef().prompt)   // a level with its own prompt skips the hint
        hrText(HR_WORLDS[hrWorld].hint, W / 2, H - 40 * u, 26 * u, HR_INK.scale(1, clamp(3.5 - hrRun.hintT)));
    if (hrRun.nudge)
    {
        const hud = hrButtonSize(56), a = clamp(hrRun.stuckT - 8);
        hrText(isTouchDevice ? 'Tap to restart' : 'R to restart', W - hud * 2, top + hud * .95, 24 * u, HR_INK.scale(1, a), 'right');
    }
}

// 3-2-1 before the start, then GO fading out over the first 40 frames of the race
function hrDrawCountdown(W, H, u, framesSinceGo)
{
    if (window.hrEditor?.active) return;   // not over the level while it is being edited
    const c = hrCountdown;
    if (c > 0) hrText(String(Math.ceil(c / .8)), W / 2, H * .45, 160 * u * (1 + (c % .8) * .4));
    else if (framesSinceGo < 40) hrText('GO', W / 2, H * .45, 160 * u, HR_INK.scale(1, 1 - framesSinceGo / 40));
}

// world-space tutorial prompt above the start, level 1 of each world only
function hrDrawPrompt()
{
    if (!hrRun || !hrRun.prompt || hrScreen != 'playing' || hrCountdown > 0) return;
    const def = hrLevelDef(), s = hrLevel.start;
    // high enough to stay clear of a full-power aim arc, unless the level places it
    const at = def.promptAt ? vec2(def.promptAt.x, def.promptAt.y) : vec2(0, s.y + 6);
    hrWorldText(def.prompt, at, .9, HR_INK.scale(1, hrRun.prompt));
}

const HR_MEDAL_POP_T = 1.1;   // seconds into the level complete screen when the medal pops in

function hrDrawComplete(W, H, u, y0)
{
    const r = hrResult, t = hrScreenT;
    hrText(r.best ? 'New best!' : 'Nice.', W / 2, H * .15 + y0, 60 * u);
    // time counts up, then the gap to the old best pops in
    const shown = r.ms * hrEaseOut((t - .15) / .6);
    hrText(hrFmt(shown), W / 2, H * .3 + y0, 96 * u);
    if (r.prevMs)
    {
        const gap = r.ms - r.prevMs, pop = hrEaseBack(clamp((t - .8) / .25));
        hrText(`${gap < 0 ? '-' : '+'}${hrFmt(Math.abs(gap))}`, W / 2, H * .44 + y0, 44 * u * max(.01, pop), HR_INK);
        hrText(`${r.best ? 'Old best' : 'Best'} ${hrFmt(r.best ? r.prevMs : r.bestMs)}`, W / 2, H * .52 + y0, 24 * u, HR_INK.scale(1, .7));
    }
    // this run's medal pops in with the coins it paid (the finish, plus a first medal of that kind); under it, the next one's time
    if (t < HR_MEDAL_POP_T || !r.runMedal) return;
    const pop = max(.01, hrEaseBack((t - HR_MEDAL_POP_T) / .25)), d = 46 * u * pop, my = H * .63 + y0;
    const name = HR_MEDALS[r.runMedal].name + (r.coins ? `   +${r.coins} coins` : '');
    const grow = r.tripled ? 1 + .25 * clamp(1 - (t - r.tripleT) / .3) : 1;   // the tripled coins pop
    hrDrawMedal(r.runMedal, W / 2 - 150 * u, my + 6 * u, d, HR_INK, hrScreenBg());
    hrText(name, W / 2 - 110 * u, my, 32 * u * pop * grow, HR_INK, 'left');
    const nextMs = r.medal < 3 ? hrMedalTarget(hrLevelDef().id, r.medal + 1) : 0;
    if (nextMs) hrText(`${HR_MEDALS[r.medal + 1].name} at ${hrFmt(nextMs)}`, W / 2, H * .705 + y0, 22 * u, HR_INK.scale(1, .7));
}

function hrDrawRound(W, H, u, y0)
{
    const p = hrPlayers[hrMatch.winner];
    if (hrMatch.tie) hrText('Tie! Again', W / 2, H * .38 + y0, 60 * u);
    else
    {
        hrRect(W / 2 - 220 * u, H * .38 + y0, 90 * u, 90 * u, p.color);
        hrText(`${p.name} wins the round`, W / 2 - 150 * u, H * .38 + y0, 52 * u, HR_INK, 'left');
        hrText(`+${HR_FINISH_COINS} coins`, W / 2, H * .68 + y0, 24 * u, HR_INK.scale(1, .7));   // every finished round pays
    }
    hrPlayers.forEach((q, i) =>
    {
        for (let k = 0; k < 3; k++)
        {
            const x = W / 2 + (i ? 60 + k * 40 : -60 - k * 40) * u, y = H * .56 + y0;
            const fresh = i == hrMatch.winner && k == hrMatch.wins[i] - 1;
            const s = 28 * u * (fresh ? hrEaseBack(hrScreenT / .3) : 1);
            if (k < hrMatch.wins[i]) hrRect(x, y, s, s, HR_INK);
            else hrOutline(x, y, 28 * u, 28 * u, 4 * u, HR_INK);
        }
        hrText(q.name, W / 2 + (i ? 210 : -210) * u, H * .56 + y0, 36 * u);
    });
}

function hrDrawMatch(W, H, u, y0)
{
    const p = hrPlayers[hrMatch.winner], s = 150 * u * hrEaseBack(hrScreenT / .4);
    hrRect(W / 2, H * .32 + y0, s, s, p.color);
    hrText(`${p.name} wins the match`, W / 2, H * .56 + y0, 60 * u);
    hrText(`${hrMatch.wins[0]} – ${hrMatch.wins[1]}   +${HR_FINISH_COINS} coins`, W / 2, H * .64 + y0, 30 * u, HR_INK.scale(1, .7));
}

function hrDrawRotate(W, H, u)
{
    hrRect(W / 2, H / 2, W, H, HR_YELLOW);
    const s = min(W, H) / 1000;
    const a = -PI / 2 * hrEaseOut(((timeReal % 2) - .4) / .8);
    const pts = [vec2(-90, -160), vec2(90, -160), vec2(90, 160), vec2(-90, 160)].map(v => v.scale(s).rotate(a));
    drawPoly(pts, CLEAR_WHITE, 14 * s, HR_INK, vec2(W / 2, H * .42), 0, false, true);
    hrText('Rotate your device', W / 2, H * .72, 70 * s);
}
