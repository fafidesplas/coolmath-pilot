import type { BassSound, ChordSound, DrumSound, LeadSound } from '../audio/instruments';
import type { GenreId, HatStyle } from './types';

/**
 * Pattern notation (16 steps = one bar):
 *  drums   '1'..'9' hit with velocity n/9, '.' rest.
 *  bass    'r' root, 'f' fifth, 'o' octave, 't' third (upper case = accent),
 *          '-' holds the previous note one more step, '.' rest.
 *  chords  'x' play the chord, '-' hold, '.' rest.
 *  melody  '1'..'8' scale steps above the *current chord root* (1 root,
 *          3 third, 5 fifth, 8 octave; 2/4/6 are passing notes), '-' hold.
 * Bass and melody are written relative to the chord, so they follow any
 * progression and always land on chord tones where it matters.
 */
export const MINOR = [0, 2, 3, 5, 7, 8, 10];
export const PENTA = [0, 3, 5, 7, 10];

/** Registers (MIDI) kept apart so layers do not mask each other. */
export const REGISTER = {
  bassLow: 33, // A1 .. G#2
  bassHigh: 44,
  chordLow: 55, // G3 .. A4 (top note)
  chordHigh: 69,
  melodyRoot: 69, // chord roots folded into F4 .. D5, melody spans ~F4 .. C6
  melodyFold: 74,
};

export function scaleNote(root: number, scale: number[], degree: number): number {
  const n = scale.length;
  const oct = Math.floor(degree / n);
  const idx = ((degree % n) + n) % n;
  return root + oct * 12 + scale[idx];
}

/**
 * Diatonic triad on `degree`, three notes, close position inside
 * chordLow..chordHigh. With `sevenths` the root is dropped (the bass has it)
 * and the 7th added, so there are still only three notes.
 */
export function chordNotes(key: number, degree: number, sevenths: boolean): number[] {
  const parts = sevenths ? [2, 4, 6] : [0, 2, 4];
  const notes = parts.map((p) => scaleNote(REGISTER.chordLow + 2 + key, MINOR, degree + p));
  // Fold every note into range, then sort.
  return notes
    .map((m) => {
      let n = m;
      while (n > REGISTER.chordHigh) n -= 12;
      while (n < REGISTER.chordLow) n += 12;
      return n;
    })
    .sort((a, b) => a - b);
}

export function bassRoot(key: number, degree: number): number {
  let m = scaleNote(REGISTER.bassLow + key, MINOR, degree);
  while (m > REGISTER.bassHigh) m -= 12;
  while (m < REGISTER.bassLow) m += 12;
  return m;
}

export function melodyRoot(key: number, degree: number): number {
  let m = scaleNote(REGISTER.melodyRoot + key, MINOR, degree);
  while (m > REGISTER.melodyFold) m -= 12;
  return m;
}

export interface DrumTrack {
  sound: DrumSound;
  pattern: string;
}

export interface Part<T> {
  name: string;
  data: T;
}

export interface Genre {
  id: GenreId;
  name: string;
  family: 'latin' | 'electronic';
  color: string;
  color2: string;
  bpm: number;
  /** Delay of every off 16th, as a fraction of a 16th. Per genre, not global. */
  swing: number;
  hat: HatStyle;
  fusion: [prefix: string, suffix: string];
  /** Scale degrees, one chord per bar. */
  progression: number[];
  sevenths: boolean;
  drums: Part<{ tracks: DrumTrack[]; fill?: DrumTrack[] }>[];
  bass: { sound: BassSound; parts: Part<string>[] };
  chords: { sound: ChordSound; parts: Part<string>[] };
  /** Each part: one 16-step string per bar, cycled. */
  melody: { sound: LeadSound; parts: Part<string[]>[] };
}

const P = <T>(name: string, data: T): Part<T> => ({ name, data });

