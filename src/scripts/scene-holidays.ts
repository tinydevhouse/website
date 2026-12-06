export const holidayPreviews = {
  christmas: { label: 'Christmas', month: 11, t: 17, wx: 'snow', temp: -3 },
  'new-year': { label: 'New Year’s', month: 0, t: 0, wx: 'clear', temp: -3 },
  valborg: { label: 'Valborg', month: 3, t: 21, wx: 'clear', temp: 8 },
  midsummer: { label: 'Midsummer', month: 5, t: 15, wx: 'partly', temp: 18 },
} as const;

type Holiday = keyof typeof holidayPreviews;
type HolidayScene = Holiday | 'embers';

// The caller passes the date and hour shown by the cottage's local clock.
export function holidayAt(
  year: number,
  month: number,
  day: number,
  hour: number
): HolidayScene | null {
  if (
    (month === 11 && day === 31 && hour >= 23 + 55 / 60) ||
    (month === 0 && day === 1 && hour < 10 / 60)
  )
    return 'new-year';
  if (month === 11 && day === 24 && hour >= 15) return 'christmas';
  if (month === 3 && day === 30 && hour >= 18) return hour < 23 ? 'valborg' : 'embers';
  if (month === 5 || month === 6) {
    const weekday = new Date(Date.UTC(year, 5, 19)).getUTCDay();
    const eve = 19 + ((5 - weekday + 7) % 7);
    const daysSinceEve = (Date.UTC(year, month, day) - Date.UTC(year, 5, eve)) / 86400000;
    if (daysSinceEve >= 0 && daysSinceEve < 7) return 'midsummer';
  }
  return null;
}

type Color = string | number[];
type Paint = (color: Color, x: number, y: number, width?: number, height?: number) => void;
type Landscape = {
  width: number;
  height: number;
  horizon: number;
  shore: Int16Array;
  houseX: number;
  grade: (color: string) => number[];
};

const sleigh = [
  '.......rr......................b..b..',
  '......rrrw.....................b.b...',
  '......wwww......................bb...',
  '...g...fww.....................bbbo..',
  '..ggg.rrrr.....................bb....',
  '..ggg.rrrrr....ggggggg......bbbbbb...',
  'r..rrrrrrrrrr.g.......gg..bbbbbbbb...',
  '.rrrrrrrrrrr..............bb...bb....',
  '..rrrrrrrrr..............bb.....bb...',
  '.g........g..g..........b........b...',
  '..ggggggggggg........................',
];
const sleighColors: Record<string, string> = {
  r: '#c86268',
  w: '#e5e3eb',
  b: '#9a7c74',
  o: '#e7aa81',
  f: '#d8a997',
  g: '#d0ac72',
};

function paintSleigh(paint: Paint, scene: Landscape, frame: number, calm: boolean) {
  const { width, horizon } = scene;
  const cycle = frame % 480;
  // A brief flyby roughly once a minute, with a still silhouette in reduced motion.
  if (!calm && cycle >= 180) return;
  const x = calm ? width * 0.58 : -38 + (cycle / 180) * (width + 38);
  const y = horizon * 0.34 + (calm ? 0 : Math.sin(cycle / 18) * 2);
  sleigh.forEach((row, dy) => {
    [...row].forEach((part, dx) => {
      if (part !== '.') paint(sleighColors[part], x + dx, y + dy);
    });
  });
}

function paintPole(paint: Paint, scene: Landscape) {
  const { width, height, shore, houseX, grade } = scene;
  const x = Math.max(12, Math.min(width - 15, houseX + 54));
  const y = Math.min(height - 17, shore[x] + 13);
  const leaf = grade('#47794a');
  const lightLeaf = grade('#77a55f');
  paint(grade('#536649'), x - 5, y, 14);
  paint(grade('#92795f'), x, y - 25, 2, 25);
  paint(leaf, x - 1, y - 27, 3, 24);
  paint(leaf, x - 10, y - 20, 22, 2);
  paint(lightLeaf, x - 9, y - 21, 20);
  for (const ring of [x - 8, x + 7]) {
    paint(leaf, ring, y - 19, 1, 3);
    paint(lightLeaf, ring - 1, y - 16, 3);
    paint(leaf, ring - 2, y - 15, 1, 4);
    paint(leaf, ring + 2, y - 15, 1, 4);
    paint(leaf, ring - 1, y - 11, 3);
    paint(grade('#e6c6d9'), ring - 2, y - 13);
    paint(grade('#f9e3a9'), ring + 2, y - 15);
  }
  for (const [dx, dy] of [
    [-5, -20],
    [0, -26],
    [3, -21],
    [0, -14],
    [1, -8],
  ]) {
    paint(grade('#f3e7d0'), x + dx, y + dy);
  }
}

