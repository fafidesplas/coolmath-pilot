import './style.css';
import { Game, type GameListener } from './game/game';
import { GENRES, GENRE_ORDER } from './game/music';
import { PAD_COLORS, Stage } from './ui/stage';
import type { LayerId } from './game/types';

const CRITTERS: Record<LayerId, { name: string; role: string; key: string }> = {
  drums: { name: 'Bonk', role: 'Beat', key: '1' },
  bass: { name: 'Bubba', role: 'Bass', key: '2' },
  chords: { name: 'Keys', role: 'Chords', key: '3' },
  lead: { name: 'Pip', role: 'Melody', key: '4' },
};
const IDS: LayerId[] = ['drums', 'bass', 'chords', 'lead'];
const PAD_KEYS = ['z', 'x', 'c', 'v', 'b', 'n', 'm', ','];
const CROSS = '<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M2 2 8 8M8 2 2 8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';

const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;

document.querySelector<HTMLDivElement>('#app')!.innerHTML = `
  <div id="stage-wrap">
    <canvas id="stage"></canvas>
    <div id="hud">
      <div class="hud-row">
        <div id="song"><span id="song-name"></span><small id="tempo"></small></div>
        <div class="tools">
          <button id="undo" class="tool" title="Undo (U)">Undo</button>
          <button id="compare" class="tool" title="Compare with the mix before your last change (C)">Compare</button>
          <button id="pause" class="tool" title="Pause (P)">Pause</button>
          <button id="adv" class="tool" title="Advanced view (A)">More</button>
        </div>
      </div>
      <div id="beats" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
      <div id="status" role="status"></div>
    </div>
  </div>
  <div id="controls">
    <div id="critters"></div>
    <div id="jam" class="hidden">
      <div id="pads"></div>
      <button id="build">Hold to build up</button>
    </div>
    <div id="advanced" class="hidden">
      <div class="adv-row"><span>Whole band style</span><div id="styles"></div></div>
      <p class="adv-note">Layers: Beat, Bass, Chords, Melody. Changes are quantized to the next bar line. Jam pads play now, or snap to the nearest 16th if you are a little early. All chords are diatonic to A minor; pads use the minor pentatonic.</p>
      <p class="adv-note keys">Keys: 1-4 critter, Shift+1-4 remove, Z to , pads, hold Space build-up, U undo, C compare, P pause, A this view.</p>
    </div>
  </div>
  <div id="overlay">
    <div class="panel">
      <h1><span>Groove</span> <span>Critters</span></h1>
      <p class="tag">A band of critters plays with you.</p>
      <button id="play" class="big">Start your band</button>
    </div>
  </div>
`;

let stage: Stage;
const listener: GameListener = {
  onBeat: (beat) => {
    stage.onStep(beat * 4);
    beatEls.forEach((b, i) => b.classList.toggle('now', i === beat));
  },
  onHit: (layer, s) => {
    if (layer === 'fx') stage.bandReturns();
    else stage.onLayerHit(layer, s);
  },
  onApplied: () => {
    for (const id of IDS) {
      const c = cards[id].el;
      if (c.classList.contains('pending')) {
        c.classList.remove('landed');
        void c.offsetWidth;
        c.classList.add('landed');
      }
    }
  },
  onChange: () => refresh(),
};

const game = new Game(listener);
stage = new Stage($('#stage') as unknown as HTMLCanvasElement, game);
if (location.search.includes('test')) (window as unknown as { __game: Game }).__game = game;

// ───── critter cards: one main control each ─────
const crittersEl = $('#critters');
const cards = {} as Record<LayerId, { el: HTMLElement; main: HTMLButtonElement; state: HTMLElement; part: HTMLElement; style: HTMLButtonElement }>;
for (const id of IDS) {
  const ui = CRITTERS[id];
  const el = document.createElement('div');
  el.className = `critter c-${id}`;
  el.innerHTML = `
    <button class="main" aria-label="${ui.name}">
      <span class="face"></span>
      <span class="name">${ui.name}</span>
      <span class="role">${ui.role}</span>
      <span class="state"></span>
      <span class="part"></span>
      <span class="wait"><i></i><i></i><i></i><i></i></span>
    </button>
    <button class="remove" aria-label="Remove ${ui.name}" title="Remove (Shift+${ui.key})">${CROSS}</button>
    <button class="style chip"></button>`;
  crittersEl.appendChild(el);
  const main = el.querySelector<HTMLButtonElement>('.main')!;
  onTap(main, () => {
    pressFlash(el);
    game.tapCritter(id);
  });
  onTap(el.querySelector<HTMLButtonElement>('.remove')!, () => {
    pressFlash(el);
    game.removeCritter(id);
  });
  const style = el.querySelector<HTMLButtonElement>('.style')!;
  onTap(style, () => {
    pressFlash(el);
    game.cycleCritterStyle(id);
  });
  cards[id] = { el, main, state: el.querySelector('.state')!, part: el.querySelector('.part')!, style };
}

