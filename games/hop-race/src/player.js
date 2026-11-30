/*
    HOP RACE - shared player state and rules for every mode (GDD §3.1):
    start point, kill line, finish, trail and the loose googly-eye pupil.
*/

'use strict';

let hrPlayers = [];

// landing squeeze: flattens on impact, springs back past square into a small stretch, then settles
const HR_LAND_T = .36;
function hrLandSquash(p)
{
    if (p.landT < 0) return 0;
    const k = p.landT / HR_LAND_T, hold = .35;   // first 35 %: hold flat and ease back up
    return p.land * (k < hold ? 1 - (k / hold) ** 2 : -.25 * Math.sin(PI * (k - hold) / (1 - hold)));
}

// total vertical squash (0 square, + flatter, - taller)
function hrSquashY(p) { return min(.6, p.squash + hrLandSquash(p) + p.crouch); }

// idle glance: after 5 s standing still the pupil darts left and right, holds, then rests in the middle
const HR_IDLE_T = 5;
const HR_GLANCES = [[-1, .7], [1, .7], [-1, .35], [1, .35], [0, 1.4]];   // [screen side, seconds held]
function hrGlance(t)
{
    t %= HR_GLANCES.reduce((sum, g) => sum + g[1], 0);
    for (const [side, hold] of HR_GLANCES)
        if ((t -= hold) < 0) return side;
    return 0;
}

function hrMakePlayer(index)
{
    // letter is the player's key; name is how screens call the player. intro is the start prompt's strength (GDD §3.1)
    const p = {index, letter: index ? 'L' : 'A', name: index ? 'P2' : 'P1', intro: 1, introFade: false,
        color: index ? HR_RED : HR_BLUE,
        x: 0, y: 0, vx: 0, vy: 0, down: false, squash: 0, crouch: 0, pinch: 0, lean: 0, squint: 0, eyeDrop: 0, land: 0, landT: -1, idleT: 0, trail: [],
        eye: {x: 0, y: 0, vx: 0, vy: 0},   // pupil offset from the eye center, on a spring
        falls: 0, sinkT: -1, finished: false, blinkIn: rand(1, 4), blinkT: -1};
    p.pupilKick = (vx, vy) => { p.eye.vx += vx * 8; p.eye.vy += vy * 8; };
    return p;
}

function hrMode() { return HR_MODES[HR_WORLDS[hrWorld].id]; }

function hrResetPlayer(p)
{
    // on a mirrored (Versus) level P2 starts on the mirror side, facing the other way; on a stacked one, one floor down
    const mirrored = hrLevel.mirror && p.index == 1;
    p.x = mirrored ? -hrLevel.start.x : hrLevel.start.x;
    p.y = hrLevel.start.y - hrLaneDrop(p) + HR_PSIZE / 2;
    p.vx = p.vy = 0;
    p.down = false;
    p.sinkT = -1;   // seconds spent sinking in a pit's pool, -1 when not in one
    p.steamed = false;   // steam already rose for this fall into a pool (hrPoolSteam)
    p.pour = null;  // coming back from a pit as liquid (hrStartPour)
    p.squash = p.crouch = p.pinch = p.lean = p.squint = p.eyeDrop = 0;
    p.look = undefined;
    p.landT = -1;
    p.idleT = 0;
    p.wallWas = p.wallNow = 0;   // wall contact this step and the one before (hrWallHit)
    p.trail = [];
    p.eye.x = p.eye.y = p.eye.vx = p.eye.vy = 0;
    hrMode().reset(p);
    if (mirrored) p.dir = -(p.dir || 1);
}

// back to the start with zero speed (also used by modes with their own ways to lose, like Phase)
function hrRespawn(p, down)
{
    hrSfx.fall.play();
    p.falls++;
    hrResetPlayer(p);
    p.down = down;   // a held button must be released and pressed again
    hrEmit('fall', p);
}

// sinking in a pit's pool; tune live in the debug panel (type "debug"), Pits section; "Copy values" gives this block back
const HR_SINK = {
    time:   .6,    // how long a sink lasts before going back to the start (s); never before all of the player is under
    drift:  9,     // the slow speed the thick ink settles a fall to (u/s)
    max:    1.5,   // the longest sink, a safety net if something never gets all the way under (s)
    pourFall: .15, // back at the start, melted: how long the liquid takes to fall from above onto the start (s)
    pourFlow: .15, // how long it keeps pouring after it lands (s)
    pourSet:  .4,  // how long the puddle takes to wobble up into a square, jello-like (s)
};

