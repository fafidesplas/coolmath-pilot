/*
    HOP RACE - Coolmath Games integration ("Game Instructions CMG", updated 2026-06-18).
    - Game events (display ad refresh): postMessage to the parent page on the first Play,
      on every level start and on every replay of the same level.
    - Midroll ads: cmgAdBreak() from cmg-ads.js (loaded at the end of index.html). Coolmath decides
      whether an ad really shows; the game only pauses inside the adBreakStart / adBreakComplete events.
    - Rewarded ads: cmgRewardAds() takes no callback and cmg-ads.js (v2.6.4) has no "reward earned" signal:
      watched, skipped, no ad and ad-free subscribers all end with adBreakComplete. So the reward is given
      on the adBreakComplete that ends a reward request.
    - The Coolmath splash screen on load, not clickable (input is ignored until it is gone).
    Offline, from file:// or outside the Coolmath iframe, the SDK is missing and every call does nothing.
    - Off coolmathgames.com (the OhMyGame preview, a local server, file://) the game never calls the SDK, even
      though index.html loads it: real ads there could leave a plain black screen that only a reload cleared.
      Midrolls do nothing, and a rewarded ad is a 2 s stand-in card ("Ad plays here") that then pays its reward.
*/

'use strict';

let hrCmgPlayed = false;    // the 'start' event for level 0 (the Play button) is sent once per session
let hrCmgInAd = false;      // true between adBreakStart and adBreakComplete
let hrCmgReward = null;     // the reward to give when the requested rewarded ad ends
let hrCmgFakeAdT = -1;      // timeReal when the stand-in rewarded ad started (off Coolmath), -1 when none
const HR_CMG_LIVE = /(^|\.)coolmathgames\.com$/i.test(location.hostname);   // real ads only on Coolmath
const HR_CMG_FAKE_AD_T = 2;  // seconds the stand-in ad lasts

function hrCmgPost(evt, lvl)
{
    if (hrEditDef) return;   // level editor test runs are not real play
    try { window.parent.postMessage({cm_game_event: true, cm_game_evt: evt, cm_game_lvl: lvl}, '*'); }
    catch {}
}

// one number per level across worlds: World 1 is 1-10, World 2 is 11-20, ...
function hrCmgLevel(world, index) { return (hrWorldNumber(world) - 1) * HR_LEVELS_PER_WORLD + index + 1; }

// called by hrStartLevel; replay = the same level again (Retry, restart, a Versus tie)
function hrCmgLevelStart(world, index, replay)
{
    if (!hrCmgPlayed) { hrCmgPlayed = true; hrCmgPost('start', 0); }
    hrCmgPost(replay ? 'replay' : 'start', hrCmgLevel(world, index));
}

// midroll: ask for an ad break; the game goes on, and pauses only if an ad really starts
function hrCmgAdBreak()
{
    if (hrEditDef || !HR_CMG_LIVE || typeof cmgAdBreak != 'function') return;
    try { cmgAdBreak(); } catch {}
}

// rewarded ads: on Coolmath only offered when the SDK is there; elsewhere the stand-in ad is always there
function hrCmgCanReward() { return (!HR_CMG_LIVE || typeof cmgRewardAds == 'function') && !hrEditDef && !hrCmgReward; }

function hrCmgRewardAd(onReward)
{
    if (!hrCmgCanReward()) return;
    hrCmgReward = onReward;   // set first: for a subscriber, adBreakComplete fires inside the call
    if (!HR_CMG_LIVE) { hrCmgFakeAdT = timeReal; return; }
    try { cmgRewardAds(); } catch { hrCmgReward = null; }
}

// the stand-in rewarded ad off Coolmath: true while it shows (it takes the frame, so input waits); at the end it pays
function hrCmgFakeAdUpdate()
{
    if (hrCmgFakeAdT < 0) return false;
    if (timeReal - hrCmgFakeAdT < HR_CMG_FAKE_AD_T) return true;
    hrCmgFakeAdT = -1;
    const reward = hrCmgReward;
    hrCmgReward = null;
    reward?.();
    return false;
}

