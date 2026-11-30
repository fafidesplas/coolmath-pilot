/*
    HOP RACE - world drawing (GDD §9): one flat background color, solid ink level pieces,
    players as flat squares with one big googly eye. No outlines, shading or textures.
*/

'use strict';

let hrPulse = 0;   // the one soft background pulse on finish, 1 -> 0

function hrWorldBg() { return HR_WORLDS[hrWorld].bg; }

// Two level pieces that share an edge exactly still show a hairline: Canvas 2D antialiases each piece's edge on its
// own, so the shared pixel row ends up part ink and part background (a light 1 px seam). Every ink block is drawn
// grown by half a device pixel here, so neighbours overlap by one pixel of the same flat ink and the seam is gone.
// Only the drawing grows: the colliders, the level data and the editor's boxes keep their exact sizes.
function hrInkRect(l, r, bottom, top)
{
    const bl = cameraScale > 0 ? .5 / cameraScale : 0;   // guard the very first frame, before the camera is fitted
    drawRect(vec2((l + r) / 2, (top + bottom) / 2), vec2(r - l + 2 * bl, top - bottom + 2 * bl), HR_INK);
}

function hrDrawBackground()
{
    const bg = hrScreenBg().lerp(HR_WHITE, .35 * hrPulse);
    drawRect(cameraPos, vec2(1e4), bg);
}

function hrDrawLevel()
{
    const L = hrLevel, hw = L.w / 2, hh = L.h / 2, far = 60;
    for (const g of L.gates) hrDrawGate(g);
    for (const s of L.solids) if (s.move) hrDrawTrack(s);
    for (const s of L.solids)
    {
        if (s.gate) continue;
        if (s.finish) { hrDrawFinish(s); continue; }
        if (s.edge)
        {
            // the level box's side walls, as thick as the camera margin, so on wide screens the HUD
            // buttons beyond them stay on the background
            const l = s.l < 0 ? s.r - HR_MARGIN : s.l, r = s.r > 0 ? s.l + HR_MARGIN : s.r;
            hrInkRect(l, r, -hh - far, hh + far);
            continue;
        }
        // solids that touch the level box edge are drawn on to the screen edge; floating ones (ceilings)
        // stop at the side wall's outer face instead of crossing it
        const side = s.bottom < -hh ? far : HR_MARGIN;
        const l = s.l <= -hw + .01 ? -hw - side : s.l, r = s.r >= hw - .01 ? hw + side : s.r;
        const top = s.top >= hh - .01 ? s.top + far : s.top;
        hrInkRect(l, r, s.bottom, top);
        if (s.grip) hrDrawComb(s);
        if (s.ice) hrDrawIce(s);
        if (s.sticky) hrDrawSticky(s);
        if (s.breakable) hrDrawCracks(s);
    }
}

// boiling pits (GDD §9, owner 2026-11-29): only the ones placed in the editor (hrLevel.pools); gaps in the floor
// stay empty background, and falling through one is the plain kill-line fall (player.js).
// Each pit: {l, r, y (its floor line), deep (how far it runs below that), k (size of the boil), surface,
// topL / topR (top of the floor beside it on each side; Infinity at the level's side wall)}
function hrPits()
{
    const L = hrLevel, hw = L.w / 2;
    // the top of whatever stands beside x (sides: s => s.r for the left, s => s.l for the right) between lo and hi
    const beside = (x, edge, lo, hi, least) => x <= -hw + .01 || x >= hw - .01 ? Infinity
        : max(least, ...L.solids.filter(s => !s.gate && Math.abs(edge(s) - x) < .06 && s.bottom < hi && s.top > lo).map(s => s.top));
    return L.pools.map(s => ({l: s.l, r: s.r, y: s.bottom, deep: 0, k: clamp((s.top - s.bottom) / 2.5, .4, 1), surface: s.top,
        topL: beside(s.l, q => q.r, s.bottom, s.top, s.top), topR: beside(s.r, q => q.l, s.bottom, s.top, s.top)}));
}