function reflect(
  paint: Paint,
  scene: Landscape,
  context: CanvasRenderingContext2D,
  x: number,
  color: string,
  strength: number,
  frame: number,
  nearShore = false
) {
  const { horizon, shore } = scene;
  for (let i = 1; i < 13; i++) {
    const y = nearShore ? shore[x] - 3 - i * 2 : horizon + 3 + i * 2;
    const start = Math.round(x + Math.sin(i * 2 + frame * 0.07) * (2 + i * 0.35));
    const length = 2 + (i % 4);
    const end = start + length - 1;
    if (start < 0 || end >= shore.length || y < horizon + 3) continue;
    if (y >= shore[start] - 1 || y >= shore[end] - 1) continue;
    context.globalAlpha = strength * (1 - i / 13);
    paint(color, start, y, length);
  }
  context.globalAlpha = 1;
}

function paintBonfire(
  paint: Paint,
  scene: Landscape,
  context: CanvasRenderingContext2D,
  frame: number,
  fire: boolean
) {
  const { width, height, shore, houseX, grade } = scene;
  const x = Math.min(width - 12, Math.max(12, houseX - 32));
  const y = Math.min(height - 12, shore[x] + 3);
  const glow = fire ? 0.9 + 0.1 * Math.sin(frame * 0.42) : 0.3;
  reflect(paint, scene, context, x, '#eda87b', glow * 0.35, frame, true);
  const halo = context.createRadialGradient(x, y - 2, 0, x, y - 2, 16);
  halo.addColorStop(0, `rgba(248,156,88,${glow * 0.24})`);
  halo.addColorStop(1, 'rgba(248,156,88,0)');
  context.fillStyle = halo;
  context.fillRect(x - 16, y - 18, 32, 32);
  paint(grade('#594234'), x - 6, y, 13, 2);
  paint(grade('#83604d'), x - 5, y - 1, 10);
  paint('#c66b53', x - 4, y - 1, 8);
  if (!fire) return;
  paint('#cf6750', x - 4, y - 5, 9, 4);
  paint('#ee9d60', x - 3, y - 8, 7, 6);
  paint('#f4ba76', x - 1, y - 12 - Math.round(glow * 2), 3, 10);
  paint('#f8dfaa', x - 1, y - 5, 3, 3);
  paint('#e48560', x + 2, y - 10 + Math.round(Math.sin(frame * 0.55) * 2), 2, 5);
  for (let i = 0; i < 4; i++) {
    const age = ((frame + i * 6) % 25) / 25;
    context.globalAlpha = (1 - age) * 0.65;
    paint('#f4ba76', x + Math.sin(age * 5 + i) * (1 + age * 5), y - 11 - age * 11);
  }
  context.globalAlpha = 1;
}

function paintFireworks(
  paint: Paint,
  scene: Landscape,
  context: CanvasRenderingContext2D,
  frame: number,
  calm: boolean
) {
  const colors = ['#e7bd89', '#c4b8dd', '#e4a4b1'];
  for (let i = 0; i < colors.length; i++) {
    const age = calm ? 0.38 + i * 0.13 : ((frame + 18 + i * 33) % 104) / 53;
    if (age >= 1) continue;
    const x = scene.width * (0.25 + 0.17 * i);
    const y = scene.horizon * (i === 1 ? 0.43 : 0.53);
    const radius = Math.min(scene.width * 0.12, 19) * (1 - (1 - age) ** 2);
    const opacity = 0.8 * (1 - age ** 2);
    const color = colors[i];
    reflect(paint, scene, context, Math.round(x), color, opacity * 0.25, frame);
    for (let j = 0; j < 15; j++) {
      const angle = (j * Math.PI * 2) / 15 + i;
      const distance = radius * (j % 3 === 0 ? 0.7 : 1);
      const px = x + Math.cos(angle) * distance;
      const py = y + Math.sin(angle) * distance + age ** 2 * 5;
      context.globalAlpha = opacity;
      paint(color, px, py);
      context.globalAlpha = opacity * 0.38;
      paint(color, x + (px - x) * 0.83, y + (py - y) * 0.83);
    }
    context.globalAlpha = 1;
  }
}

export function drawHoliday(
  holiday: HolidayScene,
  paint: Paint,
  scene: Landscape,
  context: CanvasRenderingContext2D,
  frame: number,
  calm: boolean
) {
  const beat = calm ? 0 : frame;
  switch (holiday) {
    case 'christmas':
      return paintSleigh(paint, scene, beat, calm);
    case 'new-year':
      return paintFireworks(paint, scene, context, beat, calm);
    case 'midsummer':
      return paintPole(paint, scene);
    case 'valborg':
    case 'embers':
      return paintBonfire(paint, scene, context, beat, holiday === 'valborg');
  }
}