// an ink card over the whole game with a bar that fills, so it reads as an ad break and not as a hang
function hrCmgFakeAdRender()
{
    if (hrCmgFakeAdT < 0) return;
    const W = mainCanvasSize.x, H = mainCanvasSize.y, u = hrUnit(), k = clamp((timeReal - hrCmgFakeAdT) / HR_CMG_FAKE_AD_T);
    hrRect(W / 2, H / 2, W, H, HR_INK);
    hrText('Ad plays here', W / 2, H * .42, 54 * u, HR_YELLOW, 'center', HR_INK);
    hrText('A real ad plays only on Coolmath', W / 2, H * .52, 24 * u, HR_YELLOW.scale(1, .6), 'center', HR_INK);
    const bw = 360 * u, bh = 12 * u;
    hrRect(W / 2, H * .62, bw, bh, HR_YELLOW.scale(1, .25));
    hrRect(W / 2 - bw / 2 + bw * k / 2, H * .62, bw * k, bh, HR_YELLOW);
}

function hrCmgInit()
{
    document.addEventListener('adBreakStart', () =>
    {
        hrCmgInAd = true;
        setPaused(true);          // gameUpdate and all engine objects stop; the frame stays drawn
        setSoundEnable(false);
        hrMusicSync();            // pause the music; hrApplySound resumes it
    });
    document.addEventListener('adBreakComplete', () =>
    {
        hrCmgInAd = false;
        hrPointerQueue = [];      // clicks on the ad never reach the game
        // the ad's frame keeps the keyboard after it closes, so the keys would do nothing until a click: take it back
        if (document.activeElement && document.activeElement != document.body) document.activeElement.blur();
        window.focus();
        setPaused(false);
        hrApplySound();           // back to the player's sound setting
        const reward = hrCmgReward;
        hrCmgReward = null;
        reward?.();
    });
    hrSplashInit();
}

///////////////////////////////////////////////////////////////////////////////
// splash: Coolmath's 800x600 image fitted to the window on its own background, then a fade to the title

const HR_CMG_SPLASH = {fadeIn: .25, hold: 2, fadeOut: .35, bg: '#242424', maxWait: 3};
const hrCmgSplash = {img: null, t0: -1, done: false, fallback: false};

function hrSplashInit()
{
    // the level editor (?edit=...) and ?nosplash skip it
    if (/[?&](edit|nosplash)\b/.test(location.search)) return hrCmgSplash.done = true;
    const img = hrCmgSplash.img = new Image();
    img.onload = () => hrCmgSplash.t0 = timeReal;
    // the dev page loads it from assets/; the release build flattens data files next to index.html
    img.onerror = () => hrCmgSplash.fallback ? hrCmgSplash.done = true : (hrCmgSplash.fallback = true, img.src = 'cmg-splash.png');
    img.src = 'assets/cmg-splash.png';
}

function hrSplashActive()
{
    const s = hrCmgSplash;
    if (s.done) return false;
    if (s.t0 < 0 && timeReal > HR_CMG_SPLASH.maxWait) s.done = true;   // never stuck behind an image that won't load
    else if (s.t0 >= 0 && timeReal - s.t0 > HR_CMG_SPLASH.fadeIn + HR_CMG_SPLASH.hold + HR_CMG_SPLASH.fadeOut) s.done = true;
    return !s.done;
}

function hrSplashRender()
{
    if (!hrSplashActive()) return;
    const S = HR_CMG_SPLASH, W = mainCanvasSize.x, H = mainCanvasSize.y, ctx = mainContext;
    const t = hrCmgSplash.t0 < 0 ? 0 : timeReal - hrCmgSplash.t0;
    const out = clamp((S.fadeIn + S.hold + S.fadeOut - t) / S.fadeOut);   // the whole splash fades to the title
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = out;
    ctx.fillStyle = S.bg;
    ctx.fillRect(0, 0, W, H);
    if (hrCmgSplash.t0 >= 0)
    {
        const s = min(W / 800, H / 600);
        ctx.globalAlpha = out * clamp(t / S.fadeIn);
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(hrCmgSplash.img, (W - 800 * s) / 2, (H - 600 * s) / 2, 800 * s, 600 * s);
    }
    ctx.restore();
}