// the pit a point is in: inside a stretch, under its calm surface line
function hrPitAt(x, y)
{
    for (const pit of hrPits())
        if (x > pit.l && x < pit.r && y < pit.surface && y > pit.y - pit.deep) return pit;
}

// drawn after the players (main.js), so a player who falls in sinks out of sight
function hrDrawPits()
{
    if (hrPoolSplashes.length && time - hrPoolSplashes[0].t > 1) hrPoolSplashes = hrPoolSplashes.filter(sp => time - sp.t < 1);
    if (hrPoolSteams.length && time - hrPoolSteams[0].t > HR_STEAM_LIFE) hrPoolSteams = hrPoolSteams.filter(st => time - st.t < HR_STEAM_LIFE);
    for (const pit of hrPits()) hrDrawPool(pit);
    for (const st of hrPoolSteams) hrDrawSteam(st);
}

// a little plume of steam from the instant a player touches a pool (hrPoolSteam, called from player.js when the
// bottom of the square reaches the surface, before the splash): soft white puffs of very different sizes that rise,
// swell, sway and fade. The first three burst out together, the rest follow. Driven by engine `time`, so it freezes when paused
const HR_STEAM_LIFE = 2.2;
let hrPoolSteams = [];
function hrPoolSteam(x, pit) { hrPoolSteams.push({x, t: time, k: pit.k, surface: pit.surface}); }
function hrDrawSteam(st)
{
    const a = time - st.t, k = st.k, n = 9;
    const hash = (i, j) => { const v = Math.sin(st.x * 12.9 + i * 78.2 + j * 37.7) * 43758.5; return v - Math.floor(v); };
    for (let i = 0; i < n; i++)
    {
        const h = hash(i, 0), g = hash(i, 1), big = g * g;   // big: mostly small puffs, now and then a large one
        const life = .8 + .6 * big, start = i < 3 ? i * .02 : (i - 2) * .11;
        const u = (a - start) / life;
        if (u < 0 || u > 1) continue;
        const x = st.x + (h - .5) * .7 * k + Math.sin(u * 5 + i * 2) * .25 * k * u;
        const y = st.surface + .1 * k + (1 - (1 - u) * (1 - u)) * (2.6 + 1.2 * h) * k;   // fast off the surface, slowing as it rises
        const size = (.2 + .9 * big) * (.6 + .7 * u) * k, alpha = .75 * min(1, u / .05) * (1 - u);
        drawCircle(vec2(x, y), size, HR_WHITE.scale(1, alpha));
    }
}

// a player hitting the pool: a crown of ripples on the surface (hrPoolSplashes, by engine time) and ink droplets
let hrPoolSplashes = [];
function hrPoolSplash(x, pit, speed)
{
    const k = pit.k, n = 7 + Math.round(min(speed, 20) / 4);
    hrPoolSplashes.push({x, t: time, k, l: pit.l, surface: pit.surface});   // l and surface: which pool (hrPits makes new objects each call)
    for (let i = n; i--;)
    {
        const side = i % 2 ? 1 : -1;
        hrDropAdd(x + side * rand(.2, .7) * k, pit.surface, side * rand(1, 4.5) * k, rand(4, 7 + speed * .15) * k,
            HR_INK, rand(.14, .26) * k, rand(.5, .8));
    }
}

// rising bubbles drawn as background-colored holes in the pool (false: only the surface domes and the droplets show the boil)
let HR_POOL_HOLES = false;

