/*
    HOP RACE - engine setup, the play state machine and the window.game testing hook.
    Screens: title | levels | settings | store | playing | paused | complete | round | match
*/

'use strict';

let hrWorld = 0, hrLevelIndex = 0, hrVersus = false;
let hrRun = null;      // solo attempt: timer, ghost, nudge, tutorial prompt
let hrMatch = null;    // versus match: wins, round time
let hrCountdown = 0, hrCountBeep = 0;   // 3-2-1-GO before a versus round, or a solo level of a mode with countdown: true
let hrResult = null;   // last solo finish, shown on the level complete screen
let hrFinishT = -1;    // real seconds since the finish line, -1 while racing
const hrTutorialSent = {};
let hrEditDef = null;  // the level open in the level editor (tools/editor.js, debug only), played in place of the list

function hrLevelDef() { return hrEditDef || hrLevelsOf(hrWorld)[hrLevelIndex]; }
function hrIsTutorial() { return !hrVersus && hrLevelDef().id == 'hop-01'; }

// load a level and (re)start it; keepMatch keeps the versus score between rounds
function hrStartLevel(world, index, versus = hrVersus, keepMatch = false)
{
    const newLevel = world != hrWorld || index != hrLevelIndex || versus != hrVersus || !hrRun;
    hrWorld = world; hrLevelIndex = index; hrVersus = versus;
    const def = hrLevelDef();
    hrSaveLast(def.id);
    hrLoadLevel(def);
    hrMode().clear?.();
    hrCameraReset();
    clearParticles();
    hrClearDrops();
    hrPlayers = versus ? [hrMakePlayer(0), hrMakePlayer(1)] : [hrMakePlayer(0)];
    hrPlayers.forEach(hrResetPlayer);
    hrRun = {started: false, frames: 0, best: 1e9, stuckT: 0, nudge: false,
        prompt: def.prompt ? 1 : 0,   // usually level 1 only; a level can carry its own (Grapple 2)
        promptFade: false, hintT: index == 0 ? 0 : 3,
        promptSeen: hrRun && !newLevel ? hrRun.promptSeen : false};
    if (hrRun.promptSeen) hrRun.prompt = 0;
    if (!versus && hrRun.prompt) hrPlayers[0].intro = 0;   // a solo tutorial level has its own prompt
    hrFinishT = -1;
    if (versus)
    {
        if (!keepMatch)
        {
            hrMatch = {wins: [0, 0], rounds: 0, played: []};
            hrGaDesign(`mode:${HR_WORLDS[world].id}:versus`);
        }
        const id = hrLevelsOf(world, true)[index].id;
        if (!hrMatch.played.includes(id)) hrMatch.played.push(id);
        hrMatch.frames = 0;
        hrMatch.winner = -1;
        hrMatch.tie = false;
    }
    else
    {
        hrMatch = null;
        hrGhostLoad(def.id);
        if (hrEditDef) { hrGhostPlay = null; hrGhostBuiltInMs = 0; }   // an edited level may not match the saved ghost
        hrGaDesign(`mode:${HR_WORLDS[world].id}:solo`);
    }
    hrCountdown = versus || hrMode().countdown ? 2.4 : 0;
    hrCountBeep = 4;
    hrCmgLevelStart(world, index, !newLevel);
    hrGo('playing');
}

// versus: the next round's level, from a random world, then a random level in it (owner, 2026-11-29: rounds mix worlds).
// A round never stays in the world just played while another world has Versus levels, and worlds and levels not played
// yet this match come first. Returns {world, index}; with no match running (Play 2P, Rematch), any world.
function hrNextVersusLevel()
{
    if (hrEditDef || hrMatch?.tie) return {world: hrWorld, index: hrLevelIndex};   // the editor's level stays put, and a tie is played again
    const played = hrMatch ? hrMatch.played : [], here = hrMatch ? hrWorld : -1;
    const fresh = w => hrLevelsOf(w, true).map((l, i) => i).filter(i => !played.includes(hrLevelsOf(w, true)[i].id));
    const worlds = HR_WORLDS.map((w, i) => i).filter(w => hrLevelsOf(w, true).length);
    if (!worlds.length) return {world: 0, index: 0};
    const away = worlds.filter(w => w != here), from = away.length ? away : worlds;
    const freshWorlds = from.filter(w => fresh(w).length);
    const world = (freshWorlds.length ? freshWorlds : from)[randInt((freshWorlds.length ? freshWorlds : from).length)];
    let levels = fresh(world);
    if (!levels.length)   // every level of the world was played: start it over, without the level just played
    {
        levels = hrLevelsOf(world, true).map((l, i) => i);
        if (levels.length > 1 && world == here) levels = levels.filter(i => i != hrLevelIndex);
    }
    return {world, index: levels[randInt(levels.length)]};
}

