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
    p.squash = p.crouch = p.pinch = p.lean = p.squint = p.eyeDrop = 0;
    p.look = undefined;
    p.landT = -1;
    p.idleT = 0;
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
    time:   .8,    // how long a sink lasts before going back to the start (s); never before all of the player is under
    drift:  4,     // the slow speed the thick ink settles a fall to (u/s)
    max:    3,     // the longest sink, a safety net if something never gets all the way under (s)
};

// a player's center went under a pool's surface: splash, let go of whatever the mode holds, start sinking
function hrStartSink(p, pit)
{
    hrSfx.splash.play();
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
    if (under && p.sinkT >= HR_SINK.time || p.sinkT >= max(HR_SINK.max, HR_SINK.time)) hrRespawn(p, input.down);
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
function hrPlayerStep(p, input)
{
    if (p.sinkT >= 0) hrSinkStep(p, input);
    else if (!p.finished)
    {
        hrMode().step(p, input);

        // GDD §3.1: falling sends you back to the start with zero speed, the timer keeps running
        // landing in a pit's pool first sinks you out of sight (hrSinkStep), then sends you back
        // (a pool takes you falling in or walking in on the floor under it)
        const pit = !hrMode().drawPlayer && hrPitAt(p.x, p.y);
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
    if (!p.grounded && !p.cling && !p.finished && !(p.sinkT >= 0)) p.trail.push(vec2(p.x, p.y));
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
