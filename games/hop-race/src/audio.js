/*
    HOP RACE - sound effects and music (GDD §10).

    Every sound is a slot in HR_SOUNDS. A slot plays its audio file once the file has loaded; until then,
    or when there is no file or it fails to load, it plays its ZzFX synth sound (SoundGenerator), so the
    game never goes silent while the audio packs come in.

    To add a sound from a pack:
      1. Put the mp3 in assets/sfx/ (music in assets/music/). File names must be unique across both
         folders, because the release build puts every data file in one folder.
      2. Type its name in the slot's `file`.
      3. Run `npm run build` when shipping: tools/sync-audio.mjs adds the files to build.json first.

    Slot fields:
      file        '' plays the synth; 'jump.mp3' plays that file; ['a.mp3', 'b.mp3'] picks one at random
                  each time; false is silent (for a pack sound that already covers a second slot)
      volume      volume trim for the file (default 1); pack sounds are rarely at matching loudness
      pitch       pitch trim for the file (default 1)
      fixedPitch  true: the file ignores the pitch the game asks for (by default it follows it, so the
                  charge ticks still rise and hard wall hits still sound lower)
      synth       SoundGenerator parameters for the fallback sound

    Console helpers: hrAudioReport() lists which slots have a file and which still use the synth.
    Add ?synth to the URL to hear the synth sounds only, for comparing.
    Browsers do not load audio files from file://, so there you hear the synth; serve the folder over HTTP.

    The engine creates the AudioContext and resumes it on the first click or key press.
*/

'use strict';

const HR_SFX_DIR = 'assets/sfx/', HR_MUSIC_DIR = 'assets/music/';

const HR_SOUNDS = {
    // ── player ──
    // ticks while charging, the game raises the pitch with power (Leap, Phase)
    charge:     {file: '', synth: {frequency: 200, release: .03, volume: .15}},
    // a jump on release (Hop, Leap); Leap lowers the pitch for stronger jumps
    jump:       {file: '', synth: {frequency: 300, release: .12, slide: .3, volume: .5}},
    // landing on a floor (every world)
    land:       {file: '', synth: {frequency: 120, release: .06, slide: -.2, volume: .4}},
    // a low, dull thunk when a player bumps into a wall; harder hits play it louder and lower
    wallThunk:  {file: '', synth: {frequency: 70, attack: .005, release: .1, slide: -.5, noise: .4, volume: .6}},
    // landing on a sticky (goo) floor
    goo:        {file: '', synth: {frequency: 140, release: .2, slide: -.6, tremolo: .5, repeatTime: .05, volume: .4}},
    // a small wet "splish" the instant a player touches a pit's pool (plays together with sizzle)
    splash:     {file: '', synth: {frequency: 400, release: .12, slide: -2.2, noise: 4, volume: .35}},
    // a steam burn, "tssss", about half a second, with the splash
    sizzle:     {file: '', synth: {frequency: 1800, shape: 4, filter: 3000, attack: .01, decay: .1, sustainVolume: .6, sustain: .15, release: .45, volume: .35}},
    // back to the start after sinking in a pit or falling off the level
    fall:       {file: '', synth: {frequency: 400, release: .4, slide: -.8, volume: .4}},
    // reaching the flag
    finish:     {file: '', synth: {frequency: 600, release: .5, pitchJump: 400, pitchJumpTime: .1, repeatTime: .12, volume: .5}},

    // ── worlds ──
    // Rocket: firing a rocket
    rocketFire: {file: '', synth: {frequency: 500, release: .12, slide: -.4, noise: 3, volume: .3}},
    // Rocket: the blast
    rocketBoom: {file: '', synth: {frequency: 90, release: .35, slide: -.3, noise: 12, bitCrush: .2, volume: .5}},
    // Grapple: firing the hook
    hookFire:   {file: '', synth: {frequency: 500, release: .12, slide: -.4, noise: 3, volume: .3}},
    // Grapple: the hook sticks to a solid
    hookStick:  {file: '', synth: {frequency: 900, release: .03, volume: .25}},
    // Climb: the arm's head strikes a surface hard
    armStrike:  {file: '', synth: {frequency: 900, release: .03, volume: .25}},
    // Climb: the head sticks as a suction cup (the game plays it low, a "thwop")
    cupStick:   {file: '', synth: {frequency: 900, release: .03, volume: .25}},
    // a breakable block breaks
    blockBreak: {file: '', synth: {frequency: 90, release: .35, slide: -.3, noise: 12, bitCrush: .2, volume: .5}},
    // a gate button is pressed (a click and a chime, together)
    gatePress:  {file: '', synth: {frequency: 900, release: .03, volume: .25}},
    gateChime:  {file: '', synth: {frequency: 700, release: .25, slide: .4, volume: .4}},
    // Phase (rejected world, still in the code): each press
    melt:       {file: '', synth: {frequency: 220, release: .25, slide: -.5, noise: 1, volume: .4}},
    evaporate:  {file: '', synth: {frequency: 500, attack: .05, release: .3, slide: .4, noise: 8, volume: .25}},
    freeze:     {file: '', synth: {frequency: 1400, release: .05, slide: -.2, volume: .35}},

    // ── race and rewards ──
    // Versus countdown: the "3", "2", "1" beeps, then "GO"
    countdown:  {file: '', synth: {frequency: 330, release: .15, volume: .35}},
    countGo:    {file: '', synth: {frequency: 660, release: .3, volume: .4}},
    // a new best time (results screen)
    newBest:    {file: '', synth: {frequency: 520, release: .4, pitchJump: 260, pitchJumpTime: .08, repeatTime: .16, volume: .45}},
    // coins pop in: the medal's coins on the results screen, coins from a reward ad
    coin:       {file: '', synth: {frequency: 700, release: .25, slide: .4, volume: .4}},

    // ── menus ──
    // pressing any button
    uiClick:    {file: '', synth: {frequency: 900, release: .03, volume: .25}},
    // moving the store's cursor with the keys
    uiMove:     {file: '', synth: {frequency: 900, release: .03, volume: .25}},
};

