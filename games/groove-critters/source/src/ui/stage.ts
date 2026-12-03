import { GENRES } from '../game/music';
import type { Game } from '../game/game';
import type { HatStyle, LayerId } from '../game/types';

interface Critter {
  layer: LayerId;
  name: string;
  pulse: number;
  bob: number;
  x: number;
  y: number;
  size: number;
}

interface Particle {
  x: number; y: number; vx: number; vy: number;
  life: number; max: number; color: string;
  kind: 'note' | 'confetti' | 'spark' | 'text' | 'zzz';
  text?: string; size: number; rot: number; vr: number;
}

export const PAD_COLORS = ['#ff4d6d', '#ff8c42', '#ffd23f', '#7bd389', '#3ec1d3', '#5c7cfa', '#b45cff', '#ff5ccf'];

/** Canvas "stage": the band of critters, lights, crowd and particles. */
export class Stage {
  private ctx: CanvasRenderingContext2D;
  private w = 0;
  private h = 0;
  private dpr = 1;
  private critters: Critter[] = [
    { layer: 'drums', name: 'Bonk', pulse: 0, bob: 0, x: 0, y: 0, size: 0 },
    { layer: 'bass', name: 'Bubba', pulse: 0, bob: 0, x: 0, y: 0, size: 0 },
    { layer: 'chords', name: 'Keys', pulse: 0, bob: 0, x: 0, y: 0, size: 0 },
    { layer: 'lead', name: 'Pip', pulse: 0, bob: 0, x: 0, y: 0, size: 0 },
  ];
  private particles: Particle[] = [];
  private beat = 0; // 0..1 decays after each beat
  private flash = 0;
  private shake = 0;
  private t = 0;
  private bars: Uint8Array<ArrayBuffer> = new Uint8Array(new ArrayBuffer(64));

  constructor(private canvas: HTMLCanvasElement, private game: Game) {
    this.ctx = canvas.getContext('2d')!;
    const ro = new ResizeObserver(() => this.resize());
    ro.observe(canvas);
    this.resize();
  }

  private resize(): void {
    const r = this.canvas.getBoundingClientRect();
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.w = Math.max(1, r.width);
    this.h = Math.max(1, r.height);
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
    const n = this.critters.length;
    const size = Math.min(this.w / (n + 1.2), this.h * 0.32);
    this.critters.forEach((c, i) => {
      c.size = size;
      c.x = (this.w / (n + 1)) * (i + 1);
      c.y = this.h * 0.66;
    });
  }

  // ───── reactions ─────

  onStep(step: number): void {
    if (step % 4 === 0) this.beat = 1;
  }

  onLayerHit(layer: LayerId, strength: number): void {
    const c = this.critters.find((k) => k.layer === layer)!;
    c.pulse = Math.max(c.pulse, strength);
  }