// one pit (hrPits): a pool of thick, slow ink, like sludge or magma. The surface rolls with slow crossing waves; now
// and then a bubble swells into a broad dome, bursts and drops two small blobs back in (rising holes only with HR_POOL_HOLES). Each bubble slot re-rolls its spot every cycle from a
// fixed hash, so the boil looks random but costs no state. Uses engine `time`, so it freezes when paused.
function hrDrawPool(pit)
{
    const {l, r, y, deep, k} = pit, base = pit.surface, t = time, bg = hrWorldBg(), floor = y - deep;
    const hash = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
    const slotW = .8, slots = max(1, Math.round((r - l) / slotW)), sw = (r - l) / slots;
    const bubbles = [];
    for (let i = 0; i < slots; i++)
    {
        const period = 2.5 + hash(i, l) * 2, c = (t + hash(l, i) * period) / period, cycle = Math.floor(c);
        bubbles.push({u: c - cycle, x: l + sw * (i + .2 + .6 * hash(i, cycle)), r: (.18 + .14 * hash(cycle, i)) * k});
    }
    // churning surface, raised where a bubble is breaking through
    const surf = x =>
    {
        let h = base + k * (.08 * Math.sin(x * 1.7 + t * 1.1) + .05 * Math.sin(x * 3.1 - t * 1.4) + .02 * Math.sin(x * 5.9 + t * 2));
        for (const b of bubbles)
            if (b.u > .5 && b.u < .92)
            {
                // a slow swell, then a quick burst: q squared puts the peak late (q about .7)
                const q = (b.u - .5) / .42, d = (x - b.x) / (b.r * 1.7), s = Math.sin(q * q * PI);
                h += b.r * 1.1 * s * Math.exp(-d * d);
            }
        for (const sp of hrPoolSplashes)   // a splash: two crests running out from where a player went in
        {
            const a = t - sp.t;
            // only this pool's splashes: a stacked level's two lanes have pools at the same x
            if (a < 0 || a > .7 || sp.l != l || sp.surface != base) continue;
            const fade = 1 - a / .7, w = .35 * sp.k;
            for (const side of [-1, 1])
            {
                const d = (x - sp.x - side * a * 3.5 * sp.k) / w;
                h += .55 * sp.k * fade * Math.exp(-d * d);
            }
            const d = (x - sp.x) / (.5 * sp.k);
            h -= .35 * sp.k * fade * Math.exp(-d * d);   // and a dip where they went under
        }
        return h;
    };
    const n = max(2, Math.ceil((r - l) / .2)), bl = cameraScale > 0 ? .5 / cameraScale : 0;
    // the outline runs along the floor from right to left, then back left to right along the churning surface. Both
    // reach half a device pixel past the pit (like hrInkRect), so the pool has no seam against the floor beside it
    const span = r - l + 2 * bl, pts = [vec2(r + bl, floor - bl), vec2(l - bl, floor - bl)];
    for (let i = 0; i <= n; i++) { const x = l - bl + span * i / n; pts.push(vec2(x, surf(x))); }
    drawPoly(pts, HR_INK);
    for (const b of bubbles)
    {
        if (b.u < .5 && HR_POOL_HOLES)   // rising: a hole that grows and wobbles on its way up
        {
            const p = b.u / .5, x = clamp(b.x + .08 * k * Math.sin(p * 9 + b.x), l + b.r, r - b.r);   // stays off the floor beside the pit
            drawCircle(vec2(x, max(base - .25 * k - (1 - p) * .7 * k - b.r * .6, floor + b.r)), 2 * b.r * (.4 + .6 * p), bg);   // stays inside a shallow pool
        }
        else if (b.u > .86 && b.u < .96)   // burst: two small blobs plop out sideways and sink back in
        {
            const p = (b.u - .86) / .1;
            for (const j of [-1, 1])
            {
                const vx = j * (.7 + hash(b.x, j) * .4), vy = 2.6, ft = p * .4;
                drawCircle(vec2(b.x + vx * ft * k, base + (vy * ft - 11 * ft * ft) * k + .1), .2 * k * (1 - p * .4), HR_INK);
            }
        }
    }
}

// moving solid: a faint dotted track for its middle, from where it starts to where it turns back
function hrDrawTrack(s)
{
    const hh = hrLevel.h / 2, top = min(s.home.top, hh), bottom = max(s.home.top - s.size.y, -hh - 1);
    const a = vec2(s.home.l + s.size.x / 2, (top + bottom) / 2), b = a.add(vec2(s.move.x, s.move.y));
    const n = Math.floor(a.distance(b) / .5), c = HR_INK.scale(1, .25);
    for (let i = 0; i <= n; i++) drawCircle(a.lerp(b, n ? i / n : 0), .16, c);
    drawCircle(a, .3, c); drawCircle(b, .3, c);
}