// solo: an attempt that sent Start and did not finish counts as a Fail when it is left
function hrLeaveAttempt()
{
    if (hrVersus || !hrRun || !hrRun.started || hrFinishT >= 0) return;
    hrGaProgress('Fail', hrWorld, hrLevelIndex, hrRunMs());
    hrGaDesign(`player:respawn:${HR_WORLDS[hrWorld].id}`, hrPlayers[0].falls);
    hrRun.started = false;
}

function hrRestart()
{
    hrGaDesign('ui:restart');
    if (hrVersus)
    {
        // restart the round without a point
        hrStartLevel(hrWorld, hrLevelIndex, true, true);
        return;
    }
    hrLeaveAttempt();
    hrStartLevel(hrWorld, hrLevelIndex, false);
}

function hrRunMs() { return Math.round(hrRun.frames * 1000 / frameRate); }

// gameplay events from modes and player rules
function hrEmit(type, p)
{
    const tut = hrIsTutorial();
    if (type == 'hold' && tut) hrTutorial('step01');
    if (type == 'jump' || type == 'fire')
    {
        if (tut) hrTutorial('step02');
        if (hrRun.prompt) hrRun.promptFade = true;   // the prompt fades after the first successful action
        hrRun.promptSeen = true;
    }
    if (type == 'land' && tut) hrTutorial('step03');
    if (type == 'finish') hrVersus ? hrMatch.finishers?.push(p) : hrSoloFinish(p);
}

function hrTutorial(step, value)
{
    if (hrTutorialSent[step]) return;
    hrTutorialSent[step] = true;
    hrGaDesign('tutorial:' + step, value);
}

function hrFinishFx(p)
{
    hrSfx.finish.play();
    hrConfetti(vec2(p.x, p.y), p.color);
    addScreenShake(.15, .25);
    hrPulse = 1;
    hrFinishT = 0;
    p.squash = -.35;   // stretch pop on the finish
    p.pupilKick(0, .3);
}

function hrSoloFinish(p)
{
    if (window.hrEditor?.testing) return hrEditor.finished(p, hrRunMs());   // a test run saves nothing
    const def = hrLevelDef(), ms = hrRunMs();
    const prev = hrSaveLevel(def.id);
    const best = hrSaveResult(def.id, ms);
    if (best) hrGhostSave(def.id);
    // medals (src/medals.js): this run's, the level's, and the coins a first-time medal pays, on top of the
    // coins every finish pays
    const award = hrMedalAward(def.id);
    hrFinishPay();
    hrResult = {ms, best: best && prev.bestMs > 0, bestMs: best ? ms : prev.bestMs, prevMs: prev.bestMs, fanfare: false,
        runMedal: hrMedalFor(def.id, ms), medal: award.medal, coins: award.coins + HR_FINISH_COINS, medalSfx: false};
    hrGaProgress('Complete', hrWorld, hrLevelIndex, ms);
    if (award.coins)
    {
        hrGaDesign('medal:' + HR_MEDALS[award.medal].id, hrCmgLevel(hrWorld, hrLevelIndex));
        hrGaDesign('store:earn:medal', award.coins);
    }
    hrGaDesign(`player:respawn:${HR_WORLDS[hrWorld].id}`, p.falls);
    if (hrIsTutorial()) hrTutorial('done', ms);
    hrRun.started = false;
    hrFinishFx(p);
}

// the first player to finish wins the round
function hrRoundWon(p)
{
    const m = hrMatch;
    if (window.hrEditor?.testing) return hrEditor.finished(p, Math.round(m.frames * 1000 / frameRate));
    m.winner = p.index;
    m.wins[p.index]++;
    m.rounds++;
    hrGaDesign('versus:round:p' + (p.index + 1), Math.round(m.frames * 1000 / frameRate));
    if (m.wins[p.index] >= 3) hrGaDesign('versus:match:p' + (p.index + 1), m.rounds);
    hrFinishPay();   // a finished round pays like a solo finish
    hrFinishFx(p);
}