// a player's center went under a pool's surface: splash, let go of whatever the mode holds, start sinking
function hrStartSink(p, pit)
{
    hrPoolSplash(p.x, pit, -p.vy);
    p.sinkT = 0;
    p.sinkPit = pit;
    p.vy = max(p.vy, -7);
    p.hook = p.pin = null; p.armW = 0;   // Grapple's hook and Climb's suction cup let go
    p.cool = 1;   // Rocket and Grapple hide the sight line while cooling down; hrResetPlayer clears it
}

// how far above the player's center anything of them is drawn now: the body, or the mode's arm or launcher at
// its current angle (so an arm pointing straight up has to sink out of sight too)
function hrSinkReach(p) { return max(HR_PSIZE * .6, hrMode().reach?.(p) ?? 0); }

// sinking: thick ink slows the fall to a slow drift down; after HR_SINK.time, once all of the player, arm
// included, is under even the lowest dip of the churning surface, back to the start
function hrSinkStep(p, input)
{
    const dt = timeDelta, pit = p.sinkPit;
    p.vx *= .8;
    p.vy += (-HR_SINK.drift - p.vy) * .12;
    p.x += p.vx * dt; p.y += p.vy * dt;
    // no walls while sinking, so stay inside the pit's width instead of drifting into the floor beside it
    const half = HR_PSIZE / 2;
    p.x = pit.r - pit.l > 2 * half ? clamp(p.x, pit.l + half, pit.r - half) : (pit.l + pit.r) / 2;
    p.sinkT += dt;
    const under = p.y + hrSinkReach(p) < pit.surface - .45 * pit.k;   // .45: the deepest wave dip
    if (under && p.sinkT >= HR_SINK.time || p.sinkT >= max(HR_SINK.max, HR_SINK.time))
    {
        hrRespawn(p, input.down);
        hrStartPour(p);
    }
}

// PROTOTYPE (2026-11-30): melted in a pit, the player comes back as liquid poured from above onto the start, which
// puddles and wobbles up into the square (players are jello). It pours from off the top of the screen, or out of the
// underside of whatever hangs over the start (a ceiling, a stacked level's band). Nothing moves the player meanwhile
function hrStartPour(p)
{
    const half = HR_PSIZE / 2, floor = p.y - half, x = p.x;
    const over = hrLevel.solids.filter(s => s.bottom > floor + .01 && s.l < x + .3 && s.r > x - .3).map(s => s.bottom);
    const top = min(cameraPos.y + mainCanvasSize.y / 2 / cameraScale + 1, ...over);
    p.pour = {t: 0, x, floor, top, landed: false, set: false};
}

// the pour's timeline: the head falls (pourFall), the stream keeps coming (pourFlow), its tail falls like the head
// did, then the puddle sets (pourSet)
function hrPourTimes()
{
    const fall = HR_SINK.pourFall, setAt = fall * 2 + HR_SINK.pourFlow;
    return {fall, flowEnd: fall + HR_SINK.pourFlow, setAt, end: setAt + HR_SINK.pourSet};
}

function hrPourStep(p, input)
{
    const P = p.pour, T = hrPourTimes();
    P.t += timeDelta;
    p.down = input.down;   // a press while pouring doesn't count: a held button must be released and pressed again
    if (!P.landed && P.t >= T.fall)
    {
        P.landed = true;
        hrSfx.goo.play(vec2(P.x, P.floor), .8, 1.3);
        for (let i = 8; i--;) hrDropAdd(P.x + rand(-.2, .2), P.floor + .05, rand(-5, 5), rand(3, 7), p.color, rand(.12, .22), rand(.3, .45));
    }
    else if (P.landed && P.t < T.setAt && rand() < .3)   // the stream splatters as it lands
        hrDropAdd(P.x + rand(-.15, .15), P.floor + .05, rand(-3.5, 3.5), rand(2, 5), p.color, rand(.08, .16), rand(.2, .35));
    if (!P.set && P.t >= T.setAt)
    {
        P.set = true;
        hrSfx.land.play(vec2(P.x, P.floor), .7, 1.6);
    }
    if (P.t >= T.end) p.pour = null;
}