// icy floor: a white hatched stripe along the top
function hrDrawIce(s)
{
    const y = s.top - .2, h = .16, step = .45, lean = .16;
    for (let x = s.l + .12; x + .2 + lean < s.r; x += step)
        drawPoly([vec2(x, -h / 2), vec2(x + .2, -h / 2), vec2(x + .2 + lean, h / 2), vec2(x + lean, h / 2)],
            HR_WHITE, 0, HR_WHITE, vec2(0, y));
}

// sticky floor: a bumpy, rounded top edge
function hrDrawSticky(s)
{
    const n = max(2, Math.round((s.r - s.l) / .5)), step = (s.r - s.l) / n;
    for (let i = 0; i < n; i++)
        drawCircle(vec2(s.l + step * (i + .5), s.top), step * 1.1, HR_INK);
}

// breakable solid (Rocket): jagged cracks in the background color, a fixed pattern per solid. A crack runs
// from the top all the way down (to just past the screen's bottom for floors) every ~1.6 u across, with short
// side branches spread along it, so tall solids are cracked top to bottom
function hrDrawCracks(s)
{
    const bg = hrWorldBg(), bottom = max(s.bottom, -hrLevel.h / 2 - 1);
    const n = max(1, Math.round((s.r - s.l) / 1.6)), w = (s.r - s.l) / n;
    let seed = Math.abs(Math.round(s.home.l * 97 + s.home.top * 31)) + 1;   // home: a moving solid keeps its cracks
    const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    const cx = x => clamp(x, s.l + .12, s.r - .12);
    for (let i = 0; i < n; i++)
    {
        let p = vec2(s.l + w * (i + .3 + rnd() * .4), s.top), nextBranch = s.top - .4 - rnd() * .6;
        while (p.y > bottom)
        {
            const q = vec2(cx(p.x + (rnd() - .5) * .7), max(bottom, p.y - .3 - rnd() * .25));
            drawLine(p, q, .09, bg);
            if (q.y < nextBranch && q.y > bottom + .3)
            {
                const side = rnd() < .5 ? -1 : 1;
                drawLine(q, vec2(cx(q.x + side * (.3 + rnd() * .3)), q.y - .25 - rnd() * .2), .07, bg);
                nextBranch = q.y - .8 - rnd() * .8;
            }
            p = q;
        }
    }
}

// a breakable solid shatters: ink chunks fly out of its whole area
function hrBreakFx(s)
{
    const hh = hrLevel.h / 2, bottom = max(s.bottom, -hh - 1), top = min(s.top, hh + 1);
    const pos = vec2((s.l + s.r) / 2, (top + bottom) / 2), size = vec2(s.r - s.l, top - bottom);
    const n = min(80, size.x * size.y * 8), e = HR_INK.scale(1, 0);
    new ParticleEmitter(pos, 0, size, .05, n / .05, PI, undefined, HR_INK, HR_INK, e, e,
        .6, .35, .15, .12, .1, .92, .95, 0, PI, .1, .4);
    hrSfx.blockBreak.play(pos, .6, .6);
    addScreenShake(.15, .2);
}