// both finished on the same frame: no point, and the round is played again on the same level
function hrRoundTie()
{
    const m = hrMatch;
    if (window.hrEditor?.testing) return hrEditor.finished(hrPlayers[0], Math.round(m.frames * 1000 / frameRate));
    m.tie = true;
    hrGaDesign('versus:round:tie', Math.round(m.frames * 1000 / frameRate));
    hrFinishFx(hrPlayers[0]);
    hrConfetti(vec2(hrPlayers[1].x, hrPlayers[1].y), hrPlayers[1].color);
}

///////////////////////////////////////////////////////////////////////////////

function gameInit()
{
    hrSaveLoad();
    hrAudioInit();
    hrInputInit();
    // A is a hop and confirm key; LittleJS would also send it as ArrowLeft, which moved the results
    // screen's focus from Next to Retry on the same press
    setInputWASDEmulateDirection(false);
    hrCmgInit();
    hrLoadLevel(hrLevelsOf(0)[0]);   // backdrop for the title screen
    hrGo('title');
    document.addEventListener('visibilitychange', () =>
    {
        if (document.hidden && hrScreen == 'playing') hrGo('paused');
    });
}

function gameUpdate()
{
    if (hrSplashActive()) { hrPointerQueue = []; return; }   // the splash is not clickable
    if (hrCmgFakeAdUpdate()) { hrPointerQueue = []; return; }   // the stand-in ad off Coolmath (src/cmg.js)
    if (window.hrEditor?.update()) return;   // the level editor has the frame
    hrInputBegin();
    hrUiAdvance(timeDelta);
    if (hrPulse > 0) hrPulse = max(0, hrPulse - timeDelta * 2);

    if (hrIsPortrait())
    {
        hrInputEnd(false, hrVersus);
        return;   // the game waits behind the rotate screen
    }
    hrUiUpdate();
    const racing = hrScreen == 'playing' && hrFinishT < 0 && !(hrCountdown > 0);
    hrInputEnd(racing, hrVersus);
    hrUiContinue();

    if (hrScreen == 'playing')
    {
        hrDropsStep();
        hrGatesUpdate();
        hrMode().update?.();
        hrPlayUpdate(racing);
    }
}

function hrPlayUpdate(racing)
{
    if (hrFinishT >= 0)
    {
        hrMoversStep();
        hrPlayers.forEach(p => hrPlayerStep(p, {down: false, pressed: false, released: false}));
        hrFinishT += timeDelta;
        if (hrFinishT > .5)
        {
            if (!hrVersus) hrGo('complete');
            else hrGo(!hrMatch.tie && hrMatch.wins[hrMatch.winner] >= 3 ? 'match' : 'round');
        }
        return;
    }

    if (hrCountdown > 0)
    {
        // 3-2-1-GO: input is ignored until GO
        hrCountdown -= timeDelta;
        const n = Math.ceil(hrCountdown / .8);
        if (n < hrCountBeep) { hrCountBeep = n; (n > 0 ? hrSfx.countdown : hrSfx.countGo).play(); }
        hrPlayers.forEach(p => hrPlayerStep(p, {down: false, pressed: false, released: false}));
        return;
    }

    if (hrRun.prompt && hrRun.promptFade) hrRun.prompt = max(0, hrRun.prompt - timeDelta * 2);
    // each start prompt fades on its player's first press
    for (const p of hrPlayers)
    {
        if (hrButtons[p.index]?.pressed) p.introFade = true;
        if (p.introFade) p.intro = max(0, p.intro - timeDelta * 3);
    }
    hrRun.hintT += timeDelta;

    if (hrVersus)
    {
        hrMatch.frames++;
        const done = hrMatch.finishers = [];   // who touches a finish block this frame
        hrMoversStep();
        hrPlayers.forEach(p => hrPlayerStep(p, hrButtons[p.index]));
        if (done.length == 1) hrRoundWon(done[0]);
        else if (done.length > 1) hrRoundTie();
        return;
    }

    const p = hrPlayers[0], input = hrButtons[0];
    if (!hrRun.started && (input.pressed || hrMode().countdown))
    {
        // the timer (and ghost) start at the first input, so reading the level is free (or at GO after a countdown)
        hrRun.started = true;
        hrGaProgress('Start', hrWorld, hrLevelIndex);
    }
    if (hrRun.started) hrMoversStep();   // moving solids wait for the first input, like the timer
    hrPlayerStep(p, input);
    if (!hrRun.started || hrFinishT >= 0) return;
    hrGhostRecord(p, hrRun.frames);
    hrRun.frames++;

    // stuck nudge: 8 s without getting closer to the finish
    const d = hrFlagDistance(p);
    if (d < hrRun.best - .05) { hrRun.best = d; hrRun.stuckT = 0; hrRun.nudge = false; }
    else if ((hrRun.stuckT += timeDelta) > 8 && !hrRun.nudge)
    {
        hrRun.nudge = true;
        hrGaDesign('ui:nudge');
    }
}