// the pour, drawn in the player's color: the falling stream, the puddle and the puddle setting into the square
function hrDrawPour(p)
{
    const P = p.pour, T = hrPourTimes(), t = P.t, S = HR_PSIZE, d = P.top - P.floor;
    const g = 2 * d / (T.fall * T.fall), w = S * .3, c = p.color;
    // the stream: from its tail (the top until the pour stops, then falling like the head did) down to its head
    const head = max(P.floor, P.top - g * t * t / 2);
    const tail = t < T.flowEnd ? P.top : P.top - g * (t - T.flowEnd) ** 2 / 2;
    if (tail > P.floor)
    {
        // width eases in and out over the pour: each slice keeps the width it left the top with (when: tau, from
        // how far it has fallen), so the stream starts thin, swells as the swell falls, and ends on a thin tail
        const ease = u => { u = clamp(u); return u * u * (3 - 2 * u); };
        const width = tau => { const u = clamp(tau / T.flowEnd); return w * lerp(.25, 1, min(ease(u / .4), ease((1 - u) / .4))); };
        const widthAt = y => width(t - Math.sqrt(max(0, 2 * (P.top - y) / g)));
        const lo = max(head, P.floor), n = 24, left = [], right = [];
        for (let i = 0; i <= n; i++)
        {
            const y = lo + (tail - lo) * i / n, hw = widthAt(y) / 2;
            left.push(vec2(P.x - hw, y)); right.push(vec2(P.x + hw, y));
        }
        drawPoly([...left, ...right.reverse()], c);
        if (t >= T.flowEnd) drawCircle(vec2(P.x, tail), widthAt(tail), c);   // a rounded end on the falling tail
        // lumps sliding down it, so it reads as pouring
        for (let y = tail - ((t * 18) % 1.1); y > max(head, P.floor + w * .7); y -= 1.1)
            drawCircle(vec2(P.x + .03 * Math.sin(y * 3), y), widthAt(y) * 1.35, c);
        drawCircle(vec2(P.x, max(head, P.floor + w * .8)), w * 1.6 * max(.5, width(0) / w), c);   // the head, never below the floor
        if (t < T.flowEnd && P.top < cameraPos.y + mainCanvasSize.y / 2 / cameraScale)   // dripping out of a ceiling
            drawEllipse(vec2(P.x, P.top), vec2(width(t) * 2.2, width(t) * 1.4), c);
    }
    if (!P.landed) return;

    // the puddle: a dome that spreads as it fills (v, 0-1 of the liquid in), wobbling while the stream hits it;
    // then it springs up into the square, overshooting like jello (k), its corners sharpening (e)
    const v = clamp((t - T.fall) / (T.setAt - T.fall)), s = clamp((t - T.setAt) / HR_SINK.pourSet);
    const a0 = S * (.3 + .6 * Math.sqrt(v)), b0 = S * (.08 + .3 * v) * (1 + (s ? 0 : .12 * Math.sin(t * 40)));
    const k = s ? 1 - Math.exp(-5 * s) * Math.cos(3.2 * PI * s) : 0;
    const a = lerp(a0, S / 2, k), b = lerp(b0, S, k), e = lerp(.7, .02, clamp(s * 1.6));
    const pts = [];
    for (let i = 0; i <= 32; i++)
    {
        const th = PI * i / 32, cs = Math.cos(th), sn = i % 32 ? Math.sin(th) : 0;   // sin(PI) isn't quite 0, and 1e-16 ** .02 is .47
        pts.push(vec2(P.x + a * Math.sign(cs) * Math.abs(cs) ** e, P.floor + b * sn ** e));
    }
    drawPoly(pts, c);
    // the eye opens once it has nearly set, in the top front corner like hrDrawPlayer's
    const open = clamp((s - .35) / .3);
    if (open > 0)
    {
        const kk = S / .8, dd = .5 * kk, m = .05 * kk;
        hrDrawEye(vec2(P.x + (a - m - dd / 2) * (p.dir || 1), P.floor + b - m - dd / 2), p.eye, dd * (.6 + .4 * open), open);
    }
}

// draw a sinking player cut off where they would show over the floor beside the pit (a sideways arm sinking
// into it) and at the pool's bottom (so on a stacked level's thin lane band they never show in the lane below).
// The clip is three side-by-side screen rects: left of the pit above the left floor's top, the pit's width down
// to the pool's bottom, right of the pit above the right floor's top
function hrDrawSinking(p, draw)
{
    if (!(p.sinkT >= 0)) return draw();
    const pit = p.sinkPit, W = drawContext.canvas.width, sy = y => clamp(worldToScreen(vec2(0, y)).y, 0, drawContext.canvas.height);
    const l = worldToScreen(vec2(pit.l, 0)).x, r = worldToScreen(vec2(pit.r, 0)).x;
    drawContext.save();
    drawContext.beginPath();
    if (pit.topL < Infinity) drawContext.rect(0, 0, max(0, l), sy(pit.topL));
    drawContext.rect(l, 0, r - l, sy(pit.y - pit.deep));
    if (pit.topR < Infinity) drawContext.rect(r, 0, max(0, W - r), sy(pit.topR));
    drawContext.clip();
    draw();
    drawContext.restore();
}