// gate: dark bars with the background between, a dotted line to its button; button: a white target
// on a dark mount that becomes a white check mark once pressed
function hrDrawGate(g)
{
    const s = g.solid, b = g.button, top = min(s.top, hrLevel.h / 2 + 30);
    if (s.top - s.bottom > .05)
    {
        const h = top - s.bottom, n = max(2, Math.round((s.r - s.l) / .35));
        for (let i = 0; i < n; i++)
        {
            const x = s.l + (s.r - s.l) * (i + .5) / n;
            hrInkRect(x - .08, x + .08, s.bottom, s.bottom + h);
        }
        hrInkRect(s.l, s.r, s.bottom, s.bottom + .24);
        // dotted link from the button to the gate's foot
        const from = vec2(b.x, b.y), to = vec2((s.l + s.r) / 2, s.bottom + .3), d = to.distance(from);
        for (let t = .9; t < d - .3; t += .45)
            drawRect(from.lerp(to, t / d), vec2(.1), HR_INK.scale(1, .45));
    }
    drawRect(vec2(b.x, b.y), vec2(1.1), HR_INK);
    if (!g.pressed)
    {
        const pulse = 1 + .06 * Math.sin(time * 6);
        drawCircle(vec2(b.x, b.y), .8 * pulse, HR_WHITE);
        drawCircle(vec2(b.x, b.y), .5 * pulse, HR_INK);
        drawCircle(vec2(b.x, b.y), .24 * pulse, HR_WHITE);
    }
    else
    {
        drawLine(vec2(b.x - .3, b.y), vec2(b.x - .08, b.y - .24), .15, HR_WHITE);
        drawLine(vec2(b.x - .08, b.y - .24), vec2(b.x + .3, b.y + .26), .15, HR_WHITE);
    }
}

// grip walls: a comb face on both sides
function hrDrawComb(s)
{
    // a comb down each side face: short, flat-ended teeth with round tips, close together (no sharp spikes)
    // spread evenly over the face (about .24 u apart), so the end teeth sit inside it
    const out = .18, thick = .12, bottom = max(s.bottom, hrLevel.killY - 1), n = max(1, Math.round((s.top - bottom) / .24)), pitch = (s.top - bottom) / n;
    for (let i = 0; i < n; i++)
        for (const side of [-1, 1])
        {
            const y = s.top - pitch * (i + .5), x = side < 0 ? s.l : s.r, tip = x + side * (out - thick / 2);
            hrInkRect(min(x, tip), max(x, tip), y - thick / 2, y + thick / 2);
            drawCircle(vec2(tip, y), thick, HR_INK);
        }
}

// finish block (GDD §3.1): drawn exactly on its collider, checkered edge to edge inside a thin ink outline,
// and a small waving checkered flag on top. The flag is only a marker: touching the block is the finish
function hrDrawFinish(s)
{
    // clipped to the level box: a finish block running past a side wall stops at it
    const hw = hrLevel.w / 2, hh = hrLevel.h / 2, top = min(s.top, hh + 1), bottom = max(s.bottom, -hh - 1);
    const l = max(s.l, -hw), r = min(s.r, hw), w = r - l, h = top - bottom, pad = min(.07, h / 8, w / 8), cap = pad;
    hrInkRect(l, r, bottom, top);
    const iw = w - 2 * cap, ih = h - 2 * pad, rows = max(2, Math.round(ih / .22)), ch = ih / rows;
    const cols = max(2, Math.round(iw / ch)), cw = iw / cols;
    for (let i = 0; i < cols; i++)
    for (let j = 0; j < rows; j++)
        if ((i + j) % 2 == 0)
            drawRect(vec2(l + cap + cw * (i + .5), bottom + pad + ch * (j + .5)), vec2(cw, ch), HR_WHITE);
    if (s.top < hh - .01) hrDrawFinishFlag(s.flag.x + (s.l - s.home.l), s.top, s.flag.dir);   // a moving block takes its flag along
}

// the finish block's marker: a pole and a 4 x 3 checkered flag pointing dir (1 right, -1 left), waving more toward the free end
function hrDrawFinishFlag(x, y, dir = 1)
{
    const pole = 3, w = 1.6, fh = 1.08, cols = 4, rows = 3, cw = w / cols, ch = fh / rows;
    const corner = (cx, cy) => vec2(cx, cy + Math.sin(time * 4 - cx * 2) * .14 * cx / w);
    const cell = (x0, x1, y0, y1) => [corner(x0, y0), corner(x1, y0), corner(x1, y1), corner(x0, y1)];
    const pos = vec2(x + dir * .1, y + pole);
    hrInkRect(x - .1, x + .1, y, y + pole);
    for (let i = 0; i < cols; i++)
    for (let j = 0; j < rows; j++)
    {
        const c = (i + j) % 2 ? HR_INK : HR_WHITE;
        drawPoly(cell(i * cw, (i + 1) * cw, -j * ch, -(j + 1) * ch).map(v => vec2(v.x * dir, v.y)), c, 0, c, pos);
    }
}

