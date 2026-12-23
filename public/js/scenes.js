// Every picture on the site is a drawing made here and then set in letters.
// Coordinates run 0-100 across; the height follows the shape of the canvas.
// A layer is [tone, life, paint]. Tones: 0 text, 1 sodium, 2 copper, 3 barium, 4 strontium, -1 cuts a hole.
// Life: 0 still, 1 falls like rain, 2 sways, 3 twinkles, 4 pulses outward.
const T = Math.PI * 2;
const poly = (g, ...p) => { g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); };
const disc = (g, x, y, rx, ry = rx) => { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, T); g.fill(); };
const ring = (g, x, y, rx, ry, w) => { g.lineWidth = w; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, T); g.stroke(); };
const path = (g, w, ...p) => { g.lineWidth = w; g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); };
const grey = (g, v) => { const c = `rgb(${v},${v},${v})`; g.fillStyle = c; g.strokeStyle = c; };
// Fixed positions, so a picture is the same on every visit.
const spots = (n, seed) => Array.from({ length: n }, (_, i) => [((i * 61.8 + seed * 17) % 100), ((i * 37.7 + seed * 29) % 100)]);

export const PICTURES = [
  {
    name: "cat", line: "The cat had the better seat.",
    alt: "A cat sitting on a roof ridge in front of a full moon.",
  },
  {
    name: "umbrella", line: "Two of us, one dry shoulder.",
    alt: "Two people sharing one umbrella in heavy rain.",
  },
  {
    name: "kite", line: "Nobody told the wind.",
    alt: "A small figure on a hill holding a kite that has pulled far away.",
  },
];