// Music: loops on every screen while the Music setting is on (off by default). A list picks one track
// at random each load. There is no synth music: with no file, the Music setting does nothing.
const HR_MUSIC = {file: '', volume: .5};

let hrSfx = {};
const hrSynthOnly = /[?&]synth\b/.test(location.search);
let hrMusicTracks = [], hrMusic;

class HrSfxSlot
{
    constructor(name, def)
    {
        this.name = name;
        this.def = def;
        this.synth = def.synth && new SoundGenerator(def.synth);
        this.files = hrSynthOnly ? [] : hrFileList(def.file).map(f => hrLoadSound(HR_SFX_DIR, f));
    }

    // same arguments as Sound.play: world position (for panning and range), volume and pitch scales
    play(pos, volume = 1, pitch = 1)
    {
        if (!hrSave.settings.sfx || this.def.file === false && !hrSynthOnly) return;
        const ready = this.files.filter(s => s.isLoaded());
        if (!ready.length) return this.synth?.play(pos, volume, pitch);
        const d = this.def;
        return ready[randInt(ready.length)].play(pos, volume * (d.volume ?? 1), (d.fixedPitch ? 1 : pitch) * (d.pitch ?? 1));
    }
}

function hrFileList(file) { return [file].flat().filter(f => typeof f == 'string' && f); }

// Load an audio file in the background. The dev page reads it from its folder; the release build has
// it flattened next to index.html, so each tries the other path if the first fails.
function hrLoadSound(dir, file, onload)
{
    const sound = new Sound();
    sound.onloadCallback = onload;
    sound.file = file;
    const flat = file.split('/').pop(), urls = typeof debug != 'undefined' && debug ? [dir + file, flat] : [flat, dir + file];
    (async () =>
    {
        for (const url of urls)
            try { await sound.loadSound(url); return; } catch (e) {}
        sound.failed = true;
        console.warn(`Hop Race audio: could not load ${dir + file}, playing the synth sound instead` +
            (location.protocol == 'file:' ? ' (browsers block audio files on file://, serve the folder over HTTP)' : ''));
    })();
    return sound;
}

function hrAudioInit()
{
    hrSfx = {};
    for (const name in HR_SOUNDS) hrSfx[name] = new HrSfxSlot(name, HR_SOUNDS[name]);
    hrMusicTracks = hrSynthOnly ? [] : hrFileList(HR_MUSIC.file).map(f => hrLoadSound(HR_MUSIC_DIR, f, hrMusicSync));
    document.addEventListener('visibilitychange', hrMusicSync);
    hrApplySound();
}

// The engine's sound switch stays on while either setting is on; HrSfxSlot.play checks the Sound setting
// itself so the music can play with sound effects off.
function hrApplySound()
{
    setSoundEnable(!!(hrSave.settings.sfx || hrSave.settings.music));
    hrMusicSync();
}

// Start, pause or resume the music to match the Music setting, ads (cmg.js) and a hidden tab
function hrMusicSync()
{
    const want = hrSave.settings.music && !(typeof hrCmgInAd != 'undefined' && hrCmgInAd) && !document.hidden;
    if (!want)
        return hrMusic?.isPlaying() && hrMusic.pause();
    if (hrMusic)
        return hrMusic.isPaused() && hrMusic.resume();
    const ready = hrMusicTracks.filter(s => s.isLoaded());
    if (ready.length) hrMusic = ready[randInt(ready.length)].playMusic(HR_MUSIC.volume ?? 1);
}

// Console: which slots play a file and which still use the synth
function hrAudioReport()
{
    const status = (def, files) =>
        def.file === false ? 'silent' :
        !files.length ? (hrSynthOnly && hrFileList(def.file).length ? 'synth (?synth)' : 'synth (no file yet)') :
        files.some(s => s.isLoaded()) ? 'file' :
        files.every(s => s.failed) ? 'synth (file failed to load)' : 'synth (file loading)';
    const rows = {};
    for (const name in hrSfx)
    {
        const slot = hrSfx[name];
        rows[name] = {file: hrFileList(slot.def.file).join(', '), plays: status(slot.def, slot.files)};
    }
    rows.music = {file: hrFileList(HR_MUSIC.file).join(', '),
        plays: !hrMusicTracks.length ? 'nothing (no file yet)' : status(HR_MUSIC, hrMusicTracks).replace(/^synth.*\((.*)\)$/, 'nothing ($1)')};
    console.table(rows);
}