// the player's drawn body: squash, landing squeeze and crouch, its feet kept on the ground
function hrPlayerBody(p)
{
    const land = hrLandSquash(p), sx = 1 + p.squash + land + p.crouch * .6 - p.pinch, sy = 1 - hrSquashY(p);
    return {pos: vec2(p.x, p.y - (1 - sy) * HR_PSIZE / 2), size: vec2(HR_PSIZE * sx, HR_PSIZE * sy), sy};
}

// part: 'all', or just 'eye' (redrawn over the striped overlap in Versus). No letter on the body: it read as the
// character's name, not as its key; the start prompt names the key instead
function hrDrawPlayer(p, part = 'all')
{
    const {pos, size} = hrPlayerBody(p);
    // lean: the top slides toward the facing side (+, a / when facing right) or away from it (-, a \) while the bottom stays planted
    const lean = p.lean * (p.dir || 1), hx = size.x / 2, hy = size.y / 2;
    // spin (a somersault, clockwise positive) turns the body and eye together around the center
    const spin = p.spin || 0, turn = v => spin ? v.rotate(spin) : v;
    const shear = y => vec2(lean * (y + hy) / size.y, y);   // offset of a point y above the center, following the lean
    const hat = hrPlayerHat(p);
    const drawHat = layer => hat && hrDrawHat(hat, pos, (x, y) => shear(hy + y * (y < 0 ? size.y : HR_PSIZE)).add(vec2(x * size.x * (p.dir || 1), 0)), HR_INK, HR_WHITE, time, spin, false, layer, p.dir || 1);
    if (part == 'all')
    {
        // short trail while airborne
        for (let i = 0; i < p.trail.length; i++)
        {
            const k = (i + 1) / (p.trail.length + 1);
            drawRect(p.trail[i], vec2(HR_PSIZE * k * .7), p.color.scale(1, k * .3));
        }
        if (lean) drawPoly([vec2(-hx, -hy), vec2(hx, -hy), vec2(hx + lean, hy), vec2(-hx + lean, hy)], p.color, 0, p.color, pos, spin);
        else drawRect(pos, size, p.color, spin);
        // the hat (src/hats.js) rides the top edge, faces the way the player does and follows the lean and the spin;
        // it keeps its height while the body squashes but takes its width, and what hangs below the top edge (the
        // helmet's sides) squashes with the body, so it never pokes out under it. What goes over the eye (the
        // helmet's bar) comes after the eye
        drawHat(0);
    }
    // the eye sits inside the top front corner and scales with the player (0.5 u at the 0.8 u default); it follows a forward lean only
    const k = HR_PSIZE / .8, d = .5 * k, m = .05 * k, ey = hy - m - d / 2 - p.eyeDrop * k;
    hrDrawEye(pos.add(turn((p.lean > 0 ? shear(ey) : vec2(0, ey)).add(vec2((HR_PSIZE / 2 - m - d / 2) * (p.dir || 1), 0)))), p.eye, d, hrBlinkOpen(p.blinkT) * (1 - p.squint));
    drawHat(1);
}

// start prompt over each player: "P1: Press A to run" (solo: "Press A to run"), until that player's first press (GDD §3.1)
function hrDrawStartPrompts()
{
    if (window.hrEditor?.active || hrScreen != 'playing') return;
    const world = HR_WORLDS[hrWorld], action = world.prompt || `Press # to ${world.verb}`, size = .55, hw = hrLevel.w / 2;
    const [a, b] = hrPlayers, stacked = b && Math.abs(a.x - b.x) < 3 && Math.abs(a.y - b.y) < 1;
    for (const p of hrPlayers)
    {
        if (p.intro <= 0) continue;
        const text = `${hrVersus ? p.name + ': ' : ''}${action.replace('#', p.letter)}`, half = text.length * size * .29;
        const x = clamp(p.x, -hw + half + .3, hw - half - .3), y = p.y + HR_PSIZE / 2 + .9 + (stacked && !p.index ? .8 : 0) + (hrPlayerHat(p) ? .7 * HR_PSIZE : 0);   // stacked: P1 on top; clear of a hat
        hrWorldText(text, vec2(x, y), size, HR_INK.scale(1, p.intro));
    }
}