const SCENES = {
  cat: [
    [0, 3, (g) => { grey(g, 150); for (const [x, y] of spots(26, 3)) disc(g, x, y * 0.6, 1.1); }],
    [1, 0, (g) => {
      disc(g, 54, 36, 31);
      grey(g, 130);
      disc(g, 40, 26, 6, 5); disc(g, 71, 40, 5, 6); disc(g, 60, 17, 4, 3); disc(g, 36, 45, 4, 3);
    }],
    [-1, 0, (g) => {
      // Sitting cat seen from the front: wide haunches, narrow shoulders, two clear ears.
      g.save(); g.translate(16, 19.5); g.scale(0.72, 0.72);
      g.beginPath(); g.moveTo(45, 41); g.bezierCurveTo(45, 50, 35, 54, 35, 68); g.lineTo(67, 68); g.bezierCurveTo(67, 54, 57, 50, 57, 41); g.fill();
      disc(g, 51, 35, 11, 8.4);
      poly(g, [40.2, 35], [39.4, 17.5], [50, 28]);
      poly(g, [61.8, 35], [62.6, 17.5], [52, 28]);
      g.lineWidth = 4.2; g.lineCap = "round"; g.beginPath(); g.moveTo(64, 65); g.bezierCurveTo(82, 67, 80, 50, 73, 48); g.stroke();
      g.restore();
    }],
    [1, 3, (g) => { disc(g, 49.4, 44.6, 1.3); disc(g, 56, 44.6, 1.3); }],
    [2, 0, (g) => {
      grey(g, 150);
      poly(g, [0, 86], [22, 68], [84, 68], [100, 82], [100, 100], [0, 100]);
      grey(g, 235);
      path(g, 2.4, [22, 68], [84, 68]);
      path(g, 2, [0, 86], [22, 68]);
      path(g, 2, [84, 68], [100, 82]);
    }],
    [-1, 0, (g) => { for (let y = 74; y < 100; y += 6) path(g, 1.3, [0, y], [100, y]); }],
    [0, 0, (g) => { grey(g, 220); g.fillRect(84, 52, 9, 24); grey(g, 255); g.fillRect(82, 50, 13, 3.5); }],
  ],
  umbrella: [
    [2, 1, (g) => { grey(g, 190); for (const [x, y] of spots(150, 5)) path(g, 1.3, [x, y * 0.9], [x - 2.4, y * 0.9 + 8]); }],
    [-1, 0, (g) => { poly(g, [15, 42], [85, 42], [78, 100], [18, 100]); disc(g, 50, 41, 39, 31); }],
    [1, 0, (g) => {
      g.beginPath(); g.ellipse(50, 42, 37, 29, 0, Math.PI, 0); g.fill();
      grey(g, 120);
      g.lineWidth = 1.7;
      for (const rx of [12, 25]) { g.beginPath(); g.ellipse(50, 42, rx, 29, 0, Math.PI, 0); g.stroke(); }
    }],
    [-1, 0, (g) => { for (let i = 0; i < 4; i++) disc(g, 22.2 + i * 18.5, 43, 8.4, 4.4); }],
    [0, 0, (g) => { path(g, 1.8, [50, 8], [50, 14]); path(g, 1.8, [50, 40], [50, 66]); }],
    [0, 0, (g) => {
      disc(g, 41, 53, 5); disc(g, 58.5, 57, 4.6);
      grey(g, 225);
      // Two coats that touch at the shoulder; one hand reaches the handle.
      g.beginPath(); g.moveTo(41, 59); g.bezierCurveTo(31, 59, 32, 70, 29, 88); g.lineTo(50, 88); g.bezierCurveTo(50, 72, 50, 60, 41, 59); g.fill();
      g.beginPath(); g.moveTo(59, 63); g.bezierCurveTo(51, 63, 51, 74, 51, 88); g.lineTo(70, 88); g.bezierCurveTo(67, 74, 67, 64, 59, 63); g.fill();
      grey(g, 160);
      for (const x of [35, 43, 55, 63]) g.fillRect(x, 88, 3, 10);
    }],
    [-1, 0, (g) => path(g, 1.6, [50.6, 68], [50.6, 90])],
  ],
  kite: [
    [0, 2, (g) => { grey(g, 95); disc(g, 22, 16, 13, 4); disc(g, 31, 13, 9, 5); disc(g, 86, 47, 12, 3.6); disc(g, 79, 44, 7, 4); }],
    [2, 0, (g) => {
      grey(g, 165);
      g.beginPath(); g.moveTo(0, 78); g.bezierCurveTo(22, 62, 42, 74, 62, 84); g.bezierCurveTo(78, 90, 90, 88, 100, 82); g.lineTo(100, 100); g.lineTo(0, 100); g.fill();
      grey(g, 80);
      for (let i = 0; i < 6; i++) path(g, 1.6, [0, 84 + i * 5], [30, 76 + i * 5], [66, 90 + i * 5], [100, 88 + i * 5]);
    }],
    [0, 2, (g) => { grey(g, 200); g.lineWidth = 1; g.beginPath(); g.moveTo(26, 58); g.quadraticCurveTo(48, 58, 65, 33); g.stroke(); }],
    [1, 2, (g) => { poly(g, [70, 3], [87, 17], [65, 40], [54, 14]); }],
    [4, 2, (g) => { poly(g, [70, 3], [69, 17], [54, 14]); poly(g, [69, 17], [87, 17], [65, 40]); }],
    [1, 2, (g) => {
      g.lineWidth = 1.5; g.beginPath(); g.moveTo(65, 40); g.bezierCurveTo(74, 48, 58, 54, 70, 62); g.stroke();
      poly(g, [66, 46], [72, 43], [72, 50]); poly(g, [60, 53], [66, 51], [65, 57]); poly(g, [67, 63], [73, 59], [73, 66]);
    }],
    [0, 0, (g) => { disc(g, 17, 49, 3.6); poly(g, [14, 54], [20, 54], [22, 65], [12, 65]); path(g, 2.4, [18, 56], [27, 58]); path(g, 2.4, [14, 65], [11, 74]); path(g, 2.4, [20, 65], [21, 73]); }],
  ],

  // Emblems for the pages of the app, drawn for a 100 x 58 space.
  burst: [
    [1, 4, (g) => {
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * T;
        const r = 25 + (i % 2) * 5;
        g.lineWidth = 2; g.beginPath(); g.moveTo(50 + Math.cos(a) * 10, 27 + Math.sin(a) * 10);
        g.quadraticCurveTo(50 + Math.cos(a) * r, 27 + Math.sin(a) * r * 0.86, 50 + Math.cos(a) * r * 1.2, 30 + Math.sin(a) * r * 0.9); g.stroke();
      }
    }],
    [0, 3, (g) => disc(g, 50, 27, 5)],
  ],
  quote: [
    [1, 0, (g) => {
      for (const x of [30, 56]) { disc(g, x + 6, 33, 9.5); g.lineWidth = 6; g.beginPath(); g.moveTo(x, 33); g.quadraticCurveTo(x, 17, x + 12, 13); g.stroke(); }
    }],
    [0, 3, (g) => { grey(g, 170); path(g, 2.4, [24, 51], [76, 51]); }],
  ],
  squares: [
    [0, 3, (g) => { grey(g, 200); for (let i = 0; i <= 5; i++) path(g, 1.6, [22 + i * 11.2, 6], [22 + i * 11.2, 51]); for (let i = 0; i <= 4; i++) path(g, 1.6, [22, 6 + i * 11.2], [78, 6 + i * 11.2]); }],
    [1, 0, (g) => g.fillRect(46.4, 19.2, 7.6, 7.6)],
  ],
  frame: [
    [0, 0, (g) => { g.lineWidth = 3; g.strokeRect(22, 5, 56, 46); }],
    [1, 4, (g) => disc(g, 62, 19, 6)],
    [2, 0, (g) => { grey(g, 200); poly(g, [26, 47], [41, 23], [53, 40], [60, 32], [74, 47]); }],
  ],
  plug: [
    [0, 0, (g) => { g.fillRect(44, 14, 20, 28); disc(g, 44, 28, 8, 14); }],
    [1, 3, (g) => { g.fillRect(64, 18, 14, 4.5); g.fillRect(64, 33, 14, 4.5); }],
    [2, 4, (g) => { g.lineWidth = 3.4; g.beginPath(); g.moveTo(37, 28); g.bezierCurveTo(22, 28, 30, 50, 16, 50); g.stroke(); }],
  ],
  slip: [
    [0, 0, (g) => { grey(g, 235); g.lineWidth = 2.4; g.beginPath(); g.moveTo(34, 52); g.lineTo(34, 5); g.lineTo(66, 5); g.lineTo(66, 52); for (let i = 0; i < 4; i++) { g.lineTo(62 - i * 8, 46); g.lineTo(58 - i * 8, 52); } g.stroke(); }],
    [0, 3, (g) => { grey(g, 170); path(g, 2, [40, 14], [60, 14]); path(g, 2, [40, 21], [55, 21]); path(g, 2, [40, 28], [58, 28]); }],
    [3, 0, (g) => path(g, 3.4, [40, 37], [60, 37])],
  ],
  tally: [
    [0, 0, (g) => { for (let i = 0; i < 4; i++) path(g, 3.6, [28 + i * 9, 8], [27 + i * 9, 49]); }],
    [1, 3, (g) => path(g, 3.6, [19, 41], [64, 17])],
    [0, 0, (g) => { grey(g, 200); path(g, 3.6, [76, 8], [75, 49]); }],
  ],
  eye: [
    [0, 0, (g) => { g.lineWidth = 3; g.beginPath(); g.moveTo(15, 29); g.quadraticCurveTo(50, -8, 85, 29); g.quadraticCurveTo(50, 66, 15, 29); g.stroke(); }],
    [2, 4, (g) => ring(g, 50, 29, 11, 11, 4.4)],
    [0, 0, (g) => disc(g, 50, 29, 4.6)],
  ],
  chain: [
    [0, 0, (g) => { g.lineWidth = 5.4; g.beginPath(); g.ellipse(38, 29, 20, 11.5, 0, 0, T); g.stroke(); }],
    [1, 0, (g) => { g.lineWidth = 5.4; g.beginPath(); g.ellipse(63, 29, 20, 11.5, 0, 0, T); g.stroke(); }],
    [0, 0, (g) => { g.lineWidth = 5.4; g.beginPath(); g.ellipse(38, 29, 20, 11.5, 0, -0.95, 0.12); g.stroke(); }],
  ],
  book: [
    [0, 0, (g) => { g.lineWidth = 2.8; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(50, 13); g.quadraticCurveTo(50 + s * 14, 3, 50 + s * 33, 9); g.lineTo(50 + s * 33, 46); g.quadraticCurveTo(50 + s * 14, 40, 50, 50); g.closePath(); g.stroke(); } }],
    [1, 3, (g) => { grey(g, 210); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) path(g, 2, [50 + s * 8, 18 + i * 8], [50 + s * 26, 15 + i * 8]); }],
  ],
  lost: [
    [1, 2, (g) => { g.lineWidth = 6; g.beginPath(); g.arc(50, 18, 11, Math.PI, T * 0.62 + Math.PI * 0.5); g.lineTo(50, 38); g.stroke(); }],
    [0, 3, (g) => disc(g, 50, 49, 3.6)],
  ],
  sun: [
    [1, 0, (g) => { g.beginPath(); g.arc(50, 50, 22, Math.PI, 0); g.fill(); }],
    [1, 4, (g) => { for (let i = 0; i <= 12; i++) { const a = Math.PI + (i / 12) * Math.PI; path(g, 2, [50 + Math.cos(a) * 27, 50 + Math.sin(a) * 27], [50 + Math.cos(a) * (i % 2 ? 37 : 46), 50 + Math.sin(a) * (i % 2 ? 37 : 46)]); } }],
    [0, 1, (g) => { grey(g, 200); path(g, 1.8, [2, 52.5], [98, 52.5]); grey(g, 130); path(g, 1.6, [20, 56.5], [80, 56.5]); }],
  ],
};