function gameUpdatePost()
{
    hrCameraFit();
}

function gameRender()
{
    hrDrawBackground();
    if (!hrInWorld()) return;
    hrDrawLevel();
    hrMode().drawWorld?.();
    if (!hrVersus && hrRun && hrSave.settings.ghost)
        hrDrawGhost(hrGhostPos(hrRun.started || hrFinishT >= 0 ? hrRun.frames : 0));
    hrPlayers.forEach(p => p.pour || hrDrawSinking(p, () => hrMode().draw(p)));   // no launcher or arm while pouring back in
    // P2 is drawn behind P1; where they overlap (they pass through each other) the overlap is striped in P2's color,
    // then both eyes go back on top
    for (let i = hrPlayers.length; i--;)
        hrPlayers[i].pour ? hrDrawPour(hrPlayers[i])
            : hrDrawSinking(hrPlayers[i], () => hrMode().drawPlayer ? hrMode().drawPlayer(hrPlayers[i]) : hrDrawPlayer(hrPlayers[i]));
    if (hrPlayers.length > 1 && !hrMode().drawPlayer && !hrPlayers.some(p => p.pour) && hrDrawOverlap(hrPlayers[0], hrPlayers[1]))
    {
        hrDrawPlayer(hrPlayers[1], 'eye');
        hrDrawPlayer(hrPlayers[0], 'eye');
    }
    hrDrawPits();   // over the players, so whoever falls in sinks out of sight; a pool under an overhang merges into it
    hrDrawDrops();
    hrDrawStartPrompts();
    hrDrawPrompt();
    window.hrEditor?.render();
}

function gameRenderPost() { hrUiRender(); hrCmgFakeAdRender(); hrSplashRender(); }

///////////////////////////////////////////////////////////////////////////////
// testing hook (STANDARDS.md): read-only state plus helpers; win() is debug only

window.game = {
    get screen() { return hrIsPortrait() ? 'rotate' : hrScreen; },
    get level() { return hrInWorld() ? hrLevelDef().id : null; },
    get mode() { return HR_WORLDS[hrWorld].id; },
    get versus() { return hrVersus; },
    get score() { return hrVersus ? (hrMatch ? hrMatch.wins.slice() : null) : (hrResult ? hrResult.ms : null); },
    start(levelId = 'hop-01', versus = false)
    {
        const f = hrFindLevel(levelId);
        if (!f || (versus && !f.versus)) return false;   // Versus plays only Versus levels
        hrStartLevel(f.world, f.index, f.versus || versus);
        return true;
    },
    restart() { if (hrInWorld()) hrRestart(); },
    win()
    {
        if (hrScreen != 'playing' || hrFinishT >= 0) return;
        const p = hrPlayers[0];
        if (!hrVersus && !hrRun.started) { hrRun.started = true; hrGaProgress('Start', hrWorld, hrLevelIndex); }
        const f = hrLevel.finishes[0];
        p.x = (f.l + f.r) / 2; p.y = f.top + HR_PSIZE / 2;
        p.vx = p.vy = 0; p.grounded = true;
        hrMode().warp?.(p);
    },
};
if (!debug) delete window.game.win;   // the release engine has debug off: no instant win in shipped builds

setDebugWatermark(false);
hrCanvasSetup();
engineInit(gameInit, gameUpdate, gameUpdatePost, gameRender, gameRenderPost);