// one dot of a Rocket or Grapple sight line, the i-th from the player: in the player's color with a thin white rim
// (so P2's red reads on coral), fading with distance; P1's dots are square, P2's round, so they differ by shape too
function hrDrawSightDot(p, q, i)
{
    const a = max(.15, .75 - i * .03), rim = HR_WHITE.scale(1, a), c = p.color.scale(1, a);
    if (p.index) { drawCircle(q, .19, rim); drawCircle(q, .13, c); }
    else { drawRect(q, vec2(.16), rim); drawRect(q, vec2(.11), c); }
}

// Versus: where the two bodies overlap, diagonal stripes in the back player's color, so you can tell two players
// are there even on the same spot. Drawing only (players pass through each other); lean and spin are ignored
function hrDrawOverlap(front, back)
{
    const a = hrPlayerBody(front), b = hrPlayerBody(back);
    const l = max(a.pos.x - a.size.x / 2, b.pos.x - b.size.x / 2), r = min(a.pos.x + a.size.x / 2, b.pos.x + b.size.x / 2);
    const bot = max(a.pos.y - a.size.y / 2, b.pos.y - b.size.y / 2), top = min(a.pos.y + a.size.y / 2, b.pos.y + b.size.y / 2);
    if (r - l < .02 || top - bot < .02) return false;
    const c0 = worldToScreen(vec2(l, top)), c1 = worldToScreen(vec2(r, bot));
    mainContext.save();
    mainContext.beginPath();
    mainContext.rect(c0.x, c0.y, c1.x - c0.x, c1.y - c0.y);
    mainContext.clip();
    const h = top - bot;
    for (let k = -h; k < r - l; k += .22)
        drawLine(vec2(l + k, bot), vec2(l + k + h, top), .1, back.color);
    mainContext.restore();
    return true;
}

// how open the eye is during a blink: 1 open, 0 shut; t is seconds into the blink, -1 when not blinking
const HR_BLINK_T = .16;
function hrBlinkOpen(t) { return t < 0 ? 1 : clamp(Math.abs(1 - 2 * t / HR_BLINK_T)); }

// one big googly eye, inside the top front corner, with a loose pupil and no outline
function hrDrawEye(center, eye, d = .5, open = 1)
{
    drawEllipse(center, vec2(d, d * max(open, .12)), HR_WHITE);
    if (open > .5)
        drawEllipse(center.add(vec2(eye.x, eye.y * open).scale(d / .5)), vec2(d * .42, d * .42 * open), HR_INK);
    else
        drawRect(center, vec2(d * .7, d * .1), HR_INK);   // shut: a thin ink lid line
}

function hrDrawGhost(pos)
{
    if (!pos) return;
    const c = HR_INK.scale(1, .4), s = HR_PSIZE, t = .07;
    drawRect(pos.add(vec2(0, (s - t) / 2)), vec2(s, t), c);
    drawRect(pos.add(vec2(0, -(s - t) / 2)), vec2(s, t), c);
    drawRect(pos.add(vec2((s - t) / 2, 0)), vec2(t, s - 2 * t), c);
    drawRect(pos.add(vec2(-(s - t) / 2, 0)), vec2(t, s - 2 * t), c);
}

// ink dust puff on landing
function hrDust(x, y)
{
    const c = HR_INK.scale(1, .7), e = HR_INK.scale(1, 0);
    new ParticleEmitter(vec2(x, y), 0, .6, .05, 30, PI, undefined, c, c, e, e,
        .35, .16, .04, .06, 0, .9, 1, .2, PI, .1, .3);
}

