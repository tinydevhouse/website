/**
 * The site's pixel icons. Each character is one 2px cell; '.' is empty and 'x' follows the text colour.
 * The other colours come from the scene, and light falls from the top left, as it does there.
 */
const COLORS: Record<string, string> = {
  x: 'currentColor',
  // sun, moon, autumn
  l: '#fdeebb',
  y: '#f3c95c',
  Y: '#e3a92f',
  o: '#e0843f',
  r: '#c24d47',
  // snow and clouds
  w: '#ffffff',
  u: '#dfe5fb',
  v: '#b8c6e2',
  V: '#93a9cf',
  // water and glass
  b: '#9cc0ee',
  c: '#eaf0fd',
  // leaves
  g: '#b4d951',
  G: '#8abe40',
  h: '#58904c',
  H: '#437746',
  // blossom
  q: '#fff0f8',
  p: '#f5bde6',
  P: '#e797a6',
  // wood
  t: '#b28260',
  T: '#785448',
};
const CELL = 2;

const paint = (rows: string[]) => {
  const columns = Math.max(...rows.map((row) => row.length));
  const cells = rows.flatMap((row, y) =>
    // neighbouring cells of one colour become a single rectangle, so no seams can show between them
    [...row.matchAll(/([^.])\1*/g)].map(
      (run) =>
        `<rect fill="${COLORS[run[1]]}" x="${run.index}" y="${y}" width="${run[0].length}" height="1"/>`
    )
  );
  return `<svg width="${columns * CELL}" height="${rows.length * CELL}" viewBox="0 0 ${columns} ${rows.length}" shape-rendering="crispEdges" aria-hidden="true" focusable="false">${cells.join('')}</svg>`;
};

const recolor = (rows: string[], colors: Record<string, string>) =>
  rows.map((row) => row.replace(/[123]/g, (tone) => colors[tone]));

const TREE = [
  '................',
  '.....1122.......',
  '...11112222.....',
  '..1111221222....',
  '.1112221112223..',
  '.1122211112223..',
  '112221112222233.',
  '122211222222333.',
  '122222222233333.',
  '.2222332233333..',
  '..23333T33333...',
  '...33..TT.33....',
  '.......TT.......',
  '......tTT.......',
  '......tTT.......',
  '.....ttTTT......',
];
const tree = (light: string, mid: string, dark: string, ground = '') => {
  const rows = recolor(TREE, { 1: light, 2: mid, 3: dark });
  return paint(ground ? [...rows.slice(0, -1), ground] : rows);
};

const CLOUD = [
  '......111.......',
  '....111111......',
  '...11111112.....',
  '...1111112211...',
  '.11111112211112.',
  '1111111111111122',
  '1111221111222222',
  '.22222222222233.',
  '..333333333333..',
];
const EMPTY = '................';
const whiteCloud = recolor(CLOUD, { 1: 'w', 2: 'u', 3: 'v' });
const greyCloud = recolor(CLOUD, { 1: 'u', 2: 'v', 3: 'V' });

export const SEARCH_ICON = paint([
  '...xxxx......',
  '.xxbbbbxx....',
  '.xbccbbbx....',
  'xbccbbbbbx...',
  'xbcbbbbbbx...',
  'xbbbbbbbbx...',
  'xbbbbbbbbx...',
  '.xbbbbbbx....',
  '.xxbbbbxx....',
  '...xxxxxtt...',
  '........ttT..',
  '.........ttT.',
  '..........TT.',
]);

export const SUN_ICON = paint([
  '......x......',
  '......x......',
  '..x.......x..',
  '....xxxxx....',
  '...xlyyyyx...',
  '...xyyyyyx...',
  'xx.xyyyyYx.xx',
  '...xyyyyYx...',
  '...xyyYYYx...',
  '....xxxxx....',
  '..x.......x..',
  '......x......',
  '......x......',
]);

export const MOON_ICON = paint([
  '.....lll.....',
  '...llll......',
  '..lllyy......',
  '.lllyy.......',
  '.llyyy.......',
  '.llyyy.......',
  '.llyyyy......',
  '.llyyyyy...Y.',
  '.lllyyyyyyyY.',
  '..llyyyyyyY..',
  '...lyyyyYY...',
  '.....YYY.....',
  '.............',
]);

export const SCENE_ICONS: Record<string, string> = {
  winter: paint([
    '.......w........',
    '......wwu.......',
    '......wuH.......',
    '.....wwuHH......',
    '....wwhhHHH.....',
    '......whH.......',
    '....wwwuHHH.....',
    '...wwuhhhHHH....',
    '..wwhhhhhHHHH...',
    '.....wwuHH......',
    '...wwwuuhHHH....',
    '..wwuhhhhhHHH...',
    '.wwhhhhhhHHHHH..',
    '.......tT.......',
    '.......tT.......',
    '..wwwwwwwwwwuu..',
  ]),
  spring: tree('q', 'p', 'P', '.p...ttTTT..p...'),
  summer: tree('g', 'G', 'h'),
  autumn: tree('y', 'Y', 'o', '.o.Y.ttTTT.o.Y..'),
  clear: paint([
    '.......YY.......',
    '..YY...YY...YY..',
    '..YY........YY..',
    EMPTY,
    '......yyyy......',
    '.....llyyyy.....',
    '....llyyyyyy....',
    'YY..lyyyyyyY..YY',
    'YY..yyyyyyyY..YY',
    '....yyyyyyYY....',
    '.....yyyYYY.....',
    '......YYYY......',
    EMPTY,
    '..YY........YY..',
    '..YY...YY...YY..',
    '.......YY.......',
  ]),
  partly: paint([
    EMPTY,
    '.........yyyy...',
    '........lyyyyy..',
    '.......llyyyyyY.',
    '.......lyyyyyyY.',
    '.....www.yyyyYY.',
    '...wwwwww.yyYYY.',
    '..wwwwwwwu.YYY..',
    '..wwwwwwuuww....',
    'wwwwwwwuuwwwu...',
    'wwwwwwwwwwwwuu..',
    'wwwuuwwwwuuuuuu.',
    '.uuuuuuuuuuuvv..',
    '..vvvvvvvvvv....',
    EMPTY,
    EMPTY,
  ]),
  overcast: paint([EMPTY, EMPTY, EMPTY, ...greyCloud, EMPTY, EMPTY, EMPTY, EMPTY]),
  rain: paint([
    ...greyCloud,
    EMPTY,
    '...b...b...b....',
    '..b...b...b.....',
    EMPTY,
    '.....b...b...b..',
    '....b...b...b...',
    EMPTY,
  ]),
  snow: paint([
    ...whiteCloud,
    EMPTY,
    '..ww.....ww.....',
    '..ww.....ww.....',
    EMPTY,
    '.....ww.....ww..',
    '.....ww.....ww..',
    EMPTY,
  ]),
  fog: paint([
    EMPTY,
    ...whiteCloud.slice(0, 7),
    EMPTY,
    'uuuuuuuuuu.uuuuu',
    EMPTY,
    '..vvvv.vvvvvvvvv',
    EMPTY,
    'uuuuuuu.uuuuuu..',
    EMPTY,
    EMPTY,
  ]),
};