const stylesEl = $('#styles');
for (const g of GENRE_ORDER) {
  const b = document.createElement('button');
  b.className = 'chip';
  b.dataset.genre = g;
  b.textContent = GENRES[g].name;
  b.style.setProperty('--c', GENRES[g].color);
  onTap(b, () => game.setStyle(g));
  stylesEl.appendChild(b);
}

function pressFlash(el: HTMLElement): void {
  el.classList.remove('pressed');
  void el.offsetWidth;
  el.classList.add('pressed');
}

// ───── jam pads: immediate visual, sound now or on the nearest 16th ─────
const padsEl = $('#pads');
const padEls: HTMLButtonElement[] = [];
for (let i = 0; i < 8; i++) {
  const b = document.createElement('button');
  b.className = 'pad';
  b.style.setProperty('--c', PAD_COLORS[i]);
  b.setAttribute('aria-label', `Pad ${i + 1}`);
  b.innerHTML = `<kbd>${PAD_KEYS[i].toUpperCase()}</kbd>`;
  b.addEventListener('pointerdown', (ev) => {
    ev.preventDefault();
    padPress(i);
  });
  const up = () => b.classList.remove('down');
  b.addEventListener('pointerup', up);
  b.addEventListener('pointercancel', up);
  b.addEventListener('pointerleave', up);
  b.addEventListener('contextmenu', (ev) => ev.preventDefault());
  padsEl.appendChild(b);
  padEls.push(b);
}
function padPress(i: number): void {
  const b = padEls[i];
  b.classList.add('down');
  b.classList.remove('hit');
  void b.offsetWidth;
  b.classList.add('hit');
  stage.jamNote(i);
  game.padDown(i);
}

const buildBtn = $<HTMLButtonElement>('#build');
buildBtn.addEventListener('pointerdown', (ev) => {
  ev.preventDefault();
  buildBtn.setPointerCapture?.(ev.pointerId);
  game.buildDown();
});
for (const t of ['pointerup', 'pointercancel'] as const) buildBtn.addEventListener(t, () => game.buildUp());
buildBtn.addEventListener('contextmenu', (ev) => ev.preventDefault());

onTap($('#undo'), () => game.undo());
onTap($('#compare'), () => game.toggleCompare());
onTap($('#pause'), () => void game.setPaused(!game.paused));
let advanced = false;
let jamShown = false;
onTap($('#adv'), () => {
  advanced = !advanced;
  refresh();
});

// ───── start / audio unlock ─────
const overlay = $('#overlay');
async function begin(): Promise<void> {
  overlay.classList.add('hidden');
  await game.start();
  refresh();
}
onTap($('#play'), () => void begin());
for (const type of ['touchend', 'click', 'keydown'] as const) {
  window.addEventListener(type, () => {
    if (game.engine.started && !game.paused && game.engine.live.state !== 'running') void game.engine.live.resume();
  }, { passive: true });
}

// ───── keyboard ─────
const downKeys = new Set<string>();
window.addEventListener('keydown', (ev) => {
  if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
  const k = ev.key.toLowerCase();
  if (!game.running) {
    if (k === 'enter' || k === ' ') {
      ev.preventDefault();
      void begin();
    }
    return;
  }
  if (downKeys.has(ev.code)) return;
  downKeys.add(ev.code);
  const padIdx = PAD_KEYS.indexOf(k);
  if (padIdx >= 0 && jamShown) return padPress(padIdx);
  const digit = ev.code.startsWith('Digit') ? Number(ev.code.slice(5)) : 0;
  if (digit >= 1 && digit <= 4) {
    const id = IDS[digit - 1];
    pressFlash(cards[id].el);
    if (ev.shiftKey) game.removeCritter(id);
    else game.tapCritter(id);
  }
  if (k === ' ' && jamShown) {
    ev.preventDefault();
    game.buildDown();
  }
  if (k === 'u') game.undo();
  if (k === 'c') game.toggleCompare();
  if (k === 'p') void game.setPaused(!game.paused);
  if (k === 'a') {
    advanced = !advanced;
    refresh();
  }
});
window.addEventListener('keyup', (ev) => {
  downKeys.delete(ev.code);
  const k = ev.key.toLowerCase();
  const padIdx = PAD_KEYS.indexOf(k);
  if (padIdx >= 0) padEls[padIdx].classList.remove('down');
  if (k === ' ') game.buildUp();
});
window.addEventListener('blur', () => {
  downKeys.clear();
  padEls.forEach((p) => p.classList.remove('down'));
  game.buildUp();
});