// black sparks and grit knocked off a wall the player bumps into; side is where the wall is (1 right, -1 left),
// so they spray back out of the wall face. More and faster sparks for a harder hit (k: 0 to 1)
function hrWallSparks(x, y, side, k = 1)
{
    // fully opaque the whole time: no fade between colors and fadeRate 0; they shrink away instead
    const c = HR_INK;
    new ParticleEmitter(vec2(x, y), side > 0 ? -PI / 2 : PI / 2, vec2(.05, HR_PSIZE * .6), .04, 200 + 300 * k, 1.2,
        undefined, c, c, c, c, .28, .1, .02, .08 + .1 * k, 0, .86, 1, 0, PI, 0, .5);
}

// white sparkle while sliding on ice
function hrSparkle(x, y)
{
    new ParticleEmitter(vec2(x, y), 0, .6, .05, 40, PI, undefined,
        HR_WHITE, HR_WHITE, HR_WHITE.scale(1, 0), HR_WHITE.scale(1, 0), .3, .14, .02, .02, 0, .9, 1, 0, PI, .1, .5);
}

// ice droplets: white beads flicked off the ice that arc and fall back onto it. Hand-rolled because the engine's
// particle gravity is the global one, which is zero here. Pooled, at most HR_DROPS_MAX alive
const HR_DROPS_MAX = 64, HR_DROP_GRAVITY = 35;
const hrDrops = [];
let hrDropsAlive = 0;
function hrDropAdd(x, y, vx, vy, color = HR_WHITE, size = rand(.07, .13), life = rand(.25, .45))
{
    if (hrDropsAlive >= HR_DROPS_MAX) return;
    const d = hrDrops[hrDropsAlive] || (hrDrops[hrDropsAlive] = {pos: vec2(), vel: vec2()});
    hrDropsAlive++;
    d.pos.set(x, y); d.vel.set(vx, vy);
    d.floor = y;
    d.t = 0; d.T = life; d.size = size; d.color = color;
}

// one droplet while running on ice: up and back from the foot, faster with k (0-1, share of ice speed)
function hrDroplet(x, y, dir, k) { hrDropAdd(x, y, -dir * rand(1, 2 + 3 * k), rand(2, 3.5 + 2 * k)); }

// a splash of droplets both ways on landing on ice
function hrSplash(x, y)
{
    for (let i = 6; i--;) hrDropAdd(x + rand(-.25, .25), y, rand(-4, 4), rand(2, 5));
}

function hrDropsStep()
{
    const dt = timeDelta;
    for (let i = 0; i < hrDropsAlive;)
    {
        const d = hrDrops[i];
        if ((d.t += dt) > d.T || d.pos.y < d.floor)   // gone when it lands back on the ice
        {
            // swap the dead one to the end of the live range so its object is reused
            hrDrops[i] = hrDrops[--hrDropsAlive];
            hrDrops[hrDropsAlive] = d;
            continue;
        }
        d.vel.y -= HR_DROP_GRAVITY * dt;
        d.pos.x += d.vel.x * dt; d.pos.y += d.vel.y * dt;
        i++;
    }
}

function hrDrawDrops()
{
    for (let i = 0; i < hrDropsAlive; i++)
    {
        // a bead stretched along its motion, shrinking and fading out
        const d = hrDrops[i], k = 1 - d.t / d.T, s = d.size * (.5 + .5 * k);
        drawEllipse(d.pos, vec2(s, s * 1.7), d.color.scale(1, min(1, k * 2)), d.vel.angle());
    }
}

function hrClearDrops() { hrDropsAlive = 0; hrPoolSplashes = []; hrPoolSteams = []; }

// rocket blast: a splash in the owner's color
function hrBlastFx(pos, color)
{
    new ParticleEmitter(pos, 0, .4, .1, 300, PI, undefined, color, color, color.scale(1, 0), color.scale(1, 0),
        .45, .22, .06, .3, 0, .9, 1, .1, PI, .1, .4);
}

// white confetti on finish
function hrConfetti(pos, color)
{
    new ParticleEmitter(pos, 0, 1, .25, 160, PI, undefined,
        HR_WHITE, color, HR_WHITE.scale(1, 0), color.scale(1, 0),
        1.1, .28, .12, .28, .15, .97, .95, .45, PI, .1, .5);
}
