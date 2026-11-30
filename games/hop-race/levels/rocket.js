/*
    HOP RACE - World 2, Rocket (GDD §6). Coordinates are centered on the level box:
    a size 24 level spans x -12..12 and y -6.75..6.75. Solids are {l, r, top, bottom?, ice?, sticky?}.
    Gates are {solid: {l, r, top, bottom}, button: {x, y}}. Gate levels have a thin ceiling just under
    the HUD (top 1.5 u stays clear), so the only way past a gate is its button.
    Levels 4-10 are drafts (draft: true): hidden until 1-3 have been played and the mode is tuned.
*/

'use strict';

HR_LEVELS.rocket = [
    {
        id: 'rocket-01', name: 'Blast Off',
        size: 24,
        start: {x: -9, y: -4},
        solids: [
            {l: -13, r: 9.5, top: -4},
            {l: -1, r: 1, top: -1},
            {l: 9.5, r: 13, top: -4, finish: true},
        ],
        prompt: 'Hold A to aim the rocket.\nRelease to launch it.',   // two lines so it fits the 24 u level
    },
    {
        id: 'rocket-02', name: 'Step Up',
        size: 26,
        start: {x: -10.5, y: -4},
        solids: [
            {l: -14, r: -3.75, top: -4},
            {l: -5, r: 3.25, top: -1.5},
            {l: 2, r: 9.25, top: 1},
            {l: 9.25, r: 14, top: 1, finish: true},
        ],
    },
    {
        id: 'rocket-03', name: 'Knock Knock',
        size: 26,
        start: {x: -10.5, y: -4},
        solids: [
            {l: -14, r: 4, top: -4},
            {l: 8, r: 10.25, top: -4},
            {l: -14, r: 14, top: 5.4, bottom: 5},
            {l: 10.25, r: 14, top: -4, finish: true},
        ],
        gates: [
            {solid: {l: 3, r: 4, top: 5, bottom: -4}, button: {x: -10.5, y: 4.5}},
        ],
    },
    {
        draft: true,   // hidden until 2-1 to 2-3 feel right
        id: 'rocket-04', name: 'Glide',
        size: 28,
        start: {x: -12, y: -4},
        solids: [
            {l: -15, r: -8, top: -4},
            {l: -8, r: 4, top: -4, ice: true},
            {l: -2, r: -1, top: -2.5},
            {l: 7.5, r: 11.25, top: -3},
            {l: 11.25, r: 15, top: -3, finish: true},
        ],
    },
    {
        id: 'rocket-11', name: 'Rapid Fire',
        size: 28,
        start: {x: -1.5, y: -4.5},
        solids: [
            {l: -14.5, r: -5, top: 8},     // tall left wall
            {l: -7.25, r: 0.5, top: -4.5},   // the pit floor you start on
            {l: 0, r: 6, top: 2},         // the tower: too tall to blast over from the floor
            {l: 4.75, r: 8, top: -2},    // the ledge, its far part the finish
            {l: 10.5, r: 15.25, top: 8, bottom: -13.25},   // right wall hanging over the finish
            {l: 6.25, r: 11.25, top: -4.5, finish: true},
            {l: -6.5, r: 11.75, top: 11, bottom: 7.75},
        ],
    },
    {
        id: 'rocket-05', name: 'Around the Corner',
        size: 26,
        start: {x: -10.5, y: -4},
        solids: [
            {l: -14, r: 10.25, top: -4},
            {l: 2, r: 14, top: 2.5, bottom: -0.25},
            {l: -9.25, r: -0.75, top: 2.5, bottom: -5.5},
            {l: 10.25, r: 14, top: -4, finish: true},
        ],
        gates: [
            {solid: {l: 2, r: 3, top: -0.25, bottom: -4}, button: {x: 12.15, y: 4.8}},
        ],
    },
    {
        id: 'rocket-07', name: 'Sticky Situation',
        size: 28,
        start: {x: 8, y: 6},
        solids: [
            {l: 6, r: 11.25, top: 6, bottom: 5, breakable: true},
            {l: -11.25, r: 14.25, top: -7.5, bottom: -8.75},
            {l: -14.75, r: 6, top: 11, bottom: 5},
            {l: 0, r: 1, top: 5, bottom: 0.75, breakable: true},
            {l: -10, r: 14.25, top: 1, bottom: -8},
            {l: -14.25, r: -10, top: 1, bottom: 0, breakable: true},
            {l: -14, r: -9, top: -3.25, bottom: -4, breakable: true},
            {l: 11.25, r: 14, top: 8.5, bottom: 0.5},
            {l: -14.25, r: -11.25, top: -7.5, bottom: -8.75, finish: true},
            {l: 5.75, r: 12.75, top: 11, bottom: 8.5},
        ],
    },
    {
        id: 'rocket-06', name: 'The Middle',
        size: 28,
        start: {x: -12, y: -4},
        solids: [
            {l: -15, r: -9, top: -4},
            {l: -6, r: -4, top: -3},
            {l: -1, r: 1, top: 4.5},
            {l: 4, r: 6, top: -3},
            {l: 9, r: 11.25, top: -4},
            {l: 11.25, r: 15, top: -4, finish: true},
            {l: -9, r: -6, top: -6, pool: true},
            {l: -4, r: -1, top: -6, pool: true},
            {l: 1, r: 4, top: -6, pool: true},
            {l: 6, r: 9, top: -6, pool: true},
        ],
    },
    {
        draft: true,   // hidden until 2-1 to 2-3 feel right
        id: 'rocket-08', name: 'Gatehouse',
        size: 28,
        start: {x: -12, y: -4},
        solids: [
            {l: -15, r: 4, top: -4, ice: true},
            {l: -7, r: -6, top: -2.5},
            {l: 7.5, r: 9.5, top: -3},
            {l: -15, r: 15, top: 5.4, bottom: 5},
            {l: 12, r: 15, top: -2, finish: true},
        ],
        gates: [
            {solid: {l: 3, r: 4, top: 5, bottom: -4}, button: {x: -1, y: 3}},
        ],
    },
    {
        draft: true,   // hidden until 2-1 to 2-3 feel right
        id: 'rocket-09', name: 'Goo Hop',
        size: 30,
        start: {x: -13, y: -4},
        solids: [
            {l: -16, r: -10, top: -4},
            {l: -7, r: -3, top: -4, sticky: true},
            {l: 0, r: 3, top: -2, sticky: true},
            {l: 6, r: 8, top: 0},
            {l: 11, r: 16, top: 1, finish: true},
        ],
    },
    {
        draft: true,   // hidden until 2-1 to 2-3 feel right
        id: 'rocket-10', name: 'The Works',
        size: 30,
        start: {x: -13, y: -4},
        solids: [
            {l: -16, r: -9, top: -4},
            {l: -9, r: 2, top: -4, ice: true},
            {l: -4, r: -3, top: -2.5},
            {l: 2, r: 16, top: 5.4, bottom: 2.5},
            {l: -16, r: 2, top: 5.4, bottom: 5},
            {l: 2, r: 6, top: -4, sticky: true},
            {l: 9, r: 11, top: -3},
            {l: 13, r: 16, top: -2, finish: true},
        ],
        gates: [
            {solid: {l: 2, r: 3, top: 2.5, bottom: -4}, button: {x: 3.9, y: 1.8}},
        ],
    },
    {
        draft: true,
        id: 'rocket-12', name: 'Sticky Situation copy',
        size: 28,
        start: {x: 12, y: 5},
        solids: [
            {l: 9, r: 14.25, top: 5, bottom: 4, breakable: true},
            {l: -11.25, r: 14.25, top: -7.5, bottom: -8.75, ice: true},
            {l: -14.75, r: 9, top: 11, bottom: -3.75},
            {l: -14.25, r: -11.25, top: -7.5, bottom: -8.75, finish: true},
        ],
    },
];

// Versus, stacked (GDD §6; owner, 2026-11-23): solids are P1's lane, the top half of the level box (y 0.5 to 9.125 at
// size 36); P2 races the same lane one floor down. Both start on the left and finish on the right
HR_VERSUS.rocket = [
    {
        id: 'rocket-vs-01', name: 'Double Decker',
        stack: true,
        size: 36,
        start: {x: -15, y: 2},
        solids: [
            {l: -19, r: 2, top: 2},
            {l: -9, r: -7, top: 4},            // a block to blast over
            {l: -2, r: 0, top: 6.5},           // a wall with 2.6 u under the ceiling: blast up, not just forward
            {l: 7, r: 12, top: 3.5},           // past a 5 u pit
            {l: 12, r: 19, top: 3.5, finish: true},
        ],
    },
];