const cache = new Map();
// Returns [{ x, y, v, tone, life }] in pixels, one entry for each letter the picture needs.
export function cellsOf(name, width, height, cell) {
  const id = `${name}/${width}/${height}/${cell}`;
  if (cache.has(id)) return cache.get(id);
  const cols = Math.max(1, Math.floor(width / cell));
  const rows = Math.max(1, Math.floor(height / cell));
  const S = 4;
  const c = Object.assign(document.createElement("canvas"), { width: cols * S, height: rows * S });
  const g = c.getContext("2d", { willReadFrequently: true });
  const map = new Map();
  for (const [tone, life, paint] of SCENES[name] ?? SCENES.lost) {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, c.width, c.height);
    g.setTransform(c.width / 100, 0, 0, c.width / 100, 0, 0);
    grey(g, 255);
    g.lineCap = "butt";
    paint(g);
    const px = g.getImageData(0, 0, c.width, c.height).data;
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        let sum = 0;
        for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const k = ((y * S + j) * c.width + x * S + i) * 4; sum += px[k] * px[k + 3]; }
        const v = sum / (S * S * 65025);
        if (v < (tone < 0 ? 0.42 : 0.17)) continue;
        const at = y * cols + x;
        if (tone < 0) map.delete(at);
        else map.set(at, { x: (x + 0.5) * cell, y: (y + 0.5) * cell, v: Math.min(1, v * 1.15), tone, life });
      }
    }
  }
  // Reading order, so the caption runs through its own picture line by line.
  const out = [...map.values()].sort((a, b) => a.y - b.y || a.x - b.x);
  if (cache.size > 40) cache.clear();
  cache.set(id, out);
  return out;
}

export const cellSize = (width) => (width > 420 ? 9.5 : width > 270 ? 6.6 : width > 200 ? 5.8 : 4.4);
