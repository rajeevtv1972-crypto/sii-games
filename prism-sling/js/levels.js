/* global module */
(function (root) {
  'use strict';

  const deg = (d) => (d * Math.PI) / 180;

  /**
   * 24 handcrafted progressive levels across 5 themed chapters.
   * Arena bounds: x in [32, 1248], y in [32, 688] (logical 1280x720).
   */
  const LEVELS = [
    // --- CHAPTER 1: FUNDAMENTALS ---
    {
      id: 1,
      name: 'First Light',
      tip: 'Drag back & release',
      launcher: { x: 220, y: 380 },
      shots: 2,
      prisms: [
        { x: 560, y: 360, shape: 'hex' },
        { x: 760, y: 350, shape: 'diamond' },
        { x: 960, y: 340, shape: 'hex' },
      ],
      motes: [
        { x: 660, y: 355 },
        { x: 860, y: 345 },
      ],
    },
    {
      id: 2,
      name: 'Bank Shot',
      tip: 'Bounce off neon mirrors',
      launcher: { x: 200, y: 540 },
      shots: 3,
      walls: [
        { x: 540, y: 470, w: 34, h: 360, angle: 0, kind: 'solid' },
        { x: 620, y: 150, w: 280, h: 26, angle: deg(18), kind: 'solid' },
      ],
      prisms: [
        { x: 840, y: 340, shape: 'hex' },
        { x: 960, y: 450, shape: 'diamond' },
        { x: 1050, y: 540, shape: 'hex' },
      ],
      motes: [
        { x: 740, y: 245 },
      ],
    },
    {
      id: 3,
      name: 'Glass Breaker',
      tip: 'Shatter amber glass',
      launcher: { x: 190, y: 380 },
      shots: 3,
      glass: [
        { x: 560, y: 380, w: 32, h: 170, angle: 0, hp: 1 },
        { x: 730, y: 310, w: 32, h: 120, angle: 0, hp: 1 },
        { x: 730, y: 450, w: 32, h: 120, angle: 0, hp: 1 },
      ],
      walls: [
        { x: 560, y: 165, w: 34, h: 260, angle: 0, kind: 'solid' },
        { x: 560, y: 595, w: 34, h: 260, angle: 0, kind: 'solid' },
      ],
      prisms: [
        { x: 645, y: 380, shape: 'diamond' },
        { x: 870, y: 300, shape: 'hex' },
        { x: 870, y: 460, shape: 'hex' },
        { x: 1030, y: 380, shape: 'diamond' },
      ],
      motes: [
        { x: 960, y: 380 },
      ],
    },
    {
      id: 4,
      name: 'Bounce Pad',
      tip: 'Bumpers boost speed',
      launcher: { x: 190, y: 540 },
      shots: 3,
      bumpers: [
        { x: 540, y: 520, r: 34 },
        { x: 760, y: 185, r: 32 },
        { x: 1030, y: 360, r: 30 },
      ],
      walls: [
        { x: 520, y: 315, w: 36, h: 210, angle: 0, kind: 'solid' },
      ],
      prisms: [
        { x: 720, y: 360, shape: 'hex' },
        { x: 860, y: 290, shape: 'diamond' },
        { x: 920, y: 520, shape: 'hex' },
        { x: 1110, y: 210, shape: 'diamond' },
      ],
      motes: [
        { x: 640, y: 210 },
      ],
    },

    // --- CHAPTER 2: CURVE & WARP ---
    {
      id: 5,
      name: 'Gravity Well',
      tip: 'Wells bend your shot',
      launcher: { x: 185, y: 495 },
      shots: 3,
      wells: [
        { x: 640, y: 350, r: 28, range: 255, strength: 185000, kind: 'gravity' },
      ],
      walls: [
        { x: 640, y: 560, w: 46, h: 250, angle: 0, kind: 'solid' },
      ],
      prisms: [
        { x: 880, y: 455, shape: 'hex' },
        { x: 980, y: 545, shape: 'diamond' },
        { x: 765, y: 210, shape: 'hex' },
      ],
      motes: [
        { x: 640, y: 225 },
      ],
    },
    {
      id: 6,
      name: 'Slingshot Orbit',
      tip: 'Curve around the vortex',
      launcher: { x: 180, y: 360 },
      shots: 3,
      wells: [
        { x: 720, y: 360, r: 30, range: 270, strength: 215000, kind: 'gravity' },
      ],
      prisms: [
        { x: 720, y: 170, shape: 'diamond' },
        { x: 920, y: 360, shape: 'hex' },
        { x: 720, y: 550, shape: 'diamond' },
        { x: 1090, y: 220, shape: 'hex' },
      ],
      motes: [
        { x: 870, y: 215 },
        { x: 870, y: 505 },
      ],
    },
    {
      id: 7,
      name: 'Warp Gate',
      tip: 'Enter a portal to warp',
      launcher: { x: 195, y: 510 },
      shots: 3,
      walls: [
        { x: 660, y: 360, w: 36, h: 660, angle: 0, kind: 'solid' },
      ],
      portals: [
        { x1: 480, y1: 235, x2: 780, y2: 185, r: 34, exitAngle2: deg(32) },
      ],
      prisms: [
        { x: 900, y: 260, shape: 'hex' },
        { x: 1005, y: 325, shape: 'diamond' },
        { x: 1110, y: 390, shape: 'hex' },
        { x: 1110, y: 530, shape: 'diamond' },
      ],
      motes: [
        { x: 350, y: 355 },
      ],
    },
    {
      id: 8,
      name: 'Split Vision',
      tip: 'Splitters duplicate orbs',
      launcher: { x: 185, y: 360 },
      shots: 3,
      splitters: [
        { x: 520, y: 360, r: 26 },
      ],
      walls: [
        { x: 770, y: 360, w: 210, h: 32, angle: 0, kind: 'solid' },
      ],
      prisms: [
        { x: 770, y: 245, shape: 'hex' },
        { x: 970, y: 170, shape: 'diamond' },
        { x: 770, y: 475, shape: 'hex' },
        { x: 970, y: 550, shape: 'diamond' },
      ],
      motes: [
        { x: 670, y: 290 },
        { x: 670, y: 430 },
      ],
    },

    // --- CHAPTER 3: CHAIN REACTIONS ---
    {
      id: 9,
      name: 'Pulse Blast',
      tip: 'Hit orange bombs to blast',
      launcher: { x: 190, y: 380 },
      shots: 2,
      bombs: [
        { x: 780, y: 360, r: 24, blastR: 195 },
      ],
      glass: [
        { x: 630, y: 360, w: 28, h: 170, angle: 0, hp: 1 },
      ],
      prisms: [
        { x: 780, y: 225, shape: 'hex' },
        { x: 780, y: 495, shape: 'hex' },
        { x: 910, y: 300, shape: 'diamond' },
        { x: 910, y: 420, shape: 'diamond' },
        { x: 1090, y: 360, shape: 'hex' },
      ],
      motes: [
        { x: 950, y: 210 },
      ],
    },
    {
      id: 10,
      name: 'Repulsor Field',
      tip: 'Magenta nodes push away',
      launcher: { x: 185, y: 360 },
      shots: 3,
      wells: [
        { x: 610, y: 360, r: 28, range: 225, strength: 185000, kind: 'repulsor' },
      ],
      walls: [
        { x: 860, y: 360, w: 34, h: 165, angle: 0, kind: 'hazard' },
      ],
      prisms: [
        { x: 740, y: 175, shape: 'hex' },
        { x: 1045, y: 225, shape: 'diamond' },
        { x: 740, y: 545, shape: 'hex' },
        { x: 1045, y: 495, shape: 'diamond' },
      ],
      motes: [
        { x: 980, y: 360 },
      ],
    },
    {
      id: 11,
      name: 'Laser Shift',
      tip: 'Time the moving barrier',
      launcher: { x: 190, y: 360 },
      shots: 3,
      gates: [
        { x: 580, y: 360, w: 30, h: 195, angle: 0, dx: 0, dy: 165, period: 3.1, phase: 0, kind: 'solid' },
      ],
      prisms: [
        { x: 790, y: 360, shape: 'hex' },
        { x: 940, y: 250, shape: 'diamond' },
        { x: 940, y: 470, shape: 'diamond' },
        { x: 1100, y: 360, shape: 'hex' },
      ],
      motes: [
        { x: 880, y: 360 },
      ],
    },
    {
      id: 12,
      name: 'Redline',
      tip: 'Avoid crimson hazards',
      launcher: { x: 190, y: 520 },
      shots: 3,
      walls: [
        { x: 540, y: 485, w: 34, h: 310, angle: 0, kind: 'hazard' },
        { x: 780, y: 190, w: 280, h: 28, angle: deg(24), kind: 'solid' },
        { x: 820, y: 555, w: 30, h: 190, angle: 0, kind: 'hazard' },
      ],
      bumpers: [
        { x: 375, y: 185, r: 30 },
      ],
      prisms: [
        { x: 690, y: 360, shape: 'hex' },
        { x: 950, y: 380, shape: 'diamond' },
        { x: 1090, y: 520, shape: 'hex' },
      ],
      motes: [
        { x: 620, y: 235 },
      ],
    },

    // --- CHAPTER 4: SYNTHESIS PUZZLES ---
    {
      id: 13,
      name: 'Mirror Corridor',
      tip: 'Chain diagonal bounces',
      launcher: { x: 175, y: 560 },
      shots: 3,
      walls: [
        { x: 370, y: 170, w: 260, h: 24, angle: deg(-32), kind: 'solid' },
        { x: 650, y: 530, w: 280, h: 24, angle: deg(-26), kind: 'solid' },
        { x: 960, y: 175, w: 270, h: 24, angle: deg(30), kind: 'solid' },
      ],
      bumpers: [
        { x: 530, y: 350, r: 26 },
        { x: 820, y: 360, r: 26 },
      ],
      prisms: [
        { x: 420, y: 340, shape: 'hex' },
        { x: 680, y: 250, shape: 'diamond' },
        { x: 820, y: 520, shape: 'hex' },
        { x: 1080, y: 390, shape: 'diamond' },
        { x: 1090, y: 575, shape: 'hex' },
      ],
      motes: [
        { x: 680, y: 400 },
      ],
    },
    {
      id: 14,
      name: 'Portal Cascade',
      tip: 'Chain two warp pairs',
      launcher: { x: 185, y: 540 },
      shots: 3,
      walls: [
        { x: 515, y: 360, w: 28, h: 656, angle: 0, kind: 'solid' },
        { x: 865, y: 360, w: 28, h: 656, angle: 0, kind: 'solid' },
      ],
      portals: [
        { x1: 375, y1: 205, x2: 605, y2: 180, r: 34, exitAngle2: deg(62) },
        { x1: 765, y1: 485, x2: 960, y2: 190, r: 34, exitAngle2: deg(38) },
      ],
      prisms: [
        { x: 668, y: 300, shape: 'hex' },
        { x: 722, y: 402, shape: 'diamond' },
        { x: 1035, y: 250, shape: 'hex' },
        { x: 1120, y: 315, shape: 'diamond' },
        { x: 1120, y: 490, shape: 'hex' },
      ],
      motes: [
        { x: 690, y: 495 },
      ],
    },
    {
      id: 15,
      name: 'Core Breaker',
      tip: 'Strong crystals take 2 hits',
      launcher: { x: 185, y: 360 },
      shots: 3,
      glass: [
        { x: 640, y: 360, w: 30, h: 240, angle: 0, hp: 2 },
        { x: 830, y: 215, w: 180, h: 26, angle: 0, hp: 1 },
        { x: 830, y: 505, w: 180, h: 26, angle: 0, hp: 1 },
      ],
      bombs: [
        { x: 930, y: 360, r: 22, blastR: 180 },
      ],
      prisms: [
        { x: 515, y: 250, shape: 'hex', hp: 1 },
        { x: 515, y: 470, shape: 'hex', hp: 1 },
        { x: 770, y: 360, shape: 'diamond', hp: 2 },
        { x: 970, y: 240, shape: 'hex', hp: 1 },
        { x: 970, y: 480, shape: 'hex', hp: 1 },
      ],
      motes: [
        { x: 1105, y: 360 },
      ],
    },
    {
      id: 16,
      name: 'Binary Well',
      tip: 'Ride the S-curve fields',
      launcher: { x: 175, y: 500 },
      shots: 4,
      wells: [
        { x: 470, y: 295, r: 26, range: 220, strength: 165000, kind: 'gravity' },
        { x: 825, y: 445, r: 26, range: 225, strength: 175000, kind: 'repulsor' },
      ],
      walls: [
        { x: 650, y: 550, w: 30, h: 240, angle: 0, kind: 'hazard' },
      ],
      prisms: [
        { x: 470, y: 155, shape: 'hex' },
        { x: 660, y: 270, shape: 'diamond' },
        { x: 960, y: 250, shape: 'hex' },
        { x: 1105, y: 360, shape: 'diamond' },
        { x: 1015, y: 530, shape: 'hex' },
      ],
      motes: [
        { x: 760, y: 190 },
      ],
    },
    {
      id: 17,
      name: 'Triple Split',
      tip: 'Chain splitters for chaos',
      launcher: { x: 175, y: 360 },
      shots: 3,
      splitters: [
        { x: 425, y: 360, r: 24 },
        { x: 680, y: 230, r: 22 },
        { x: 680, y: 490, r: 22 },
      ],
      bumpers: [
        { x: 870, y: 360, r: 28 },
      ],
      prisms: [
        { x: 960, y: 145, shape: 'hex' },
        { x: 1040, y: 255, shape: 'diamond' },
        { x: 1120, y: 360, shape: 'hex' },
        { x: 1040, y: 465, shape: 'diamond' },
        { x: 960, y: 575, shape: 'hex' },
        { x: 800, y: 165, shape: 'diamond' },
        { x: 800, y: 555, shape: 'diamond' },
      ],
      motes: [
        { x: 560, y: 360 },
      ],
    },
    {
      id: 18,
      name: 'Swinging Bridge',
      tip: 'Thread the moving gates',
      launcher: { x: 175, y: 360 },
      shots: 4,
      gates: [
        { x: 495, y: 360, w: 26, h: 170, angle: 0, dx: 0, dy: 180, period: 2.8, phase: 0, kind: 'hazard' },
        { x: 760, y: 360, w: 26, h: 160, angle: 0, dx: 0, dy: 180, period: 2.8, phase: Math.PI, kind: 'solid' },
      ],
      bombs: [
        { x: 1005, y: 360, r: 22, blastR: 175 },
      ],
      prisms: [
        { x: 630, y: 215, shape: 'hex' },
        { x: 630, y: 505, shape: 'hex' },
        { x: 950, y: 230, shape: 'diamond' },
        { x: 950, y: 490, shape: 'diamond' },
        { x: 1125, y: 360, shape: 'hex' },
      ],
      motes: [
        { x: 630, y: 360 },
      ],
    },

    // --- CHAPTER 5: MASTER TRIALS ---
    {
      id: 19,
      name: 'Ricochet Vault',
      tip: 'Bank into the bomb vault',
      launcher: { x: 180, y: 565 },
      shots: 3,
      walls: [
        { x: 940, y: 220, w: 340, h: 28, angle: 0, kind: 'solid' },
        { x: 780, y: 425, w: 28, h: 260, angle: 0, kind: 'solid' },
        { x: 940, y: 560, w: 340, h: 28, angle: 0, kind: 'solid' },
        { x: 525, y: 120, w: 240, h: 24, angle: deg(24), kind: 'solid' },
      ],
      glass: [
        { x: 780, y: 260, w: 26, h: 90, angle: 0, hp: 1 },
      ],
      bombs: [
        { x: 970, y: 390, r: 23, blastR: 190 },
      ],
      prisms: [
        { x: 890, y: 300, shape: 'hex' },
        { x: 1055, y: 300, shape: 'diamond' },
        { x: 890, y: 475, shape: 'diamond' },
        { x: 1055, y: 475, shape: 'hex' },
        { x: 520, y: 455, shape: 'hex' },
      ],
      motes: [
        { x: 645, y: 260 },
      ],
    },
    {
      id: 20,
      name: 'Event Horizon',
      tip: 'Twin wells slingshot orbs',
      launcher: { x: 165, y: 360 },
      shots: 4,
      wells: [
        { x: 590, y: 240, r: 24, range: 215, strength: 165000, kind: 'gravity' },
        { x: 590, y: 480, r: 24, range: 215, strength: 165000, kind: 'gravity' },
      ],
      splitters: [
        { x: 380, y: 360, r: 22 },
      ],
      prisms: [
        { x: 760, y: 185, shape: 'hex' },
        { x: 960, y: 255, shape: 'diamond' },
        { x: 1105, y: 360, shape: 'hex' },
        { x: 960, y: 465, shape: 'diamond' },
        { x: 760, y: 535, shape: 'hex' },
      ],
      motes: [
        { x: 830, y: 360 },
      ],
    },
    {
      id: 21,
      name: 'Prism Symphony',
      tip: 'Aim for massive combos',
      launcher: { x: 175, y: 360 },
      shots: 3,
      splitters: [
        { x: 420, y: 360, r: 24 },
      ],
      bumpers: [
        { x: 650, y: 175, r: 26 },
        { x: 650, y: 545, r: 26 },
        { x: 880, y: 360, r: 30 },
      ],
      glass: [
        { x: 745, y: 360, w: 24, h: 170, angle: 0, hp: 1 },
      ],
      prisms: [
        { x: 830, y: 180, shape: 'hex' },
        { x: 1030, y: 180, shape: 'diamond' },
        { x: 1125, y: 280, shape: 'hex' },
        { x: 1125, y: 440, shape: 'hex' },
        { x: 1030, y: 540, shape: 'diamond' },
        { x: 830, y: 540, shape: 'hex' },
      ],
      motes: [
        { x: 995, y: 360 },
      ],
    },
    {
      id: 22,
      name: 'Quantum Heist',
      tip: 'Warp into the chain blast',
      launcher: { x: 180, y: 540 },
      shots: 4,
      walls: [
        { x: 690, y: 360, w: 30, h: 656, angle: 0, kind: 'solid' },
      ],
      gates: [
        { x: 470, y: 360, w: 24, h: 150, angle: 0, dx: 0, dy: 140, period: 3.0, phase: 0, kind: 'hazard' },
      ],
      portals: [
        { x1: 560, y1: 185, x2: 815, y2: 360, r: 36, exitAngle2: 0 },
      ],
      bombs: [
        { x: 965, y: 360, r: 26, blastR: 195 },
        { x: 1085, y: 235, r: 22, blastR: 185 },
        { x: 1085, y: 485, r: 22, blastR: 185 },
      ],
      prisms: [
        { x: 980, y: 175, shape: 'hex' },
        { x: 1150, y: 175, shape: 'diamond' },
        { x: 980, y: 545, shape: 'hex' },
        { x: 1150, y: 545, shape: 'diamond' },
        { x: 915, y: 240, shape: 'hex' },
        { x: 915, y: 480, shape: 'hex' },
      ],
      motes: [
        { x: 350, y: 300 },
      ],
    },
    {
      id: 23,
      name: 'Shatter Matrix',
      tip: 'Clear every reinforced core',
      launcher: { x: 170, y: 360 },
      shots: 4,
      wells: [
        { x: 560, y: 200, r: 24, range: 190, strength: 130000, kind: 'repulsor' },
        { x: 560, y: 520, r: 24, range: 190, strength: 130000, kind: 'repulsor' },
      ],
      walls: [
        { x: 960, y: 110, w: 220, h: 22, angle: deg(24), kind: 'solid' },
        { x: 960, y: 610, w: 220, h: 22, angle: deg(-24), kind: 'solid' },
      ],
      splitters: [
        { x: 375, y: 360, r: 22 },
      ],
      bombs: [
        { x: 865, y: 360, r: 22, blastR: 165 },
      ],
      prisms: [
        { x: 745, y: 220, shape: 'diamond', hp: 2 },
        { x: 745, y: 500, shape: 'diamond', hp: 2 },
        { x: 990, y: 270, shape: 'hex', hp: 1 },
        { x: 990, y: 450, shape: 'hex', hp: 1 },
        { x: 1125, y: 360, shape: 'diamond', hp: 2 },
      ],
      motes: [
        { x: 645, y: 360 },
      ],
    },
    {
      id: 24,
      name: 'Nova Finale',
      tip: 'Every tool in one shot',
      launcher: { x: 165, y: 360 },
      shots: 4,
      splitters: [
        { x: 345, y: 360, r: 22 },
      ],
      wells: [
        { x: 575, y: 360, r: 26, range: 205, strength: 155000, kind: 'gravity' },
      ],
      bumpers: [
        { x: 575, y: 165, r: 26 },
        { x: 575, y: 555, r: 26 },
      ],
      portals: [
        { x1: 775, y1: 165, x2: 925, y2: 260, r: 28, exitAngle2: deg(32) },
      ],
      bombs: [
        { x: 990, y: 360, r: 23, blastR: 175 },
        { x: 990, y: 540, r: 20, blastR: 150 },
      ],
      glass: [
        { x: 845, y: 360, w: 24, h: 170, angle: 0, hp: 1 },
      ],
      prisms: [
        { x: 750, y: 360, shape: 'diamond', hp: 1 },
        { x: 1085, y: 205, shape: 'hex', hp: 1 },
        { x: 1130, y: 360, shape: 'diamond', hp: 2 },
        { x: 1085, y: 515, shape: 'hex', hp: 1 },
        { x: 865, y: 545, shape: 'hex', hp: 1 },
        { x: 690, y: 255, shape: 'diamond', hp: 1 },
      ],
      motes: [
        { x: 925, y: 455 },
      ],
    },
  ];

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = LEVELS;
  } else {
    root.PrismSling = root.PrismSling || {};
    root.PrismSling.LEVELS = LEVELS;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