// ───── render loop ─────
const beatEls = [...document.querySelectorAll<HTMLElement>('#beats i')];
function loop(): void {
  const dt = 1 / 60;
  game.frame();
  stage.render(dt);
  updateWaiting();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

/** Countdown dots on pending cards: beats left until the bar line. */
function updateWaiting(): void {
  if (!game.running || !game.hasPending) return;
  const { beats } = game.nextBarIn();
  for (const id of IDS) {
    if (!cards[id].el.classList.contains('pending')) continue;
    cards[id].el.querySelectorAll('.wait i').forEach((d, i) => d.classList.toggle('left', i < beats));
  }
  const b = game.band;
  if (b.buildRequested && b.phase === 'normal') buildBtn.dataset.beats = String(beats);
}

function refresh(): void {
  const a = game.arr;
  const p = game.playing;
  for (const id of IDS) {
    const c = cards[id];
    const g = GENRES[a[id].genre];
    const waiting = a[id].on !== p[id].on || a[id].part !== p[id].part || a[id].genre !== p[id].genre;
    c.el.classList.toggle('on', a[id].on);
    c.el.classList.toggle('pending', waiting && game.running);
    c.el.style.setProperty('--c', g.color);
    c.el.style.setProperty('--c2', g.color2);
    const count = game.partCount(id);
    c.state.textContent = waiting ? (a[id].on ? (p[id].on ? 'Switching' : 'Joining') : 'Leaving') : a[id].on ? (count > 1 ? 'Tap to change' : 'Playing') : 'Tap to add';
    c.part.textContent = a[id].on ? `${game.partName(id)} ${(a[id].part % count) + 1}/${count}` : '';
    c.style.textContent = g.name;
  }
  // Offer the two critters that are not playing yet, one tap each.
  const offered = IDS.filter((id) => !a[id].on);
  for (const id of IDS) cards[id].el.classList.toggle('offered', offered.includes(id) && game.running);

  $('#song-name').textContent = game.running ? game.songName : '';
  $('#tempo').textContent = game.running ? `${GENRES[p.drums.genre].bpm} BPM` : '';

  const status = $('#status');
  const b = game.band;
  let msg = '';
  if (game.paused) msg = 'Paused';
  else if (game.comparing) msg = 'Hearing the mix before your last change';
  else if (b.phase === 'build') msg = b.releaseRequested ? 'The band comes back on the next bar' : 'Building up. Let go to bring the band back';
  else if (b.buildRequested) msg = 'Build-up starts on the next bar';
  else if (game.hasPending) msg = 'Your change enters on the next bar';
  else if (game.running && offered.length === 2 && game.history.length === 0) msg = 'Who joins next? Tap Keys or Pip to hear them in the band';
  status.textContent = msg;
  status.classList.toggle('show', msg !== '');

  ($('#undo') as HTMLButtonElement).disabled = game.history.length === 0;
  ($('#compare') as HTMLButtonElement).disabled = game.history.length === 0;
  $('#compare').classList.toggle('active', game.comparing);
  $('#pause').textContent = game.paused ? 'Play' : 'Pause';
  $('#adv').classList.toggle('active', advanced);

  if (game.activeCount >= 3 || advanced) jamShown = true;
  $('#jam').classList.toggle('hidden', !jamShown || !game.running);
  $('#advanced').classList.toggle('hidden', !advanced);
  document.body.classList.toggle('advanced', advanced);
  stylesEl.querySelectorAll<HTMLElement>('.chip').forEach((el) => el.classList.toggle('active', IDS.every((id) => a[id].genre === el.dataset.genre)));

  buildBtn.classList.toggle('armed', b.buildRequested && b.phase === 'normal');
  buildBtn.classList.toggle('building', b.phase === 'build');
  buildBtn.textContent = b.phase === 'build' ? 'Let go: band returns' : b.buildRequested ? 'Build-up next bar' : 'Hold to build up';
  document.body.classList.toggle('building', b.phase === 'build');
}
refresh();

function onTap(el: HTMLElement, fn: () => void): void {
  // pointerdown answers immediately on touch and mouse. click is only used
  // for keyboard activation (detail 0): after a touch, the browser's late
  // click can land on whatever is now under the finger (e.g. the card
  // under a remove button that just disappeared).
  el.addEventListener('pointerdown', (ev) => {
    if (ev.button !== 0) return;
    ev.preventDefault();
    fn();
  });
  el.addEventListener('click', (ev) => {
    if (ev.detail === 0) fn();
  });
}