  /** Immediate visual reply to a pad press (before the sound, by design). */
  jamNote(pad: number): void {
    const x = this.w * (0.12 + (pad / 7) * 0.76);
    const y = this.h * 0.92;
    const color = PAD_COLORS[pad];
    this.particles.push({
      x, y, vx: (Math.random() - 0.5) * 40, vy: -140 - Math.random() * 60, life: 1.1, max: 1.1,
      color, kind: 'note', size: 20, rot: 0, vr: (Math.random() - 0.5) * 2,
    });
    for (let i = 0; i < 5; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 60 + Math.random() * 160;
      this.particles.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60, life: 0.6, max: 0.6,
        color, kind: 'spark', size: 3 + Math.random() * 3, rot: 0, vr: 0,
      });
    }
  }

  confetti(amount: number): void {
    for (let i = 0; i < amount; i++) {
      this.particles.push({
        x: Math.random() * this.w, y: -10 - Math.random() * 60,
        vx: (Math.random() - 0.5) * 80, vy: 60 + Math.random() * 140, life: 3, max: 3,
        color: PAD_COLORS[i % PAD_COLORS.length], kind: 'confetti', size: 6 + Math.random() * 5,
        rot: Math.random() * 6, vr: (Math.random() - 0.5) * 10,
      });
    }
  }

  /** The band comes back after a build-up. */
  bandReturns(): void {
    this.flash = 0.5;
    this.shake = 0.5;
    this.confetti(60);
  }

  // ───── render ─────

  render(dt: number): void {
    const g = this.game;
    const { ctx, w, h } = this;
    this.t += dt;
    this.beat = Math.max(0, this.beat - dt * 3);
    this.flash = Math.max(0, this.flash - dt * 1.5);
    const building = g.band.phase === 'build';
    this.shake = Math.max(0, this.shake - dt * 1.5);
    if (building) this.shake = Math.max(this.shake, 0.12);

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.save();
    if (this.shake > 0) {
      const s = this.shake * 8;
      ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
    }

    const dg = GENRES[g.playing.drums.genre];
    const lg = GENRES[g.playing.lead.genre];
    const on = (['drums', 'bass', 'chords', 'lead'] as const).filter((id) => g.playing[id].on).length;
    const hype = on / 4;

    // Background gradient
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, shade(dg.color2, -0.75));
    bg.addColorStop(0.7, shade(lg.color, -0.82));
    bg.addColorStop(1, '#07060f');
    ctx.fillStyle = bg;
    ctx.fillRect(-20, -20, w + 40, h + 40);

    // Spotlights
    const beams = 2 + on;
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < beams; i++) {
      const sx = (w / (beams + 1)) * (i + 1);
      const ang = Math.sin(this.t * (0.6 + i * 0.13) + i) * 0.5;
      const color = i % 2 ? dg.color : lg.color2;
      ctx.save();
      ctx.translate(sx, -10);
      ctx.rotate(ang);
      const grd = ctx.createLinearGradient(0, 0, 0, h);
      grd.addColorStop(0, hexA(color, 0.18 + this.beat * 0.15 * hype));
      grd.addColorStop(1, hexA(color, 0));
      ctx.fillStyle = grd;
      ctx.beginPath();
      ctx.moveTo(-6, 0);
      ctx.lineTo(6, 0);
      ctx.lineTo(w * 0.18, h * 1.1);
      ctx.lineTo(-w * 0.18, h * 1.1);
      ctx.fill();
      ctx.restore();
    }

    // Equalizer behind the band
    if (g.engine.analyser) {
      g.engine.analyser.getByteFrequencyData(this.bars);
      const n = 32;
      const bw = w / n;
      for (let i = 0; i < n; i++) {
        const v = this.bars[i + 2] / 255;
        const bh = v * h * 0.45;
        ctx.fillStyle = hexA(i % 2 ? dg.color : dg.color2, 0.22);
        ctx.fillRect(i * bw + 1, h * 0.78 - bh, bw - 2, bh);
      }
    }
    ctx.globalCompositeOperation = 'source-over';

    // Stage floor
    const floorY = h * 0.78;
    ctx.fillStyle = '#120f22';
    ctx.fillRect(-20, floorY, w + 40, h);
    const tiles = 10;
    for (let i = 0; i < tiles; i++) {
      const lit = (Math.floor(this.t * (g.bpm / 60)) + i) % 3 === 0;
      ctx.fillStyle = lit ? hexA(i % 2 ? dg.color : lg.color2, 0.35 + this.beat * 0.3) : '#1b1733';
      ctx.fillRect((w / tiles) * i + 2, floorY + 3, w / tiles - 4, 10);
    }

    // Band
    for (const c of this.critters) {
      c.pulse = Math.max(0, c.pulse - dt * 4);
      this.drawCritter(c);
    }

    // Crowd silhouettes
    const crowd = Math.ceil(w / 26);
    for (let i = 0; i < crowd; i++) {
      const jump = Math.max(0, Math.sin(this.t * 7 + i * 1.7)) * (4 + 14 * hype) * (0.4 + this.beat);
      const x = i * 26 + 8;
      const y = h - 8 - jump;
      ctx.fillStyle = '#0a0816';
      ctx.beginPath();
      ctx.arc(x, y - 18, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(x - 11, y - 10, 22, 30);
      if (hype > 0.6 && i % 3 === 0) {
        ctx.fillRect(x - 13, y - 34 - jump * 0.3, 5, 18); // hands up!
      }
    }

    // Particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
      if (p.kind === 'spark') p.vy += 300 * dt;
      if (p.kind === 'confetti') p.vx += Math.sin(this.t * 3 + i) * 20 * dt;
      const a = Math.min(1, p.life / (p.max * 0.4));
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      if (p.kind === 'note') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(Math.sin(p.rot) * 0.3 - 0.3);
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size * 0.32, p.size * 0.24, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(p.size * 0.22, -p.size * 0.9, p.size * 0.1, p.size * 0.9);
        ctx.restore();
      } else if (p.kind === 'zzz') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.font = `bold ${p.size}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText('z', 0, 0);
        ctx.restore();
      } else if (p.kind === 'text') {
        ctx.font = `900 ${p.size}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.strokeStyle = '#000';
        ctx.lineWidth = 4;
        ctx.strokeText(p.text!, p.x, p.y);
        ctx.fillText(p.text!, p.x, p.y);
      } else if (p.kind === 'confetti') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        ctx.restore();
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * a, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    if (this.particles.length > 600) this.particles.splice(0, this.particles.length - 600);

    ctx.restore();
    if (this.flash > 0) {
      ctx.fillStyle = `rgba(255,255,255,${this.flash * 0.8})`;
      ctx.fillRect(0, 0, w, h);
    }
  }

  private drawCritter(c: Critter): void {
    const { ctx } = this;
    const L = this.game.playing[c.layer];
    const gen = GENRES[L.genre];
    const on = L.on && !(this.game.band.phase === 'build' && (c.layer === 'bass' || c.layer === 'lead'));
    const T = this.game.arr[c.layer];
    const waiting = T.on !== L.on || T.part !== L.part || T.genre !== L.genre;
    const s = c.size;
    const squash = on ? c.pulse * 0.16 + this.beat * 0.05 : 0;
    const sway = on ? Math.sin(this.t * (this.game.bpm / 60) * Math.PI) * 0.12 : 0;
    const hop = on ? -c.pulse * s * 0.18 : Math.sin(this.t * 1.5 + c.x) * 2;
    const body = on ? gen.color : '#4a4560';
    const belly = on ? gen.color2 : '#3a3550';

    if (!on && Math.random() < 0.01) {
      this.particles.push({
        x: c.x + s * 0.3, y: c.y - s * 0.6, vx: 10, vy: -25, life: 1.6, max: 1.6, color: '#b8b3d6',
        kind: 'zzz', size: 14, rot: 0, vr: 1,
      });
    }

    ctx.save();
    ctx.translate(c.x, c.y + hop);
    ctx.rotate(sway);
    ctx.scale(1 + squash, 1 - squash);

    // shadow
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(0, s * 0.42 - hop, s * 0.4, s * 0.08, 0, 0, Math.PI * 2);
    ctx.fill();

    // body shapes differ per band member
    ctx.fillStyle = body;
    ctx.beginPath();
    let top = -s * 0.42;
    switch (c.layer) {
      case 'drums':
        ctx.arc(0, 0, s * 0.4, 0, Math.PI * 2);
        top = -s * 0.4;
        break;
      case 'bass':
        roundRect(ctx, -s * 0.3, -s * 0.55, s * 0.6, s * 0.95, s * 0.28);
        top = -s * 0.55;
        break;
      case 'chords':
        ctx.ellipse(0, s * 0.05, s * 0.46, s * 0.34, 0, 0, Math.PI * 2);
        top = -s * 0.29;
        break;
      case 'lead':
        ctx.ellipse(0, s * 0.08, s * 0.3, s * 0.33, 0, 0, Math.PI * 2);
        top = -s * 0.25;
        break;
    }
    ctx.fill();

    // belly
    ctx.fillStyle = belly;
    ctx.beginPath();
    ctx.ellipse(0, s * 0.18, s * 0.2, s * 0.14, 0, 0, Math.PI * 2);
    ctx.fill();

    // feet
    ctx.fillStyle = shade(body, -0.3);
    const step = on ? Math.sin(this.t * (this.game.bpm / 60) * Math.PI * 2) * s * 0.04 : 0;
    for (const sx of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(sx * s * 0.15, s * 0.4 + sx * step, s * 0.1, s * 0.05, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // eyes
    const eyeY = top + s * 0.22;
    const look = Math.sin(this.t * 0.9 + c.x) * s * 0.02;
    for (const ex of [-1, 1]) {
      const x = ex * s * 0.12;
      if (on) {
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(x, eyeY, s * 0.085, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#16121f';
        ctx.beginPath();
        ctx.arc(x + look, eyeY + s * 0.01, s * 0.045, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.strokeStyle = '#16121f';
        ctx.lineWidth = Math.max(2, s * 0.025);
        ctx.beginPath();
        ctx.arc(x, eyeY, s * 0.06, 0.2, Math.PI - 0.2);
        ctx.stroke();
      }
    }

    // mouth / beak
    const mouthY = eyeY + s * 0.15;
    if (c.layer === 'lead') {
      ctx.fillStyle = '#ffb020';
      ctx.beginPath();
      const open = on ? c.pulse * s * 0.08 : 0;
      ctx.moveTo(-s * 0.07, mouthY - s * 0.03);
      ctx.lineTo(s * 0.07, mouthY - s * 0.03);
      ctx.lineTo(0, mouthY + s * 0.05 + open);
      ctx.fill();
    } else if (on && c.pulse > 0.3) {
      ctx.fillStyle = '#2a0f1c';
      ctx.beginPath();
      ctx.ellipse(0, mouthY, s * 0.07, s * 0.05 + c.pulse * s * 0.04, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.strokeStyle = '#16121f';
      ctx.lineWidth = Math.max(2, s * 0.025);
      ctx.beginPath();
      if (c.layer === 'chords' && on) {
        // keyboard grin
        ctx.fillStyle = '#fff';
        ctx.fillRect(-s * 0.12, mouthY - s * 0.02, s * 0.24, s * 0.06);
        for (let k = -2; k <= 2; k++) {
          ctx.moveTo(k * s * 0.045, mouthY - s * 0.02);
          ctx.lineTo(k * s * 0.045, mouthY + s * 0.04);
        }
      } else {
        ctx.arc(0, mouthY - s * 0.03, s * 0.06, 0.3, Math.PI - 0.3);
      }
      ctx.stroke();
    }

    // drumsticks for Bonk
    if (c.layer === 'drums') {
      ctx.strokeStyle = '#f3d29b';
      ctx.lineWidth = Math.max(3, s * 0.04);
      ctx.lineCap = 'round';
      for (const sx of [-1, 1]) {
        const a = on ? (sx * 0.6 + (c.pulse * 0.9 * sx)) : sx * 0.3;
        ctx.save();
        ctx.translate(sx * s * 0.35, 0);
        ctx.rotate(-a);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(sx * s * 0.05, -s * 0.3);
        ctx.stroke();
        ctx.restore();
      }
    }

    drawHat(ctx, on ? gen.hat : 'beanie', 0, top, s, on ? gen.color2 : '#5a5570', on);
    ctx.restore();

    // Waiting for the bar line: dashed ring that ticks with the beat.
    if (waiting) {
      ctx.save();
      ctx.strokeStyle = '#ffd23f';
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 8]);
      ctx.lineDashOffset = -this.t * 40;
      ctx.beginPath();
      ctx.arc(c.x, c.y - s * 0.05, s * 0.58, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // name tag
    ctx.font = `800 ${Math.max(10, s * 0.13)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillStyle = on ? '#fff' : '#77729a';
    ctx.fillText(c.name, c.x, c.y + s * 0.62);
  }
}

function drawHat(ctx: CanvasRenderingContext2D, hat: HatStyle, x: number, top: number, s: number, color: string, on: boolean): void {
  ctx.save();
  ctx.translate(x, top);
  ctx.fillStyle = color;
  ctx.strokeStyle = '#16121f';
  ctx.lineWidth = Math.max(1.5, s * 0.015);
  switch (hat) {
    case 'cap':
      ctx.beginPath();
      ctx.ellipse(0, s * 0.02, s * 0.22, s * 0.12, 0, Math.PI, 0);
      ctx.fill();
      ctx.fillRect(-s * 0.32, s * 0.0, s * 0.18, s * 0.04); // backwards brim
      break;
    case 'sombrero':
      ctx.beginPath();
      ctx.ellipse(0, s * 0.02, s * 0.42, s * 0.07, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff6d8';
      ctx.beginPath();
      ctx.ellipse(0, -s * 0.05, s * 0.16, s * 0.12, 0, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#1a1a1a';
      for (let i = -2; i <= 2; i++) ctx.fillRect(i * s * 0.06 - s * 0.015, -s * 0.1, s * 0.03, s * 0.05);
      break;
    case 'fedora':
      ctx.beginPath();
      ctx.ellipse(0, s * 0.02, s * 0.3, s * 0.05, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(-s * 0.16, -s * 0.14, s * 0.32, s * 0.15);
      ctx.fillStyle = '#16121f';
      ctx.fillRect(-s * 0.16, -s * 0.03, s * 0.32, s * 0.04);
      break;
    case 'headphones':
      ctx.beginPath();
      ctx.lineWidth = s * 0.05;
      ctx.strokeStyle = color;
      ctx.arc(0, s * 0.15, s * 0.28, Math.PI * 1.05, Math.PI * 1.95);
      ctx.stroke();
      ctx.fillStyle = '#16121f';
      for (const sx of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(sx * s * 0.28, s * 0.17, s * 0.06, s * 0.09, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    case 'shades':
      ctx.fillStyle = '#16121f';
      for (const sx of [-1, 1]) {
        ctx.beginPath();
        roundRect(ctx, sx * s * 0.12 - s * 0.1, s * 0.16, s * 0.2, s * 0.1, s * 0.03);
        ctx.fill();
      }
      ctx.fillRect(-s * 0.03, s * 0.18, s * 0.06, s * 0.02);
      ctx.fillStyle = hexA('#ffffff', 0.5);
      ctx.fillRect(-s * 0.18, s * 0.18, s * 0.05, s * 0.02);
      break;
    case 'beanie':
      ctx.beginPath();
      ctx.ellipse(0, s * 0.04, s * 0.2, s * 0.15, 0, Math.PI, 0);
      ctx.fill();
      ctx.fillRect(-s * 0.21, s * 0.01, s * 0.42, s * 0.06);
      if (on) {
        ctx.beginPath();
        ctx.arc(0, -s * 0.12, s * 0.05, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
  }
  ctx.restore();
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function hexA(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${Math.max(0, Math.min(1, a))})`;
}

function shade(hex: string, amt: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (c: number) => Math.round(amt < 0 ? c * (1 + amt) : c + (255 - c) * amt);
  const r = f((n >> 16) & 255), g = f((n >> 8) & 255), b = f(n & 255);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}