// one fixed step for one player; input is {down, pressed, released}
// a player bumps into a wall moving at speed (u/s) with the wall on side (1 right, -1 left): a thunk and black
// sparks at the wall face. Like Unity's OnCollisionEnter it fires only on the first step of a contact, so a
// player held against a wall (reeling a hook into it, pushed by a blast) doesn't fire it every frame
function hrWallHit(p, side, speed)
{
    const was = p.wallWas;
    p.wallNow = side;
    if (was == side || speed < 1.5) return;
    const k = clamp((speed - 1.5) / 12, 0, 1);
    hrSfx.wallThunk.play(undefined, .6 + .4 * k, 1 - .15 * k);
    hrWallSparks(p.x + side * HR_PSIZE / 2, p.y, side, k);
}

function hrPlayerStep(p, input)
{
    p.wallWas = p.wallNow;   // wall contact last step (hrWallHit)
    p.wallNow = 0;
    if (p.pour) hrPourStep(p, input);
    else if (p.sinkT >= 0) hrSinkStep(p, input);
    else if (!p.finished)
    {
        hrMode().step(p, input);

        // GDD §3.1: falling sends you back to the start with zero speed, the timer keeps running
        // landing in a pit's pool first sinks you out of sight (hrSinkStep), then sends you back
        // (a pool takes you falling in or walking in on the floor under it)
        const pit = !hrMode().drawPlayer && hrPitAt(p.x, p.y);
        // steam the instant the bottom of the square touches the pool, before the center goes under and the sink starts
        const touch = !p.steamed && !hrMode().drawPlayer && hrPitAt(p.x, p.y - HR_PSIZE / 2);
        if (touch) { p.steamed = true; hrPoolSteam(p.x, touch); hrSfx.splash.play(); hrSfx.sizzle.play(); }
        if (pit) hrStartSink(p, pit);
        else if (p.y < hrKillY(p)) hrRespawn(p, input.down);
        else if (hrMode().finished ? hrMode().finished(p) : hrTouchingFinish(p.x, p.y))
        {
            p.finished = true;
            p.down = false;
            hrEmit('finish', p);
        }
    }
    p.squash *= .85;
    if (p.landT >= 0 && (p.landT += timeDelta) > HR_LAND_T) p.landT = -1;
    if (p.finished && p.spin) p.spin *= .7;   // a somersault cut off by the finish settles upright
    if (!p.down && (!p.running || p.finished)) { p.crouch *= .7; p.pinch *= .7; p.lean *= .7; p.squint *= .7; p.eyeDrop *= .7; }

    // trail while airborne
    if (!p.grounded && !p.cling && !p.finished && !(p.sinkT >= 0) && !p.pour) p.trail.push(vec2(p.x, p.y));
    else if (p.trail.length) p.trail.shift();
    if (p.trail.length > 8) p.trail.shift();

    // blink every 2.5-5 s, now and then twice in a row
    if ((p.blinkIn -= timeDelta) <= 0)
    {
        p.blinkT = 0;
        p.blinkIn = rand() < .2 ? .3 : rand(2.5, 5);
    }
    if (p.blinkT >= 0 && (p.blinkT += timeDelta) > HR_BLINK_T) p.blinkT = -1;

    const still = (p.grounded || p.cling) && !p.down && !p.finished && !p.vx && !p.vy;
    p.idleT = still ? p.idleT + timeDelta : 0;

    // pupil: lags behind motion and swings back, which carries most of the character
    const e = p.eye, dt = timeDelta;
    let tx = clamp(-p.vx * .006, -.12, .12) + (p.dir || 1) * .04;
    let ty = clamp(-p.vy * .006, -.12, .12) - (p.down ? .03 : 0);
    if (p.down && p.look) { tx = p.look.x * .13; ty = p.look.y * .13; }   // a mode can aim the eye while you hold
    if (p.idleT > HR_IDLE_T)
    {
        const side = hrGlance(p.idleT - HR_IDLE_T);
        if (side) { tx = side * .13; ty = -.03; }   // a little low, which reads as shifty
    }
    e.vx += ((tx - e.x) * 260 - e.vx * 9) * dt;
    e.vy += ((ty - e.y) * 260 - e.vy * 9) * dt;
    e.x += e.vx * dt; e.y += e.vy * dt;
    const r = Math.hypot(e.x, e.y), maxR = .13;
    if (r > maxR) { e.x *= maxR / r; e.y *= maxR / r; }
}

// distance used by the stuck nudge (GDD §3.1)
function hrFlagDistance(p) { return hrFinishDistance(p.x, p.y); }