/**
 * Reference mix: Reggaetón. Dembow at 94 BPM, no swing. Built first and
 * tuned with the offline tests before the other styles were ported.
 *  - kick on every beat, short; snare/rim on the dembow (3, 6, 11, 14);
 *  - hats on 8ths with louder off-beats (controlled dynamics);
 *  - bass doubles the kick, stops before the next kick (no sidechain needed),
 *    and picks up the fifth before the next chord;
 *  - chords: three-note triads, rhythm leaves the snare hits clear;
 *  - melody: call (bars 1, 3) and answer (2, 4) with rests.
 */
const REGGAETON: Genre = {
  id: 'reggaeton', name: 'Reggaeton', family: 'latin',
  color: '#ff3d7f', color2: '#ffb000', bpm: 94, swing: 0, hat: 'cap', fusion: ['Reggae', 'ton'],
  progression: [0, 5, 2, 6], // Am F C G
  sevenths: false,
  drums: [
    P('Dembow', {
      tracks: [
        { sound: 'kick', pattern: '9...8...9...8...' },
        { sound: 'snare', pattern: '...7..8....7..8.' },
        { sound: 'hat', pattern: '3.5.3.5.3.5.3.5.' },
      ],
      fill: [
        { sound: 'kick', pattern: '9...8...9...8...' },
        { sound: 'snare', pattern: '...7..8....7.5678' },
        { sound: 'hat', pattern: '3.5.3.5.3.5.....' },
      ],
    }),
    P('Dembow + rim', {
      tracks: [
        { sound: 'kick', pattern: '9...8...9...8...' },
        { sound: 'snare', pattern: '...7..8....7..8.' },
        { sound: 'rim', pattern: '.4.....4.4....5.' },
        { sound: 'hat', pattern: '3.5.3.5.3.5.3.5.' },
        { sound: 'shaker', pattern: '.3.3.3.3.3.3.3.3' },
      ],
      fill: [
        { sound: 'kick', pattern: '9...8...9...8...' },
        { sound: 'snare', pattern: '...7..8....75678' },
        { sound: 'rim', pattern: '.4.....4.4......' },
        { sound: 'hat', pattern: '3.5.3.5.3.5.....' },
      ],
    }),
  ],
  bass: {
    sound: 'sub',
    parts: [
      P('On the kick', 'R--.r--.R--.r-f.'),
      P('Bounce', 'R-..r-.r..R-.rf.'),
    ],
  },
  chords: {
    sound: 'pluck',
    parts: [
      P('Offbeat', '..x-..x-..x-..x-'),
      P('Held', 'x-----x-----....'),
    ],
  },
  melody: {
    sound: 'pluck',
    parts: [
      P('Hook', ['..55..4-3--.....', '3---............', '..33..5-3--.....', '5--.3---........']),
      P('High answer', ['........8-.5-3-.', '3-..............', '........8-.5-3-.', '5---............']),
    ],
  },
};

export const GENRES: Record<GenreId, Genre> = {
  reggaeton: REGGAETON,
  house: {
    id: 'house', name: 'House', family: 'electronic',
    color: '#00e5ff', color2: '#7c4dff', bpm: 120, swing: 0.08, hat: 'headphones', fusion: ['House', 'house'],
    progression: [0, 6, 5, 6], // Am G F G
    sevenths: false,
    drums: [
      P('Four on the floor', {
        tracks: [
          { sound: 'kickTight', pattern: '9...9...9...9...' },
          { sound: 'clap', pattern: '....8.......8...' },
          { sound: 'ohat', pattern: '..6...6...6...6.' },
        ],
      }),
      P('Busy', {
        tracks: [
          { sound: 'kickTight', pattern: '9...9...9...9...' },
          { sound: 'clap', pattern: '....8.......8...' },
          { sound: 'ohat', pattern: '..6...6...6...6.' },
          { sound: 'hat', pattern: '3.4.3.4.3.4.3.4.' },
          { sound: 'shaker', pattern: '.3.3.3.3.3.3.3.3' },
        ],
      }),
    ],
    bass: { sound: 'saw', parts: [P('Offbeat', '..R-..r-..R-..o-'), P('Rolling', '..r-.rr-..r-.rf-')] },
    chords: { sound: 'stab', parts: [P('Stabs', 'x-.x-...x-.x-...'), P('Offbeat', '..x-..x-..x-..x-')] },
    melody: {
      sound: 'bell',
      parts: [
        P('Bells', ['5---3---1-......', '5---3---........', '5---3---1-......', '3---5---........']),
        P('Hook', ['....8-5-....5-3-', '1-..............', '....8-5-....5-3-', '5---............']),
      ],
    },
  },
  lofi: {
    id: 'lofi', name: 'Lo-fi', family: 'electronic',
    color: '#9ad1a8', color2: '#f4a261', bpm: 80, swing: 0.22, hat: 'beanie', fusion: ['Lo-fi', 'chill'],
    progression: [3, 6, 2, 5], // Dm7 G7 Cmaj7 Fmaj7 (rootless voicings)
    sevenths: true,
    drums: [
      P('Lazy', {
        tracks: [
          { sound: 'kickRound', pattern: '8......6..7.....' },
          { sound: 'snareSoft', pattern: '....7.......7...' },
          { sound: 'hat', pattern: '4.3.4.3.4.3.4.3.' },
        ],
      }),
      P('Lazy + shaker', {
        tracks: [
          { sound: 'kickRound', pattern: '8......6..7.....' },
          { sound: 'snareSoft', pattern: '....7.......7..3' },
          { sound: 'hat', pattern: '4.3.4.3.4.3.4.3.' },
          { sound: 'shaker', pattern: '..3...3...3...3.' },
        ],
      }),
    ],
    bass: { sound: 'warm', parts: [P('Walk', 'r------.r-.f----'), P('Short', 'r-.....r..f.....')] },
    chords: { sound: 'keys', parts: [P('Held', 'x---------x---..'), P('Push', 'x-----.x-----...')] },
    melody: {
      sound: 'bell',
      parts: [
        P('Dreamy', ['...5-3-1--......', '................', '...5-3-5--......', '3---............']),
        P('Sparse', ['........3-5-....', '8---............', '................', '5-3-............']),
      ],
    },
  },
  cumbia: {
    id: 'cumbia', name: 'Cumbia', family: 'latin',
    color: '#ffd400', color2: '#00b36b', bpm: 96, swing: 0, hat: 'sombrero', fusion: ['Cumbia', 'mbia'],
    progression: [0, 3, 6, 2], // Am Dm G C
    sevenths: false,
    drums: [
      P('Guacharaca', {
        tracks: [
          { sound: 'kickRound', pattern: '8.......8.......' },
          { sound: 'guiro', pattern: '6.356.356.356.35' },
          { sound: 'rim', pattern: '....6.......6...' },
        ],
      }),
      P('With congas', {
        tracks: [
          { sound: 'kickRound', pattern: '8.......8.......' },
          { sound: 'guiro', pattern: '6.356.356.356.35' },
          { sound: 'rim', pattern: '....6.......6...' },
          { sound: 'conga', pattern: '......5.....4.5.' },
          { sound: 'congaHi', pattern: '..4.......4.....' },
        ],
      }),
    ],
    bass: { sound: 'pluck', parts: [P('Root-fifth', 'R-....r-F-......'), P('Walk', 'R-..r-..F-..f-..')] },
    chords: { sound: 'squeeze', parts: [P('Offbeat', '..x-..x-..x-..x-'), P('Push', '..x-..x-..x-.x-.')] },
    melody: {
      sound: 'squeeze',
      parts: [
        P('Tune', ['1-2-3-5-....3-..', '1---............', '5-4-3-1-....3-..', '5---............']),
        P('Answer', ['........5-3-....', '3-1-............', '........5-3-....', '1---............']),
      ],
    },
  },
  synthwave: {
    id: 'synthwave', name: 'Synthwave', family: 'electronic',
    color: '#ff2bd6', color2: '#2b6bff', bpm: 100, swing: 0, hat: 'shades', fusion: ['Synth', 'wave'],
    progression: [0, 5, 2, 6],
    sevenths: false,
    drums: [
      P('Drive', {
        tracks: [
          { sound: 'kickRound', pattern: '8.......7.......' },
          { sound: 'snare', pattern: '....7.......7...' },
          { sound: 'hat', pattern: '5.3.5.3.5.3.5.3.' },
        ],
      }),
      P('Drive +', {
        tracks: [
          { sound: 'kickRound', pattern: '8.....5.7.......' },
          { sound: 'snare', pattern: '....7.......7...' },
          { sound: 'hat', pattern: '5.3.5.3.5.3.5.3.' },
          { sound: 'ohat', pattern: '..4...4...4...4.' },
        ],
      }),
    ],
    bass: { sound: 'saw', parts: [P('Eighths', 'r-r-r-r-r-r-r-o-'), P('Long', 'R-------r---f---')] },
    chords: { sound: 'pad', parts: [P('Held', 'x--------------.'), P('Pulse', 'x-------x------.')] },
    melody: {
      sound: 'square',
      parts: [
        P('Lead', ['1---3---5---....', '3-------........', '1---3---5---....', '5-------........']),
        P('High', ['........8---5---', '3---............', '........8---5---', '5---............']),
      ],
    },
  },
  salsa: {
    id: 'salsa', name: 'Salsa', family: 'latin',
    color: '#ff6a00', color2: '#c9184a', bpm: 104, swing: 0, hat: 'fedora', fusion: ['Salsa', 'salsa'],
    progression: [0, 3, 4, 0], // Am Dm Em Am
    sevenths: false,
    drums: [
      P('Clave 3-2', {
        tracks: [
          { sound: 'clave', pattern: '7..7..7...7.7...' },
          { sound: 'cowbell', pattern: '6...4...6...4...' },
          { sound: 'conga', pattern: '......55......55' },
          { sound: 'kickRound', pattern: '6.......5.......' },
        ],
      }),
      P('Full', {
        tracks: [
          { sound: 'clave', pattern: '7..7..7...7.7...' },
          { sound: 'cowbell', pattern: '6.4.6.4.6.4.6.4.' },
          { sound: 'conga', pattern: '......55......55' },
          { sound: 'congaHi', pattern: '..4.......4.....' },
          { sound: 'kickRound', pattern: '6.......5.......' },
        ],
      }),
    ],
    bass: { sound: 'round', parts: [P('Tumbao', '......r-....F---'), P('Steady', 'R-....r-..F-....')] },
    chords: { sound: 'piano', parts: [P('Montuno', 'x.x.x-x.x.x.x-x.'), P('Hits', 'x-.x-...x-.x-...')] },
    melody: {
      sound: 'brass',
      parts: [
        P('Horns', ['5.5.4-5-....3-..', '3---............', '5.5.4-5-....3-..', '1---............']),
        P('Short', ['........5-5-3-..', '................', '........5-5-3-..', '1---............']),
      ],
    },
  },
};

export const REFERENCE_GENRE: GenreId = 'reggaeton';
export const GENRE_ORDER: GenreId[] = ['reggaeton', 'house', 'lofi', 'cumbia', 'synthwave', 'salsa'];

/** "Reggaeton + Synthwave" -> "Reggae-wave". */
export function fusionName(ids: GenreId[]): string {
  const uniq = [...new Set(ids)];
  if (uniq.length === 0) return 'Silence';
  if (uniq.length === 1) return GENRES[uniq[0]].name;
  const g = uniq.map((id) => GENRES[id]);
  if (g.length === 2) return `${g[0].fusion[0]}-${g[1].fusion[1]}`;
  const middle = g.slice(1, -1).map((x) => x.fusion[0]).join(' ');
  return `${g[0].fusion[0]} ${middle}-${g[g.length - 1].fusion[1]}`;
}

/** Length in steps of the event starting at `s` ('-' holds). */
export function holdLength(pattern: string, s: number): number {
  let n = 1;
  while (s + n < pattern.length && pattern[s + n] === '-') n++;
  return n;
}
