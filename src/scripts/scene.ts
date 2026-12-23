/* eslint-disable */
// @ts-nocheck
import { MOON_ICON, SCENE_ICONS, SUN_ICON } from '../utils/pixel-icons';
/**
 * The living scene: the pixel-art picture behind every page, and the small control that lets a visitor
 * wind its clock and change its season and weather.
 *
 * Ported as-is from the design prototype, so it is dense and untyped. It is self-contained: it reads a few
 * elements by id (scene, cv, bubble, mock, preview, dial, pvAP, pvSeason, pvWx, pvLive) and sets `data-tone`
 * on <html>, which is what switches the Catppuccin flavour. Nothing on screen states a time or a place, and
 * live weather falls back to a date-based simulation when offline.
 */
export function mountScene() {
  if (
    !document.getElementById('scene') ||
    document.getElementById('scene').dataset.ready === 'true'
  )
    return;
  document.getElementById('scene').dataset.ready = 'true';

  document.querySelectorAll('[data-ico]').forEach((b) => {
    b.innerHTML = SCENE_ICONS[b.dataset.ico];
  });

  /* the scene control opens from the sun or moon slot, and closes on Escape or a click outside it */
  const openCtl = (on) => {
    document.getElementById('preview').hidden = !on;
    document.getElementById('mock').setAttribute('aria-expanded', String(on));
  };
  document
    .getElementById('mock')
    .addEventListener('click', () => openCtl(document.getElementById('preview').hidden));
  document.addEventListener('click', (e) => {
    if (!e.target.closest('#preview, #mock')) openCtl(false);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') openCtl(false);
  });

  /* ===== the house clock, live conditions and seasonal fallback ===== */
  // Stable fallback until the forecast arrives, or if it is unavailable.
  const TYPICAL_M = [-1, -1, 2, 7, 12, 16, 18, 17, 13, 8, 4, 0];
  function madeUp(day, month) {
    const h = hash(day * 31 + month, 77),
      cold = month === 11 || month < 2;
    const table = cold
      ? [
          ['clear', 0.2],
          ['partly', 0.25],
          ['overcast', 0.25],
          ['snow', 0.2],
          ['fog', 0.1],
        ]
      : [
          ['clear', 0.3],
          ['partly', 0.35],
          ['overcast', 0.15],
          ['rain', 0.15],
          ['fog', 0.05],
        ];
    let acc = 0,
      wx = 'partly';
    for (const [k, p] of table) {
      acc += p;
      if (h < acc) {
        wx = k;
        break;
      }
    }
    let temp = TYPICAL_M[month] + (hash(day, month + 5) - 0.5) * 8;
    if (wx === 'snow') temp = Math.min(temp, 0);
    return { wx, temp };
  }
  // rough sunrise and sunset per month, for a northern house
  const SUN = [
    [8.7, 15.9],
    [7.7, 17.1],
    [6.4, 18.2],
    [6.0, 20.3],
    [4.9, 21.4],
    [4.2, 22.2],
    [4.6, 22.0],
    [5.6, 20.9],
    [6.7, 19.5],
    [7.8, 18.1],
    [7.9, 15.9],
    [8.6, 15.5],
  ];
  // Keep the clock and UI on their normal schedule. Only the landscape is tinted.
  const LIGHT = {
    winter: { sky: ['#899fbe', '#a8bbce', '#c4d0db', '#eee5db'], gain: [0.83, 0.87, 0.94], sun: [247, 232, 199], strength: 0.67 },
    spring: { sky: ['#88a8da', '#a9c5e5', '#cddfee', '#edf1ee'], gain: [0.94, 0.96, 0.97], sun: [255, 238, 184], strength: 0.86 },
    summer: { sky: ['#7aa2ee', '#a0bef4', '#c8d9fa', '#eaf0fd'], gain: [1, 1, 1], sun: [255, 232, 150], strength: 1 },
    autumn: { sky: ['#8496b4', '#a4b2c7', '#c7ccd1', '#eadac7'], gain: [0.9, 0.85, 0.81], sun: [249, 213, 163], strength: 0.72 },
  };
  const WX = {
    clear: { label: 'clear', cover: 0.06, gloom: 0 },
    partly: { label: 'some cloud', cover: 0.4, gloom: 0.12 },
    overcast: { label: 'overcast', cover: 1, gloom: 0.7 },
    rain: { label: 'rain', cover: 1, gloom: 0.85 },
    snow: { label: 'snow', cover: 0.95, gloom: 0.55 },
    fog: { label: 'fog', cover: 0.6, gloom: 0.7 },
  };
  const SEASON = [
    'winter',
    'winter',
    'spring',
    'spring',
    'spring',
    'summer',
    'summer',
    'summer',
    'autumn',
    'autumn',
    'autumn',
    'winter',
  ];
  const scene = { live: true, t: 12, month: 11, wx: 'overcast', temp: 5 };
  let auroraNight = false;
  let skatingDay = false;
  const clockFmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Stockholm',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    month: '2-digit',
    day: '2-digit',
    hour12: false,
  });
  // Only the freezing point and chimney-smoke threshold affect the artwork.
  const sceneTemps = { freezing: -1, zero: 0, cool: 5, mild: 12 };
  let forecast = null;
  let todaySun = null;
  const sunHours = (month) => (scene.live && todaySun) || SUN[month];
  let nextCheck = 0;
  async function checkWeather() {
    if (!scene.live || document.hidden || Date.now() < nextCheck) return;
    nextCheck = Date.now() + 5 * 60_000;
    try {
      const response = await fetch('/.netlify/functions/weather', {
        credentials: 'omit',
        signal: AbortSignal.timeout(6500),
      });
      if (!response.ok) return;
      const { wx, cold, days } = await response.json();
      if (!Object.hasOwn(WX, wx) || !Object.hasOwn(sceneTemps, cold) || !Array.isArray(days)) return;
      const expires = Date.now() + 3600_000;
      forecast = { wx, temp: sceneTemps[cold], days, expires };
      nextCheck = expires;
    } catch {
      // The scene stays usable offline. Retry on a subsequent clock tick.
      return;
    }
    if (scene.live) refresh();
  }
  function now() {
    if (scene.live) {
      const p = clockFmt.formatToParts(new Date()),
        get = (k) => +p.find((x) => x.type === k).value;
      scene.t = (get('hour') % 24) + get('minute') / 60;
      scene.month = get('month') - 1;
      const day = get('day');
      const localDay = Date.UTC(get('year'), scene.month, day) / 86400000;
      // One chance per evening, shared by every visit and stable across midnight.
      auroraNight = hash(localDay - (scene.t < 12 ? 1 : 0), 161) < 0.1;
      skatingDay = hash(localDay, 163) < 0.35;
      const date = [get('year'), get('month'), get('day')].join('-');
      const solar = forecast?.days.find((item) => item.date === date);
      todaySun = solar ? [solar.rise, solar.set] : null;
      const w = solar && Date.now() < forecast.expires ? forecast : madeUp(day, scene.month);
      scene.wx = w.wx;
      scene.temp = w.temp;
    }
    return scene;
  }
  const fmtT = (t) =>
    `${String(Math.floor(t) % 24).padStart(2, '0')}:${String(Math.floor((t % 1) * 60 + 1e-6)).padStart(2, '0')}`;
  const smooth = (x) => {
    x = Math.min(1, Math.max(0, x));
    return x * x * (3 - 2 * x);
  };
  function daylight(t, m) {
    const tw = 1.2,
      [r, s] = sunHours(m);
    return Math.min(smooth((t - (r - tw)) / (tw * 2)), smooth((s + tw - t) / (tw * 2)));
  }
  function houseState(t, d) {
    if (t >= 19.5 || t < 0.5) return { left: false, right: true };
    if (t < 6.5) return { left: false, right: false, asleep: true };
    if (d < 0.55) return { left: true, right: true };
    if (t >= 17) return { left: false, right: false };
    return { left: false, right: false };
  }

  /* ===== colour helpers ===== */
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const mix = (A, B, k) => [
    A[0] + (B[0] - A[0]) * k,
    A[1] + (B[1] - A[1]) * k,
    A[2] + (B[2] - A[2]) * k,
  ];
  const css = (A) => `rgb(${A[0] | 0},${A[1] | 0},${A[2] | 0})`;
  const lerpStops = (stops, f) => {
    const n = stops.length - 1,
      x = Math.min(n - 1e-6, Math.max(0, f * n)),
      i = x | 0;
    return mix(stops[i], stops[i + 1], x - i);
  };
  const lum = (A) => A[0] * 0.3 + A[1] * 0.59 + A[2] * 0.11;
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
  const bay = (x, y) => BAYER[(y & 3) * 4 + (x & 3)];
  const hash = (x, y) => {
    let n = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)) | 0;
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  const SKY_N = ['#0d0e1c', '#16182b', '#22253d', '#333857'].map(hex);
  const SKY_G = ['#474c84', '#8d7db6', '#e797a6', '#fcc68f'].map(hex);
  const LIT = hex('#f9d98a'),
    LIT_HI = hex('#fdeebb');

  /* ===== the picture ===== */
  const S = 3,
    NB = 16;
  const phone = () => matchMedia('(max-width: 760px)').matches;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const box = document.getElementById('scene'),
    cv = document.getElementById('cv'),
    g = cv.getContext('2d');
  const skyC = document.createElement('canvas'),
    stratus = document.createElement('canvas'),
    shoreC = document.createElement('canvas'),
    terC = document.createElement('canvas'),
    fogRibbon = document.createElement('canvas');
  const fogLayer = document.createElement('canvas');
  const fog = fogLayer.getContext('2d', { willReadFrequently: true });
  let fogRibbonColor = '';
  let W = 0,
    H = 0,
    frame = 0,
    stat = null,
    statKey = '';

  /* everything that only changes with the time, season or weather is painted once and kept */
  function buildStatic() {
    const sc = now(),
      m = sc.month,
      season = SEASON[m],
      light = LIGHT[season],
      daySky = light.sky.map(hex),
      wx = WX[sc.wx],
      d = daylight(sc.t, m),
      tw = 1 - Math.abs(2 * d - 1);
    const snowy = season === 'winter' && sc.wx === 'snow' && sc.temp <= 0,
      frozen = season === 'winter' && sc.temp < 0;
    const gloom = wx.gloom,
      st = houseState(sc.t, d),
      dark = d < 0.5;
    const grey = mix([26, 28, 42], [168, 174, 192], d);
    const bands = [];
    for (let b = 0; b <= NB; b++) {
      const f = b / NB;
      let c = mix(lerpStops(SKY_N, f), lerpStops(daySky, f), d);
      c = mix(c, lerpStops(SKY_G, f), tw * (0.2 + 0.8 * f) * 0.9 * (1 - gloom * 0.6));
      bands.push(mix(c, grey, gloom * 0.72));
    }
    const HZ = bands[NB];
    // one way to light every object: its day colour sinks to a blue night colour, greys under cloud, warms at dusk
    const T = (h) => {
      const c = typeof h === 'string' ? hex(h) : h;
      const lit = c.map((channel, i) => channel * light.gain[i]);
      let o = mix([c[0] * 0.2 + 12, c[1] * 0.23 + 15, c[2] * 0.33 + 30], lit, d);
      o = mix(o, [lum(o), lum(o), lum(o) * 1.06], gloom * 0.3);
      return mix(o, SKY_G[3], tw * 0.14 * (1 - gloom));
    };

    const yW = Math.round(H * (phone() ? 0.5 : 0.66)),
      below = H - yW; // the far shore: where land meets water. Higher on a phone, so the house clears the speech box.
    const r0 = new Int16Array(W),
      r1 = new Int16Array(W),
      fr = new Int16Array(W),
      forest = new Array(W * 26);
    for (let x = 0; x < W; x++) {
      // Overlapping ridges above the lake, falling away behind the cottage.
      const u = x / W;
      const hill = (center, width) => Math.exp(-(((u - center) / width) ** 2));
      const rough = Math.sin(x * 0.085) * 1.2 + Math.sin(x * 0.23) * 0.6;
      r0[x] = Math.round(
        yW - H * (0.092 + 0.083 * hill(0.19, 0.116) + 0.054 * hill(0.36, 0.088)
          + 0.026 * hill(0.02, 0.07) + 0.031 * hill(0.98, 0.1)) - rough
      );
      r1[x] = Math.round(
        yW - H * (0.057 + 0.054 * hill(0.035, 0.115) + 0.046 * hill(0.31, 0.112)
          + 0.022 * hill(0.56, 0.09)) + rough * 0.5 - hash(x, 189) * 1.6
      );
      fr[x] = Math.round(
        yW +
          below * (0.48 - 0.33 * smooth((x / W - 0.3) / 0.3)) +
          Math.sin(x * 0.045) * H * 0.006 +
          Math.sin(x * 0.013 + 1) * H * 0.008
      );
    }

    // sky, dithered between its bands
    skyC.width = W;
    skyC.height = H;
    const sg = skyC.getContext('2d'),
      sky = sg.createImageData(W, H),
      sd = sky.data;
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const fb = Math.min(NB - 1e-4, (y / yW) * NB),
          b = fb | 0,
          c = bands[fb - b > bay(x, y) ? b + 1 : b],
          o = (y * W + x) * 4;
        sd[o] = c[0];
        sd[o + 1] = c[1];
        sd[o + 2] = c[2];
        sd[o + 3] = 255;
      }
    sg.putImageData(sky, 0, 0);

    // Cache the soft cloud cover for rain, snow and overcast. Integer
    // wave counts keep the strip seamless as it drifts across the sky.
    if (wx.cover > 0.8) {
      stratus.width = 1170;
      stratus.height = Math.ceil(yW * 0.62);
      const clouds = stratus.getContext('2d');
      clouds.fillStyle = css(mix(HZ, T('#8892af'), 0.73));
      for (let x = 0; x < stratus.width; x++) {
        const u = (2 * Math.PI * x) / stratus.width;
        for (let y = 0; y < stratus.height; y++) {
          const v = y + 5 * Math.sin(5 * u + y * 0.035) +
            2 * Math.cos(13 * u - y * 0.09) + Math.sin(25 * u + y * 0.23);
          const density = 1 - v / (yW * 0.55) +
            0.075 * Math.sin(v * 0.36 + 4 * u) + 0.04 * Math.cos(8 * u - v * 0.49);
          const level = Math.round(12 * Math.min(1, density) + ((x + y) % 2) * 0.55);
          if (level <= 0) continue;
          clouds.globalAlpha = level / 13;
          clouds.fillRect(x, y, 1, 1);
        }
      }
    }

    // land and water
    const GROUND = {
      snow: ['#e9eef8', '#cbd6ec', '#ffffff'],
      spring: ['#94bc5b', '#80aa50', '#b3d075'],
      summer: ['#799f61', '#668d54', '#94b776'],
      autumn: ['#b6b674', '#a2a263', '#ccd885'],
      winter: ['#97a47e', '#828f6f', '#b0b992'],
    }[snowy ? 'snow' : season].map(T);
    const farC = mix(T('#526f8a'), HZ, 0.42 + gloom * 0.19),
      farHaze = mix(farC, HZ, 0.55),
      far0 = mix(farC, HZ, 0.44),
      far0Haze = mix(farC, HZ, 0.85);
    const forC = mix(T(season === 'autumn' ? '#4c7256' : '#3e6c5b'), HZ, 0.22),
      forDk = mix(forC, T('#1f3a35'), 0.5),
      snowC = T('#f2f5fb');
    const leafFar = {
      spring: [
        ['#94bf4b', '#70a044'],
        ['#a5c85a', '#80a94c'],
      ],
      summer: [
        ['#679557', '#50794a'],
        ['#779e60', '#5e884f'],
      ],
      autumn: [
        ['#ecba4c', '#d1973a'],
        ['#e0843f', '#c06833'],
        ['#d25f47', '#ad493a'],
        ['#f1d466', '#d6b54e'],
      ],
      winter: [['#928c99', '#7c7684']],
    }[season].map((p) => p.map((c) => mix(T(c), HZ, 0.2)));
    // Paint overlapping stands from the hazy ridge down to the waterline.
    // Row zero is the shore, so the same pixels can be reflected in the lake.
    const frost = mix(snowC, HZ, 0.35);
    for (let layer = 0; layer < 3; layer++) {
      const haze = [0.55, 0.22, 0.06][layer] + gloom * 0.12;
      for (let cx = -4, seed = layer * 1000; cx < W + 6; seed++) {
        const grove = Math.floor((cx + 9) / 21);
        const leafy = layer === 1 && hash(grove, 17) + hash(seed, 19) * 0.5 > 0.56;
        const radius = leafy ? 4 + Math.floor(hash(seed, 6) * 4) : 3 + Math.floor(hash(seed, 6) * 3);
        const rise = 0.5 + 0.5 * Math.sin(cx * 0.068 + layer * 2);
        const height = Math.round([8, 6, 2][layer] + rise * 4 + hash(seed, 7) * [7, 8, 5][layer]);
        const tones = leafFar[Math.floor(hash(grove, 18) * leafFar.length)];
        const light = leafy ? tones[0] : mix(forC, HZ, hash(seed, 8) * 0.2);
        const dark = leafy ? tones[1] : forDk;
        for (let dx = -radius; dx <= radius; dx++) {
          const x = cx + dx;
          if (x < 0 || x >= W) continue;
          const edge = Math.abs(dx) / radius;
          const top = leafy
            ? height - Math.round(radius * (1 - Math.sqrt(1 - edge * edge)) + hash(x, seed))
            : height - Math.round(edge * height * 0.72);
          for (let row = top; row >= 0; row--) {
            const depth = (height - row) / height;
            if (!leafy && dx && row > 2 && (height - row) % 4 === 3 && edge > depth) continue;
            const shade = smooth(depth * 0.85 + dx / radius * 0.24 + hash(x >> 1, row >> 1) * 0.2);
            let color = mix(light, dark, shade);
            if (leafy) color = mix(color, forDk, smooth((depth - 0.48) * 2));
            if (snowy && row === top && hash(x, seed) < 0.55) color = frost;
            forest[row * W + x] = mix(color, HZ, haze);
          }
        }
        cx += Math.max(2, Math.floor(radius * (0.8 + hash(seed, 5) * 0.8)));
      }
    }
    const deep = T(season === 'winter' ? '#526c83' : '#38598f');
    const waterB = bands.map((c) => (frozen ? mix(T('#e2e9f6'), c, 0.3) : mix(c, deep, 0.34)));
    terC.width = W;
    terC.height = H;
    shoreC.width = W;
    shoreC.height = H;
    const c2 = shoreC.getContext('2d'),
      ter = c2.createImageData(W, H),
      td = ter.data;
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        let c = null;
        if (y >= fr[x]) {
          const k = (y - fr[x]) / (H - fr[x] + 1);
          c =
            y === fr[x] || (y === fr[x] + 1 && hash(x, 3) < 0.45)
              ? GROUND[2]
              : hash((x + (y % 3)) >> 2, y) < 0.04 + 0.24 * k * k
                ? GROUND[1]
                : GROUND[0];
        } else if (y >= yW) {
          const k = Math.min(1, (y - yW) / (below * 0.5)),
            fb = Math.min(NB - 1e-4, NB - k * NB * 0.75),
            b = fb | 0;
          c = waterB[fb - b > bay(x, y) ? b + 1 : b];
          // Reflect the painted treeline in broken horizontal strokes.
          const depth = y - yW;
          if (!frozen && depth < 16) {
            const ripple = hash(x >> 3, y);
            const sx = Math.max(0, Math.min(W - 1, x + Math.round((ripple - 0.5) * depth)));
            const reflected = forest[depth * W + sx];
            if (reflected) {
              const strength = (1 - depth / 16) * (0.28 + ripple * 0.45);
              c = mix(c, reflected, strength);
            }
          }
          if (frozen && hash(x >> 2, y) < 0.012) c = T('#b9c6e2');
        } else if (y >= yW - 26 && forest[(yW - 1 - y) * W + x]) {
          c = forest[(yW - 1 - y) * W + x];
        } else if (y >= r1[x]) {
          c = mix(farC, farHaze, smooth((y - r1[x]) / (yW - r1[x])));
        } else if (y >= r0[x]) {
          c = mix(far0, far0Haze, smooth((y - r0[x]) / (yW - r0[x])));
        }
        if (!c) continue;
        const o = (y * W + x) * 4;
        td[o] = c[0];
        td[o + 1] = c[1];
        td[o + 2] = c[2];
        td[o + 3] = 255;
      }
    terC.getContext('2d').putImageData(ter, 0, 0);
    const R = (col, x, y, w = 1, h = 1) => {
      c2.fillStyle = typeof col === 'string' ? col : css(col);
      c2.fillRect(Math.round(x), Math.round(y), w, h);
    };
    const disc = (col, cx, cy, r, cut) => {
      for (let dy = -r; dy <= (cut ? 0 : r); dy++) {
        const hw = Math.floor(Math.sqrt(r * r - dy * dy + 0.6));
        R(col, cx - hw, cy + dy, hw * 2 + 1, 1);
      }
    };

    // the house stands on the rise to the right
    const hx = Math.round(W * 0.7) - 23,
      gy = fr[Math.min(W - 1, hx + 23)];

    // the path from the door down to the edge of the picture
    const pathC = snowy ? T('#cfd8ec') : T('#dcd3ac'),
      pathD = snowy ? T('#b9c5e0') : T('#c6bb90');
    const pathCenter = (k) => hx + 23 - 30 * k - Math.sin(k * 4.4) * 5;
    for (let y = gy + 1; y < H; y++) {
      const k = (y - gy) / (H - gy),
        cx = pathCenter(k),
        w = 3 + k * 8;
      for (let x = Math.round(cx - w / 2); x < cx + w / 2; x++)
        if (x >= 0 && x < W && y > fr[x]) R(hash(x, y) < 0.18 ? pathD : pathC, x, y);
    }

    // when the sun is out, things throw a soft dithered shadow towards us, leaning away from the sun
    const [rise, set] = sunHours(m),
      hours = set - rise,
      sunP = (sc.t - rise) / hours,
      longDay = Math.max(0, Math.min(1, (hours - 7) / 11)),
      center = phone() ? 0.5 : 0.705 + 0.075 * (1 - longDay),
      arcWidth = 0.62 + 0.38 * longDay,
      sunX = W * (center + (phone() ? 0.72 : 0.47) * arcWidth * (sunP - 0.5)),
      // Midwinter noon clears the ridge by just over one solar diameter.
      horizon = r0[Math.floor(center * W)],
      noonY = (horizon - 16) * (1 - longDay) + yW * 0.19 * longDay,
      sunY = horizon - (horizon - noonY) * Math.sin(Math.PI * sunP),
      sunUp = sunP > 0.03 && sunP < 0.97 && gloom < 0.5,
      sunE = Math.max(0.28, (0.93 - sunY / yW) / 0.74),
      shadeC = css(mix(GROUND[1], T('#27304d'), 0.5));
    const shadow = (x0, w, hgt, taper, drop = 0) => {
      if (!sunUp) return;
      const L = Math.min(26, Math.round((hgt * 0.42) / sunE)),
        lean = Math.max(-1.3, Math.min(1.3, ((x0 + w / 2 - sunX) / W) * 3.2));
      c2.fillStyle = shadeC;
      c2.globalAlpha = 0.5 * light.strength * (1 - gloom);
      for (let j = 0; j < L; j++) {
        const ww = taper ? Math.max(1, Math.round(w * (1 - j / L))) : w,
          xs = Math.round(x0 + (w - ww) / 2 + lean * j);
        for (let x = xs; x < xs + ww; x++) {
          if (x < 0 || x >= W) continue;
          const y = fr[x] + 1 + drop + j;
          if (y < H && (j < L * 0.55 || (x + y) & 1)) c2.fillRect(x, y, 1, 1);
        }
      }
      c2.globalAlpha = 1;
    };
    shadow(hx - 2, 50, 9, false);
    shadow(hx - 24, 16, 34, true);
    shadow(hx - 37, 12, 24, true);
    shadow(hx - 48, 9, 17, true);
    shadow(hx + 60, 14, 30, true);

    // rocks, reeds and a small jetty on the shore
    const granite = { l: T('#c1c6ce'), m: T('#999fb0'), d: T('#797f94') };
    const rock = (at, rows) => {
      const x = Math.round(W * at), y = fr[x] + 1, r = rows[0].length >> 1;
      R(T('#737c69'), x - r, y, 2 * r + 1);
      rows.forEach((row, j) => {
        for (let i = 0; i < row.length; i++)
          if (row[i] !== '.') R(granite[row[i]], x - r + i, y - rows.length + j);
      });
      if (snowy) R(snowC, x - r + 2, y - rows.length, 2 * r - 3);
      else R(T('#89955e'), x - r, y - 1, 2);
    };
    rock(0.31, ['...llllm...', '..lmmmmmd..', '.lmmmmmddd.', 'mmmmmmddddd', 'ddmmmdddddd']);
    rock(0.345, ['..llm..', '.lmmmd.', 'mmmdddd']);
    rock(0.93, ['..llllm..', '.lmmmmmd.', 'mmmmmdddd', 'dmmmddddd']);
    const jx = Math.round(W * 0.17),
      jy = fr[jx],
      wood = T('#b3a392'),
      woodD = T('#85766a');
    // Carry the first boards onto the grass. The exposed side beam and the
    // submerged ends of the posts give the deck a visible point of contact.
    const beam = T('#766257');
    c2.globalAlpha = frozen ? 0.18 : 0.32;
    for (let k = -2; k <= 13; k++) {
      const x = jx + Math.round(k * 0.55);
      R(T('#394359'), x, jy - k + 2, Math.round(10 - k * 0.3));
    }
    c2.globalAlpha = 1;
    for (let k = 14; k >= -2; k--) {
      const w = Math.round(8 - k * 0.25),
        x = jx + Math.round(k * 0.55);
      R(beam, x, jy - k + 1, w, 2);
      R(k % 3 === 2 ? woodD : wood, x, jy - k, w);
      if (k % 3 === 1) R(T('#cfbaa0'), x, jy - k, w - 2);
      if (snowy && k % 3 !== 2) R(snowC, x + 1, jy - k, w - 2);
    }
    for (const [dx, k] of [[-1, 0], [6, 0], [7, 14], [12, 14]]) {
      const x = jx + dx, y = jy - k;
      R(beam, x, y - 3, 2, 7);
      R(snowy ? snowC : T('#d0b998'), x, y - 3, 2);
      R(wood, x, y - 2, 1, 3);
      if (k && !frozen) {
        c2.globalAlpha = 0.42;
        R(T('#42475c'), x, y + 4, 2, 2);
        R(T('#d2dfec'), x - 1, y + 4, 4);
        c2.globalAlpha = 1;
      }
    }
    R(GROUND[1], jx - 2, jy + 4, 4);
    R(GROUND[0], jx + 5, jy + 4, 4);
    if (!snowy) {
      // Keep gaps between clumps and leave the jetty clear on small screens.
      let last = -4;
      for (const pos of [10, 16, 39, 45, 49, 56, 84, 89, 102]) {
        const x = Math.round(W * pos / 380);
        if (x - last < 4 || (x >= jx - 3 && x <= jx + 16)) continue;
        last = x;
        const y = fr[x], h = 4 + Math.floor(hash(pos, 8) * 5);
        R(T('#788355'), x, y - h, 1, h);
        R(T('#939952'), x - 1, y - 3, 1, 3);
        R(T('#b6ae67'), x - 2, y - 5, 1, 2);
        R(T('#879452'), x + 1, y - 2, 1, 2);
        R(T('#adb462'), x + 2, y - 4, 1, 2);
        if (pos % 2) R(T('#92633d'), x, y - h - 1, 1, 3);
      }
    }

    if (season !== 'winter') {
      const hull = T('#f4f5f8'),
        rim = T('#c24d47');
      const x = jx - 16, y = jy - 11;
      R(hull, x, y, 12, 2);
      R(hull, x + 1, y + 2, 10, 1);
      R(rim, x, y, 12, 1);
      R(woodD, x + 4, y - 1, 4, 1);
    }

    // Spruce rows are centered on the trunk. Keep the small silhouettes legible at 1:1.
    const tallSpruce = [
      'd',
      'dgD',
      'dgL',
      'dggLD',
      'ddgLLD',
      'dDgD',
      'dgDgLD',
      'dggDgLL',
      'ddgDDggDD',
      'dBgD',
      'dgBgLD',
      'dggBggLD',
      'dgggBDgLLD',
      'ddgDDBDDggdd',
      'dgBBD',
      'dggBgLD',
      'dgggBggLLD',
      'dggggBDggLLD',
      'ddggDDbDDgggdd',
      'dggDBD',
      'dgggBbggD',
      'dggggBbgLLD',
      'dggggDBbggLLD',
      'dggggDDbDgggLLD',
      'ddggDD.B.DDgggddd',
      'dggDBgD',
      'dggggBgLLD',
      'dggggDBggLLD',
      'dgggggDggggLLD',
      'dgggggDDgLDgggLLD',
      'ddggggDDggLDDggggdd',
      'dggDD.gggD.DDggd',
      'dd..DggD..dd',
      'DgD',
    ];
    const smallSpruce = [
      'd',
      'dgL',
      'dggLD',
      'ddgDgdd',
      'dBg',
      'dggBgLD',
      'dgggBggLD',
      'ddgDDbDggd',
      'dgBgD',
      'dggBggL',
      'dgggBbggLD',
      'dgggDBDggLLD',
      'ddgDD.B.DDggd',
      'dggBgD',
      'dgggBggLD',
      'dgggDBggLLD',
      'dggggDggggLLD',
      'ddggDDgLDgggdd',
      'dd.DggD.dd',
      'DgD',
    ];
    // Keep the trunk visible below the canopy, with softer glimpses through the branches.
    const green = T({
      spring: '#62894b',
      summer: '#4c7453',
      autumn: '#5e805e',
      winter: '#55736a',
    }[season]);
    const bark = T('#795949');
    const spruceLight = mix(green, T('#b4c680'), 0.26);
    const needles = {
      d: mix(green, spruceLight, 0.45),
      D: mix(green, T('#354e48'), 0.4),
      g: green,
      L: mix(green, T('#354e48'), 0.22),
      B: mix(green, bark, 0.46),
      b: mix(green, bark, 0.25),
    };
    const snowTips = mix(snowC, green, 0.22);
    const spruce = (x, rows, trunk) => {
      const by = fr[x] + 1;
      R(bark, x - 1, by - trunk, 3, trunk + 1);
      R(T('#996e50'), x, by - trunk, 1, trunk);
      rows.forEach((row, i) => {
        const left = x - Math.floor(row.length / 2);
        for (let j = 0; j < row.length; j++) {
          const pixel = row[j];
          if (pixel === '.') continue;
          const cap = snowy && (pixel === 'd' || pixel === 'L');
          const sunlit = pixel === 'g' && j < row.length * 0.42;
          R(cap ? snowTips : sunlit ? spruceLight : needles[pixel], left + j, by - trunk - rows.length + i);
        }
      });
    };
    spruce(hx - 16, tallSpruce, 3);
    spruce(hx - 31, smallSpruce, 3);
    spruce(Math.round(W * 0.965), smallSpruce, 2);
    const LEAF = {
      spring: [
        ['#629638', '#8abe40', '#b4d951'],
        ['#659f38', '#95c747', '#bddd62'],
      ],
      summer: [
        ['#437746', '#58904c', '#78a958'],
        ['#487c49', '#639653', '#82ad62'],
      ],
      autumn: [
        ['#b85c30', '#d9783f', '#eea05a'],
        ['#9c3f36', '#c4554a', '#de7a66'],
        ['#c79030', '#e3b043', '#f4d168'],
      ],
    }[season];
    // A broken skyline and a shared underside keep the foliage in a single canopy.
    const crown = (cx, cy, r, tones, seed) => {
      const [dk, md, lt] = tones.map((c) => (typeof c === 'string' ? hex(c) : c));
      const shades = [
        mix(lt, [255, 232, 150], 0.18),
        mix(md, lt, 0.56),
        md,
        mix(md, dk, 0.68),
        mix(dk, [44, 71, 58], 0.24),
      ].map(T);
      const width = r * 1.63;
      const height = r * 1.2;
      const flip = seed % 2 ? 1 : -1;
      for (let dx = -Math.ceil(width); dx <= width; dx++) {
        const u = dx / width;
        const x = cx + dx;
        const top = 0.56 + 0.79 * Math.exp(-((u + flip * 0.14) ** 2) * 4)
          + 0.13 * Math.sin(13 * u + seed) + 0.08 * Math.cos(24 * u);
        const bottom = 0.97 - 0.23 * u * u + 0.09 * Math.sin(12 * u + seed);
        for (let dy = -Math.ceil(height * top); dy <= Math.ceil(height * bottom); dy++) {
          const y = cy + dy;
          const v = dy / height;
          const clump = hash((x + seed) >> 2, (y + dx % 2) >> 2) - 0.5;
          const fleck = hash(x, y + seed) - 0.5;
          const edge = Math.max(v / bottom, -v / top, Math.abs(u) + 0.44 * (v - 0.26) ** 2);
          if (edge > 0.95 + clump * 0.17 + fleck * 0.14) continue;
          const tuft = hash((x + seed) >> 1, y >> 1) - 0.5;
          const shade = 2.45 + v * 1.9 + u + clump + tuft * 1.5 + fleck * 1.3;
          R(shades[Math.max(0, Math.min(4, Math.floor(shade)))], x, y);
        }
      }
    };
    // Branch paths start at a fork. Heights are measured up from the roots.
    const branchPainter = (x, by, bark, shade, facing = 1) => (points) => {
      for (let j = 1; j < points.length; j++) {
        const [ax, ay, width = 1] = points[j - 1];
        const [bx, byTip] = points[j];
        const steps = Math.max(Math.abs(bx - ax), Math.abs(byTip - ay));
        for (let i = 0; i <= steps; i++) {
          const px = x + facing * Math.round(ax + (bx - ax) * i / steps);
          const py = by - Math.round(ay + (byTip - ay) * i / steps);
          R(bark, px, py);
          if (width > 1 && i < steps) {
            if (Math.abs(bx - ax) >= Math.abs(byTip - ay)) R(shade, px, py + 1);
            else R(shade, px + 1, py);
          }
          if (snowy && Math.abs(bx - ax) > Math.abs(byTip - ay) && i < steps)
            R(snowC, px, py - 1);
        }
      }
    };
    const winterTree = (x, by, h, k, bark, shade, light) => {
      const facing = k === 1 ? -1 : 1;
      const branch = branchPainter(x, by, bark, shade, facing);
      // A low spreading bough, a higher fork on the other side and an
      // off-centre leader. Keep clear gaps between the groups of twigs.
      const fork = h - 11;
      const limb = (...points) => branch(points.map(([dx, dy, w]) => [
        k === 0 ? Math.round(dx * 0.73) : dx, fork + dy, w,
      ]));
      limb([1, 0, 2], [-3, 5, 2], [-7, 7], [-9, 10], [-9, 13]);
      limb([-7, 7], [-11, 8], [-13, 10]);
      limb([-3, 5], [-4, 9], [-6, 11]);
      if (k === 0) {
        limb([1, 2, 2], [4, 6, 2], [9, 9], [10, 13]);
        limb([9, 9], [12, 10]);
      } else {
        limb([1, 2, 2], [4, 6, 2], [9, 8], [11, 11], [14, 12]);
        limb([9, 8], [13, 8], [15, 9]);
      }
      limb([4, 6], [5, 11], [8, 14], [8, 16]);
      limb([5, 11], [4, 14]);
      limb([1, 1, 2], [0, 8, 2], [-2, 12, 2], [-1, 16], [-2, 21], [0, 24]);
      limb([-2, 12], [-6, 15], [-7, 19]);
      limb([-6, 15], [-10, 16]);
      limb([-1, 16], [2, 19], [2, 22]);
      if (k !== 0) limb([-2, 20], [-5, 22], [-5, 23]);
      if (k === 1) limb([-7, 7], [-8, 12], [-11, 15]);
      if (k === 2) {
        limb([0, -3], [4, 0], [8, 1], [10, 3]);
        limb([8, 1], [8, 3]);
        limb([-9, 10], [-12, 12]);
      }
      for (let i = 0; i <= fork + 1; i++) {
        const cx = x + (i >= fork - 3 ? facing : 0);
        const width = i < 2 ? 4 : i < fork ? 3 : 2;
        const left = cx - Math.floor((width - 1) / 2);
        R(bark, left, by - i, width, 1);
        R(shade, left + width - 1, by - i);
        if (i > 1 && i < fork - 4) R(light, left, by - i);
      }
      R(bark, x - 3, by, 3, 1);
      R(bark, x - 2, by - 1);
      R(shade, x + 2, by, 2, 1);
    };
    const leafy = (x, h, r, k) => {
      if (x < r + 3 || x > W - r - 4) return;
      const by = fr[x] + 5,
        yTop = by - h; // the foot stands in the grass, not on the rim of the hill
      shadow(x - r, r * 2, h + r, true, 4);
      const tk = T('#7a5a48'),
        tkD = T('#5f4638'),
        tkL = T('#9a745d');
      if (!LEAF) {
        winterTree(x, by, h, k, tk, tkD, tkL);
        return;
      }
      const lean = (k === 1 ? -1 : 1) * Math.round(r * 0.4);
      for (let i = 0; i <= h; i++) {
        const y = yTop + i;
        const offset = Math.round(lean * smooth((h - i) / (h - r * 0.65)));
        const trunkX = x + offset;
        const w = i >= h - 1 ? 6 : i > h * 0.45 ? 4 : 2;
        R(tkD, trunkX - w / 2, y, w, 1);
        R(tk, trunkX - w / 2, y, w - 1, 1);
        if (i > h * 0.6) R(tkL, trunkX - w / 2, y);
      }
      const tones = LEAF[k % LEAF.length],
        [dk, , lt] = tones;
      for (let j = 0; j < r * 0.8; j++)
        R(tkD, x + Math.round(lean * 0.65) - Math.sign(lean) * j, yTop + r - j, 2, 2);
      crown(x + lean, yTop, r, tones, x);
      if (season === 'autumn')
        for (let i = 0; i < 12; i++)
          R(T(i % 2 ? lt : dk), x - r + hash(i + x, 5) * r * 2, by + hash(i + x, 6) * 5);
    };
    leafy(hx - 47, 19, 8, 0);
    leafy(hx + 90, 22, 9, 1);
    leafy(Math.round(W * 0.075), 24, 10, 2);
    const bx = hx + 66,
      bBase = fr[Math.min(W - 1, bx)] + 1,
      leaf = {
        spring: ['#b4d951', '#8abe40'],
        summer: ['#78a958', '#58904c'],
        autumn: ['#f4d168', '#e3b043'],
      }[season];
    if (bx < W - 10) {
      const barkLight = T('#f1eee1'), barkShade = T('#bbb8b1'), scar = T('#564f51');
      if (leaf && !snowy) {
        R(barkShade, bx, bBase - 27, 2, 28);
        R(barkLight, bx, bBase - 27, 1, 28);
        for (let i = 3; i < 26; i += 4) R(scar, bx + (i % 8 > 4 ? 1 : 0), bBase - i);
        const tiers = [
          [-5, 15, 3], [6, 17, 3], [-5, 19, 3], [5, 22, 4], [-6, 24, 3],
          [0, 27, 3], [-4, 29, 4], [4, 30, 4], [0, 33, 5], [1, 36, 3],
        ];
        const highlights = T(leaf[0]), mid = T(leaf[1]);
        const shade = mix(mid, T(season === 'autumn' ? '#9c4933' : '#3a6749'), 0.62);
        R(barkLight, bx, bBase - 35, 1, 9);
        for (const [offset, height] of tiers) {
          for (let i = 0; i < Math.abs(offset); i++) {
            const x = bx + i * Math.sign(offset);
            const y = bBase - height + Math.round((Math.abs(offset) - i) * 0.75);
            R(barkShade, x, y, 1, 2);
            R(barkLight, x, y);
          }
        }
        for (const [offset, height, radius] of tiers) {
          for (let dx = -radius; dx <= radius; dx++) {
            const x = bx + offset + dx;
            const y = bBase - height;
            const span = Math.round((radius - Math.abs(dx)) * 0.55 + hash(x, height));
            R(shade, x, y, 1, 1 + Math.round(hash(x, height + 1)));
            R(mid, x, y - span, 1, span);
            if (hash(x, height + 2) > 0.25) R(highlights, x, y - span, 1, dx < 0 ? 2 : 1);
          }
        }
        if (season === 'autumn')
          for (let i = 0; i < 14; i++)
            R(T(leaf[i % 2]), bx - 12 + hash(i, 5) * 26, bBase + 1 + hash(i, 6) * 5);
      } else {
        // Silver birch: pale leaning leader, fine ascending twigs and broken bark.
        const trunk = branchPainter(bx, bBase, barkLight, barkShade);
        const twig = branchPainter(bx, bBase, T('#645c61'), scar);
        trunk([[0, 0, 2], [0, 10, 2], [-1, 15, 2], [1, 24, 2], [0, 30], [2, 34]]);
        trunk([[-1, 15], [-4, 18], [-5, 21]]);
        trunk([[1, 22], [4, 25]]);
        twig([[-5, 21], [-8, 24], [-9, 28]]);
        twig([[-8, 24], [-11, 25]]);
        twig([[-5, 21], [-4, 25]]);
        twig([[0, 18], [5, 20], [8, 24], [8, 26]]);
        twig([[5, 20], [9, 21], [11, 23]]);
        twig([[4, 25], [5, 29], [8, 32]]);
        twig([[5, 29], [4, 32]]);
        twig([[1, 24], [-3, 29], [-4, 34]]);
        twig([[-3, 29], [-6, 30], [-7, 32]]);
        twig([[2, 34], [2, 37], [4, 39]]);
        twig([[2, 35], [-1, 38]]);
        R(barkShade, bx - 1, bBase - 2, 1, 3);
        R(scar, bx - 1, bBase, 4);
        for (const [dx, height] of [[0, 3], [1, 6], [1, 7], [0, 10], [0, 14], [-1, 16], [1, 20], [1, 25]])
          R(scar, bx + dx, bBase - height);
      }
    }

    // the cottage: red boards, white trim, slate roof
    const red = T('#c24d47'),
      redD = T('#a53f3d'),
      white = T('#f4f5f8'),
      slate = T('#5b5f7c'),
      slateL = T('#6d7290'),
      stone = T('#7d7773');
    R(T('#a65a52'), hx + 33, gy - 41, 5, 8);
    R(T('#c7766b'), hx + 32, gy - 42, 7, 2); // chimney
    R(stone, hx - 1, gy - 2, 48, 4);
    for (let x = hx - 1; x < hx + 47; x++)
      if (fr[x] > gy + 1) R(stone, x, gy + 2, 1, fr[x] - gy - 1); // no gap under the house on the downhill side
    R(red, hx, gy - 22, 46, 20);
    for (let x = hx + 3; x < hx + 45; x += 3) R(redD, x, gy - 22, 1, 20); // board gaps
    R(redD, hx, gy - 22, 46, 2);
    R(redD, hx, gy - 3, 46, 1);
    R(white, hx, gy - 22, 2, 20);
    R(white, hx + 44, gy - 22, 2, 20); // corner boards
    for (let i = 0; i < 12; i++) {
      R(slate, hx - 3 + i, gy - 24 - i, 52 - i * 2, 1);
      if (i % 3 === 1)
        for (let x = hx - 2 + i + (i % 2); x < hx + 48 - i; x += 4) R(slateL, x, gy - 24 - i, 2, 1);
    }
    R(white, hx - 3, gy - 23, 52, 1); // fascia
    if (snowy) {
      const snowShade = T('#b6c3db');
      for (let i = 0; i < 46; i++) {
        const edge = Math.min(i, 45 - i);
        const drift = (i > 9 && i < 21) || (i > 26 && i < 35);
        const top = Math.min(12, 3 + edge) + (drift ? 1 : 0);
        const scallop = 3.6 + 1.05 * Math.sin(i * 0.22) +
          0.55 * Math.cos(i * 0.51) + 0.38 * Math.sin(i * 0.84);
        const bottom = Math.min(edge + 2, Math.round(scallop));
        R(snowC, hx + i, gy - 24 - top, 1, top - bottom);
        R(snowShade, hx + i, gy - 24 - bottom, 1, 2);
      }
      R(snowC, hx + 32, gy - 43, 7);
      R(snowC, hx + 33, gy - 44, 4);
    }
    const lamp = dark || (gloom > 0.8 && d < 0.8);
    // warm light around whatever is lit
    const glow = (cx, cy, r, a) => {
      for (let k = 2; k >= 1; k--) {
        c2.globalAlpha = a * 0.16;
        disc(LIT, cx, cy, Math.round((r * k) / 2));
      }
      c2.globalAlpha = 1;
    };
    const night = (1 - d) * (1 - 0);
    if (night > 0.3) {
      if (lamp) glow(hx + 31, gy - 12, 3, night);
    }

    const advent = m === 11;
    if (advent)
      for (let x = hx - 1; x < hx + 48; x += 3) {
        R(dark ? (x % 2 ? LIT_HI : [245, 169, 127]) : T('#4a4d63'), x, gy - 22);
      }
    const win = (wx0, on) => {
      const wy = gy - 18;
      R(white, wx0, wy, 9, 10);
      const gl = on ? LIT : dark ? [23, 26, 42] : T('#9cc0ee');
      R(gl, wx0 + 1, wy + 1, 7, 8);
      if (on) R(LIT_HI, wx0 + 1, wy + 1, 3, 4);
      else if (!dark) {
        R(T('#c4dbf7'), wx0 + 1, wy + 1, 2, 1);
        R(T('#c4dbf7'), wx0 + 1, wy + 2, 1, 1);
      }
      R(white, wx0 + 4, wy + 1, 1, 8);
      R(white, wx0 + 1, wy + 5, 7, 1);
      if (advent)
        [0, 1, 2, 3, 2, 1, 0].forEach((up, i) =>
          R(dark ? LIT_HI : T('#e9d9a6'), wx0 + 1 + i, wy + 8 - up)
        );
      if (!snowy && season === 'spring') {
        R(T('#5fa655'), wx0, wy + 10, 9, 1);
        for (let i = 0; i < 4; i++) R(T(i % 2 ? '#f5bde6' : '#e64553'), wx0 + 1 + i * 2, wy + 9);
      } else R(white, wx0 - 1, wy + 10, 11, 1);
      if (snowy) R(snowC, wx0 - 1, wy + 9, 11, 1);
    };
    win(hx + 6, st.left);
    win(hx + 31, st.right);
    R(white, hx + 18, gy - 16, 10, 14);
    R(T('#3f6f86'), hx + 19, gy - 15, 8, 13);
    R(T('#5a8ba1'), hx + 20, gy - 14, 6, 5); // door
    if (advent) {
      R(T('#3f8f4a'), hx + 21, gy - 13, 4, 4);
      R(T('#3f6f86'), hx + 22, gy - 12, 2, 2);
      R(T('#e64553'), hx + 22, gy - 10, 2, 1);
    }
    R(dark ? LIT : T('#f4d58a'), hx + 25, gy - 8, 1, 1);
    R(slate, hx + 16, gy - 19, 14, 2);
    R(white, hx + 16, gy - 17, 14, 1); // porch roof
    if (snowy) R(snowC, hx + 16, gy - 20, 14, 1);
    R(T('#b3ada7'), hx + 17, gy - 2, 12, 2);
    R(stone, hx + 16, gy, 14, 2); // steps
    for (let x = hx - 2; x < hx + 49; x++) {
      if (x >= hx + 16 && x <= hx + 29) continue;
      const y = Math.max(fr[x], gy + 1) - (hash(x, 9) < 0.4 ? 1 : 0);
      R(GROUND[hash(x, 4) < 0.5 ? 2 : 0], x, y, 1, 3);
    }
    R(T('#3a3d52'), hx + 30, gy - 15, 1, 2);
    R(lamp ? LIT_HI : T('#d9dce8'), hx + 30, gy - 13, 2, 2);
    // picket fence
    for (let x = hx + 49; x < Math.min(W, bx - 3); x++) {
      const y = fr[x];
      if (x % 2) R(white, x, y - 5, 1, 6);
      R(white, x, y - 3, 1, 1);
      if (snowy && x % 2) R(snowC, x, y - 6, 1, 1);
    }
    // flowers in the grass
    if (!snowy && season === 'spring')
      for (let i = 0; i < W * 0.5; i++) {
        const x = (hash(i, 31) * W) | 0,
          y = fr[x] + 3 + ((hash(i, 32) * (H - fr[x] - 4)) | 0);
        R(T(['#f5bde6', '#ffffff', '#f9e2af'][i % 3]), x, y);
      }

    // Place the mailbox at the near end of the path, above the mobile navigation.
    const mailbox = document.getElementById('mailbox');
    const navTop = document.querySelector('.topnav').getBoundingClientRect().top;
    const mailY = phone() && navTop ? Math.floor(navTop / S) - 5 : H - 14;
    const mailX = Math.round(pathCenter((mailY - gy) / (H - gy))) - 14;
    const hasRoom = mailY > gy + 12;
    mailbox.hidden = !hasRoom;
    if (hasRoom) {
      mailbox.style.left = (mailX + 0.5) * S + 'px';
      mailbox.style.top = (mailY + 1) * S + 'px';
      // The letter takes the scene's light, but keeps some of its own so it still stands out at night.
      mailbox.querySelectorAll<SVGPathElement>('path[data-day]').forEach((path) => {
        const day = hex(path.dataset.day);
        path.setAttribute('fill', css(mix(T(day), day, 0.3)));
      });
      const colors = {
        p: T('#785448'), l: T('#b28260'), d: T('#813737'), r: red, h: T('#dc6860'),
        s: T('#47495c'), t: slateL, w: white,
      };
      c2.globalAlpha = 0.24;
      R(T('#37354a'), mailX - 4, mailY, 10, 1);
      c2.globalAlpha = 1;
      const rows = [
        '..ttttttttt..',
        '.tttttttttts.',
        'sssssssssssss',
        '.hhhhhhhhddd.',
        '.hrrrrrrrddd.',
        '.hrsssssrddd.',
        '.hrrrrrrrddd.',
        '.rrrwwwrrddd.',
        '.rrrrrrrrddd.',
        '.ddddddddddd.',
      ];
      R(colors.p, mailX - 1, mailY - 8, 3, 9);
      R(colors.l, mailX - 1, mailY - 7, 1, 7);
      rows.forEach((row, j) => {
        for (let i = 0; i < row.length; i++)
          if (row[i] !== '.') R(colors[row[i]], mailX - 6 + i, mailY - 18 + j);
      });
      if (snowy) {
        R(snowC, mailX - 5, mailY - 18, 11);
        R(snowC, mailX - 3, mailY - 19, 6);
      }
    }

    // close to us, tall grass along the bottom edge frames the picture
    const fgC = snowy ? T('#8d8270') : mix(GROUND[1], T('#1f4433'), 0.5),
      fgL = snowy ? T('#a79b86') : mix(GROUND[1], T('#1f4433'), 0.25),
      pathX = hx - 2;
    for (let i = 0; i < W / (snowy ? 16 : 7); i++) {
      const x0 = Math.round(hash(i, 91) * W);
      if (Math.abs(x0 - pathX) < 12 || (hasRoom && Math.abs(x0 - mailX) < 6)) continue;
      const blades = 3 + ((hash(i, 92) * 4) | 0);
      for (let b = 0; b < blades; b++) {
        const h = 5 + ((hash(i * 7 + b, 93) * (snowy ? 7 : 11)) | 0),
          lean = (hash(i * 7 + b, 94) - 0.5) * 1.6,
          bx0 = x0 + b * 2 - blades;
        for (let k = 0; k < h; k++)
          R(b % 2 ? fgL : fgC, bx0 + Math.round((lean * k * k) / h), H - 1 - k);
        const tipX = bx0 + Math.round(lean * h),
          tipY = H - 1 - h;
        if (snowy) {
          if (b % 2) R(snowC, tipX, tipY);
        } else if (season === 'spring' && hash(i * 7 + b, 95) < 0.3) {
          R(T(['#f5bde6', '#ffffff', '#f9e2af'][b % 3]), tipX - 1, tipY - 1, 2, 2);
        } else if (season === 'autumn' && hash(i * 7 + b, 95) < 0.3)
          R(T('#d9b25c'), tipX, tipY - 1, 1, 2);
      }
    }

    // the site wears the flavour of the hour: day, dusk (and dawn), night, and late once the house has gone to bed
    const root = document.documentElement;
    root.dataset.tone =
      d >= 0.75 ? 'day' : d > 0.25 ? 'dusk' : sc.t >= 19.5 || sc.t < 6.5 ? 'late' : 'night';
    root.dataset.theme = root.dataset.tone === 'day' ? 'latte' : 'mocha'; // for embeds that only know light and dark
    document
      .querySelector('meta[data-theme-color]')
      ?.setAttribute('content', getComputedStyle(root).getPropertyValue('--scene').trim());
    // the speech bubble hangs over the cottage roof, clear of the chimney smoke
    const bub = document.getElementById('bubble');
    if (bub) {
      const anchor = Math.max(18, (W - (hx + 16)) * S); // how far the cottage roof is from the right edge
      bub.style.bottom = (H - (gy - 38)) * S + 9 + 'px';
      if (phone()) {
        bub.style.left = '18px';
        bub.style.right = '18px';
        bub.style.setProperty('--tail', Math.max(30, anchor - 18 + 30) + 'px');
      } // narrow: gutter to gutter, the tail still points at the roof
      else {
        bub.style.left = '';
        bub.style.right = anchor + 'px';
        bub.style.setProperty('--tail', '30px');
      }
      bub.dataset.positioned = '';
    }

    stat = {
      mailbox: hasRoom ? { x: mailX, y: mailY } : null,
      sc,
      m,
      season,
      light,
      sunX,
      sunY,
      wx,
      d,
      tw,
      gloom,
      snowy,
      frozen,
      st,
      bands,
      HZ,
      T,
      yW,
      r1,
      fr,
      hx,
      gy,
      bx,
      bBase,
      leaf,
    };
  }

  /* ===== the little person who lives here =====
     Out in the garden by day, indoors after bedtime and when it rains, skating when the lake is frozen.
     Wanders on their own; W A S D walks them; a click on them opens About. */
  /* The sprite: 9 wide, 17 tall, three facings (front, side, back; the side one is mirrored for left) and a
     four-step walk. Each letter is a colour: h H i hair, s S skin, y Y l coat, t shirt, p P trousers, b boots. */
  const GUY_TOP = {
    f: [
      '..hhhhh..',
      '.hiihhhh.',
      '.hihhhhH.',
      '.hhsssHH.',
      '.hsssssH.',
      '.hhsSsHH.',
      '.hlwwwYH.',
      '.hlytyYH.',
      '.lyytyyY.',
      '.lYytyYY.',
      '.sYytyYs.',
      '..YYtYY..',
    ],
    b: [
      '..hhhhh..',
      '.hhihhhh.',
      '.hhhhhhH.',
      '.hhihhHH.',
      '.hhhhhHH.',
      '.hhihhhH.',
      '.hhhhihH.',
      '.hHhhhHH.',
      '.yyyyyyy.',
      '.yYyyyYy.',
      '.sYyyyYs.',
      '..yyyyy..',
    ],
    s: [
      '..hhhhh..',
      '.hhhihhh.',
      '.hhhhhih.',
      '.hHhhhss.',
      '.hHhhsss.',
      '.hHhhsS..',
      '.hHhyy...',
      '.hHlyyy..',
      '..hlyYy..',
      '...yyYy..',
      '...yysy..',
      '...yyyy..',
    ],
  };
  /* rain: the same top in a raincoat, the hood up and framing the face, a bit of fringe showing.
     o is the hood's darker rim, which keeps the hood apart from the coat. */
  const GUY_TOP_RAIN = {
    f: [
      '..ooooo..',
      '.oylyyyo.',
      'oyhhihhyo',
      'oyhsssyYo',
      'oysssssYo',
      'oYysSsyYo',
      '.oYytyYo.',
      '.yyytyyy.',
      '.yyytyyy.',
      '.yYytyYy.',
      '.sYytyYs.',
      '..yytyy..',
    ],
    b: [
      '..ooooo..',
      '.oylyyyo.',
      'oyyyyyyyo',
      'oyyyyyyYo',
      'oyyyyyyYo',
      '.oyyyyYo.',
      '.yoYYYoy.',
      '.yyyyyyy.',
      '.yyyyyyy.',
      '.yYyyyYy.',
      '.sYyyyYs.',
      '..yyyyy..',
    ],
    s: [
      '..ooooo..',
      '.oylyyyo.',
      'oyyyyyyh.',
      'oYyyyoss.',
      'oYyyosss.',
      'oYYyosS..',
      '.oYYyy...',
      '..Ylyyy..',
      '..ylyYy..',
      '...yyYy..',
      '...yysy..',
      '...yyyy..',
    ],
  };
  const GUY_LEGS = {
    f: [
      ['..pp.pp..', '..pp.pp..', '..pP.Pp..', '..pp.pp..', '..bb.bb..'],
      ['..pp.pp..', '..pp.pp..', '..pP.Pp..', '..bb.pp..', '.....bb..'],
      ['..pp.pp..', '..pp.pp..', '..pP.Pp..', '..pp.pp..', '..bb.bb..'],
      ['..pp.pp..', '..pp.pp..', '..pP.Pp..', '..pp.bb..', '..bb.....'],
    ],
    s: [
      ['...ppp...', '...ppp...', '...pPp...', '...ppp...', '...bbb...'],
      ['...ppp...', '..pp.Pp..', '..pp..Pp.', '.pp...Pp.', '.bb...bbb'],
      ['...ppp...', '...ppp...', '...pPp...', '..bpPp...', '...bbb...'],
      ['...ppp...', '..PP.pp..', '..PP..pp.', '.PP...pp.', '.bb...bbb'],
    ],
  };
  GUY_LEGS.b = GUY_LEGS.f;
  const GUY_HAT = ['...ccc...', '..ccccC..', '.cccccCC.', '.CcCcCcC.'];
  let heartUntil = 0;
  const guy = {
    x: -1,
    y: 0,
    dir: 1,
    face: 'f',
    tx: 0,
    ty: 0,
    wait: 0,
    step: 0,
    resumeAt: 0,
    out: false,
    box: null,
  };
  const keys = new Set();
  const wanderDelay = 3000;
  /* a knock on the door brings them out for a while, whatever the hour or the weather;
     clicking it again while they are out sends them back in for a while */
  const visitLength = 60000;
  let visitUntil = 0,
    stayInUntil = 0,
    goingHome = false;
  let walkPath = [];
  function guyValid(x, y) {
    if (!stat) return false;
    const { fr, yW, hx, gy, frozen } = stat;
    x = Math.round(x);
    y = Math.round(y);
    if (x < 5 || x > W - 6 || y > H - (phone() ? 46 : 27)) return false;
    if (x > hx - 4 && x < hx + 50 && y < gy + 4) return false; // not through the house
    const mail = stat.mailbox;
    if (mail && Math.abs(x - mail.x) <= 9 && y >= mail.y - 19 && y <= mail.y + 2) return false;
    if (y >= fr[x] + 3) return true; // on the grass
    return frozen && x < hx - 52 && y >= yW + 6; // or out on the ice
  }
  const guyIsOnIce = (x, y) => stat.frozen && Math.round(y) < stat.fr[Math.round(x)] + 3;
  const guyOnIce = () => guyIsOnIce(guy.x, guy.y);
  // Check every terrain cell a straight segment crosses, including both sides of a corner.
  function guyClearLine(fromX, fromY, toX, toY) {
    let x = Math.round(fromX),
      y = Math.round(fromY);
    const endX = Math.round(toX),
      endY = Math.round(toY),
      dx = toX - fromX,
      dy = toY - fromY,
      sx = Math.sign(dx),
      sy = Math.sign(dy);
    while (x !== endX || y !== endY) {
      const crossX = x === endX ? Infinity : (x + sx * 0.5 - fromX) / dx;
      const crossY = y === endY ? Infinity : (y + sy * 0.5 - fromY) / dy;
      if (Math.abs(crossX - crossY) < 1e-9) {
        if (!guyValid(x + sx, y) || !guyValid(x, y + sy)) return false;
        x += sx;
        y += sy;
      } else if (crossX < crossY) x += sx;
      else y += sy;
      if (!guyValid(x, y)) return false;
    }
    return true;
  }
  function guyPathTo(x, y) {
    if (!guyValid(x, y)) return [];
    if (guyClearLine(guy.x, guy.y, x, y)) return [[x, y]];
    const start = Math.round(guy.y) * W + Math.round(guy.x);
    const target = y * W + x;
    const queue = [start];
    const previous = new Map([[start, start]]);
    for (let i = 0; i < queue.length; i++) {
      const cell = queue[i];
      if (cell === target) {
        const path = [];
        for (let step = target; step !== start; step = previous.get(step)) {
          path.push([step % W, Math.floor(step / W)]);
        }
        // Keep only the turns needed to see the next point around an obstacle.
        const waypoints = [];
        let fromX = guy.x,
          fromY = guy.y;
        while (path.length) {
          const next = path.findIndex(([px, py]) => guyClearLine(fromX, fromY, px, py));
          if (next === -1) return [];
          [fromX, fromY] = path[next];
          waypoints.push(path[next]);
          path.length = next;
        }
        return waypoints.reverse();
      }
      const cx = cell % W,
        cy = Math.floor(cell / W);
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const next = (cy + dy) * W + cx + dx;
          if (previous.has(next) || !guyValid(cx + dx, cy + dy)) continue;
          if (dx && dy && !(guyValid(cx + dx, cy) && guyValid(cx, cy + dy))) continue;
          previous.set(next, cell);
          queue.push(next);
        }
      }
    }
    return [];
  }
  function guyMove(x, y) {
    const dx = x - guy.x,
      dy = y - guy.y;
    guy.x = x;
    guy.y = y;
    if (Math.abs(dx) > 0.3) guy.dir = dx > 0 ? 1 : -1;
    guy.face = Math.abs(dy) > Math.abs(dx) * 1.2 ? (dy > 0 ? 'f' : 'b') : 's';
  }
  function guyRest() {
    walkPath = [];
    guy.resumeAt = performance.now() + wanderDelay;
    guy.wait = 0;
  }
  function guyPick(skate = stat.frozen && skatingDay) {
    const { fr, yW, hx } = stat;
    const minX = skate ? 6 : Math.max(5, hx - 22);
    const maxX = skate ? hx - 53 : Math.min(W - 6, hx + 74);
    if (maxX < minX) return skate && guyPick(false);
    for (let k = 0; k < 40; k++) {
      const x = minX + Math.floor(Math.random() * (maxX - minX + 1));
      const y = skate
        ? yW + 7 + Math.random() * Math.max(2, fr[x] - yW - 9)
        : fr[x] + 4 + Math.random() * 13;
      if (guyValid(x, y) && guyIsOnIce(x, y) === skate) {
        guy.tx = x;
        guy.ty = y;
        return true;
      }
    }
    return skate && guyPick(false);
  }
  // daytime and dry, or a visit the door knock started
  const outHours = () =>
    (stat.sc.t >= 7 && stat.sc.t < 19.5 && stat.sc.wx !== 'rain') || Date.now() < visitUntil;
  /* walking them yourself while the door is calling them home cancels the call,
     unless it is time to go in anyway (night, rain) */
  function cancelCallHome() {
    if (!goingHome || !stat || Date.now() >= stayInUntil || !outHours()) return false;
    stayInUntil = 0;
    goingHome = false;
    walkPath = [];
    return true;
  }
  function guyTick() {
    const { frozen, hx, gy } = stat,
      out = Date.now() >= stayInUntil && outHours();
    const goIn = () => {
      guy.out = false;
      guy.x = -1;
      walkPath = [];
      guy.resumeAt = 0;
      goingHome = false;
    };
    if (!out) {
      if (!guy.out || guy.x < 0 || calm) return goIn();
      // time to go in: walk back to the door first instead of vanishing on the spot
      if (!goingHome) {
        goingHome = true;
        keys.clear();
        walkPath = guyPathTo(hx + 23, gy + 5);
      }
      if (!walkPath.length) return goIn();
    } else goingHome = false;
    guy.out = true;
    if (guy.x < 0 || !guyValid(guy.x, guy.y)) {
      if (frozen && skatingDay && guyPick()) {
        guy.x = guy.tx;
        guy.y = guy.ty;
      } else {
        guy.x = hx + 23;
        guy.y = gy + 5;
      }
      guyPick();
      guy.wait = 5;
    }
    if (keys.size) return;
    if (walkPath.length) {
      let remaining = 2;
      while (remaining > 0 && walkPath.length) {
        const [x, y] = walkPath.at(-1),
          distance = Math.hypot(x - guy.x, y - guy.y),
          fraction = distance <= remaining ? 1 : remaining / distance,
          nx = guy.x + (x - guy.x) * fraction,
          ny = guy.y + (y - guy.y) * fraction;
        if (!guyValid(nx, ny) || !guyClearLine(guy.x, guy.y, nx, ny)) {
          guyRest();
          return;
        }
        guyMove(nx, ny);
        if (fraction < 1) break;
        walkPath.pop();
        remaining -= distance;
      }
      guy.step++;
      if (!walkPath.length) guyRest();
      return;
    }
    if (guy.resumeAt) {
      if (performance.now() < guy.resumeAt) return;
      guy.resumeAt = 0;
      guyPick();
    }
    if (guy.wait > 0) {
      if (!--guy.wait) guyPick();
      return;
    }
    // After a visitor takes the character off its usual terrain, find a route back.
    if (guyOnIce() !== guyIsOnIce(guy.tx, guy.ty)) {
      walkPath = guyPathTo(Math.round(guy.tx), Math.round(guy.ty));
      if (!walkPath.length) guyPick();
      return;
    }
    const dx = guy.tx - guy.x,
      dy = guy.ty - guy.y,
      dist = Math.hypot(dx, dy),
      sp = guyOnIce() ? 1.1 : 0.5;
    if (dist < sp) {
      guy.wait = guyOnIce() ? 2 + ((Math.random() * 5) | 0) : 14 + ((Math.random() * 30) | 0);
      return;
    }
    const nx = guy.x + (dx / dist) * sp,
      ny = guy.y + (dy / dist) * sp;
    if (guyValid(nx, ny)) {
      guyMove(nx, ny);
      guy.step++;
    } else guyPick();
  }
  function guyManual() {
    if (!stat || !guy.out || goingHome || document.body.dataset.kind !== 'home') return;
    const vx = (keys.has('d') ? 1 : 0) - (keys.has('a') ? 1 : 0),
      vy = (keys.has('s') ? 1 : 0) - (keys.has('w') ? 1 : 0);
    if (!vx && !vy) return;
    const sp = guyOnIce() ? 0.55 : 0.34;
    if (guyValid(guy.x + vx * sp, guy.y)) guy.x += vx * sp;
    if (guyValid(guy.x, guy.y + vy * sp * 0.7)) guy.y += vy * sp * 0.7;
    if (vx) guy.dir = vx;
    guy.face = vx ? 's' : vy > 0 ? 'f' : 'b';
    guy.step += 0.4;
    draw(true);
  }

  // Overlapping crests [centre, radius, height] in a 48-cell-wide cloud.
  const cloudShapes = [
    [[13, 9, 10], [25, 11, 19], [34, 7, 9], [9, 5, 6], [20, 6, 8], [38, 6, 7]],
    [[12, 8, 8], [21, 7, 6], [32, 10, 12], [39, 5, 7], [15, 5, 5], [26, 6, 5]],
    [[16, 8, 12], [23, 9, 16], [32, 9, 11], [9, 6, 7], [18, 7, 8], [34, 6, 6], [41, 4, 4]],
    [[11, 7, 7], [22, 10, 11], [34, 8, 8], [29, 6, 5], [8, 5, 4]],
  ];

  function draw(manual) {
    const w = box.clientWidth,
      h = box.clientHeight;
    if (!w || !h) return;
    const nW = Math.ceil(w / S),
      nH = Math.ceil(h / S);
    if (nW !== W || nH !== H) {
      walkPath = [];
      W = nW;
      H = nH;
      cv.width = W;
      cv.height = H;
      cv.style.width = W * S + 'px';
      cv.style.height = H * S + 'px';
      statKey = '';
    }
    const sc = now(),
      key = [W, H, Math.round(sc.t * 20), sc.month, sc.wx, sc.temp, ...sunHours(sc.month)].join();
    if (key !== statKey) {
      statKey = key;
      buildStatic();
    }
    const {
      m,
      season,
      light,
      sunX,
      sunY,
      wx,
      d,
      tw,
      gloom,
      snowy,
      frozen,
      st,
      bands,
      HZ,
      T,
      yW,
      r1,
      fr,
      hx,
      gy,
      bx,
      bBase,
      leaf,
    } = stat;
    const R = (col, x, y, w2 = 1, h2 = 1) => {
      g.fillStyle = typeof col === 'string' ? col : css(col);
      g.fillRect(Math.round(x), Math.round(y), w2, h2);
    };
    g.globalAlpha = 1;
    g.drawImage(skyC, 0, 0);

    // stars, and now and then a falling one
    const starA = Math.max(0, 1 - d / 0.5) * Math.pow(1 - wx.cover, 1.5);
    if (starA > 0.04) {
      const n = Math.round((W * yW) / 360);
      for (let i = 0; i < n; i++) {
        const x = (hash(i, 1) * W) | 0,
          y = (hash(i, 2) * yW * 0.9) | 0;
        if (x < W * 0.37 && hash(i, 8) < 0.7) continue;
        const brightness = 0.16 + 0.5 * hash(i, 3) ** 3;
        const shimmer = calm ? 1 : 1 + 0.07 * Math.sin(frame * (0.06 + hash(i, 4) * 0.08) + i);
        g.globalAlpha = starA * brightness * shimmer * (1 - 0.65 * (y / yW) ** 2);
        R(i % 9 ? '#dfe5fb' : '#f9e2af', x, y);
      }
      const f = (frame + 520) % 1040;
      if (!calm && starA > 0.6 && f < 9)
        for (let i = 0; i < 7; i++) {
          g.globalAlpha = starA * 0.55 * Math.sin((f + 1) * Math.PI / 10) * (1 - i / 7);
          R('#ffffff', W * 0.55 + f * 5 - i * 2, yW * 0.12 + f * 2 - i * 0.8);
        }
    }
    // Northern lights on a few clear nights, well after dusk.
    if (auroraNight && starA > 0.75 && (m > 8 || m < 3) && (sc.t >= 20 || sc.t < 3)) {
      for (let x = Math.round(W * 0.38); x < W; x++) {
        const e = Math.sin((Math.PI * (x - W * 0.38)) / (W * 0.62)),
          ray = 0.55 + 0.45 * Math.sin(x * 0.7 + Math.sin(x * 0.13 + frame * 0.03) * 3);
        const y0 =
            yW *
            (0.56 +
              0.09 * Math.sin(x * 0.019 + frame * 0.01) +
              0.04 * Math.sin(x * 0.05 - frame * 0.014)),
          L = yW * (0.22 + 0.16 * ray) * e;
        for (let k = 0; k < L; k++) {
          const q = k / L,
            y = Math.round(y0 - k);
          if (q < 0.12 || Math.pow(1 - q, 1.4) * (0.5 + 0.5 * ray) > bay(x, y) * 0.9) {
            g.globalAlpha = 0.5 * e * (1 - q * 0.7);
            R(css(mix([166, 227, 161], [180, 150, 240], q)), x, y);
          }
        }
      }
    }
    g.globalAlpha = 1;

    // sun and moon cross the right-hand sky
    const wide0 = !phone();
    const [rise, set] = sunHours(m),
      p = (sc.t - rise) / (set - rise),
      q = ((sc.t - set + 24) % 24) / (24 - (set - rise));
    const moonArc = (u) => [
      Math.round(W * (wide0 ? 0.47 + 0.47 * u : 0.14 + 0.72 * u)),
      Math.round(yW * (0.93 - 0.74 * Math.sin(Math.PI * u))),
    ];
    const bodyA = Math.max(0, Math.min(1, 1.25 - wx.cover * 1.25));
    let body = null;
    if (p > -0.08 && p < 1.08 && bodyA > 0.05) {
      const mx = Math.round(sunX), my = Math.round(sunY),
        col = mix(light.sun, [250, 170, 120], tw);
      body = [mx, col];
      for (let dy = -13; dy <= 13; dy++)
        for (let dx = -13; dx <= 13; dx++) {
          const r = Math.hypot(dx, dy);
          if (r <= 7) {
            g.globalAlpha = bodyA * light.strength;
            R(css(col), mx + dx, my + dy);
          } else if (r < 13 && bay(mx + dx, my + dy) > (r - 7) / 6 + 0.25) {
            g.globalAlpha = bodyA * 0.35 * light.strength ** 2;
            R(css(col), mx + dx, my + dy);
          }
        }
    } else if (q > 0 && q < 1 && d < 0.6 && bodyA > 0.05) {
      const [mx, my] = moonArc(q);
      body = [mx, [238, 212, 159]];
      g.globalAlpha = bodyA * (1 - d / 0.6);
      for (let dy = -7; dy <= 7; dy++)
        for (let dx = -7; dx <= 7; dx++)
          if (dx * dx + dy * dy <= 50 && (dx + 4) ** 2 + (dy - 2) ** 2 > 34)
            R(dx + dy < -3 ? '#f7ecc4' : '#eed49f', mx + dx, my + dy);
    }
    g.globalAlpha = 1;

    // clouds. Fair weather: heaped cumulus in three tones, lit on top, shaded underneath (pink at dusk).
    const cHi = mix(mix([134, 140, 166], T('#ffffff'), d), HZ, 0.08 + gloom * 0.45),
      cMid = mix(cHi, T('#a2b9dc'), 0.33),
      cLo = mix(mix(cHi, T('#93a9cf'), 0.54), SKY_G[2], tw * 0.5 * (1 - gloom));
    if (wx.cover > 0.8) {
      const offset = Math.floor(frame * 0.01) % stratus.width;
      for (let x = -offset; x < W; x += stratus.width) g.drawImage(stratus, x, 0);
    } else {
      // Drift together in separate horizontal slots, including across the wrap.
      const span = W + 90;
      const nC = Math.max(2, Math.round(span / (wx.cover < 0.2 ? 185 : 94)));
      const spacing = span / nC;
      const misty = sc.wx === 'fog';
      for (let i = 0; i < nC; i++) {
        const puffs = cloudShapes[i % cloudShapes.length];
        const width = Math.min(Math.floor(spacing - 12),
          Math.round((i % 3 === 1 ? 34 : 56) + hash(i, 41) * 32));
        const scale = width / 48;
        const base = Math.round(yW * (0.23 + hash(i, 42) * 0.42));
        const x0 = Math.round(((i + 0.5) * spacing + frame * 0.012) % span - 45 - width / 2);
        if (x0 + width < 0 || x0 >= W) continue;
        const sky = bands[Math.round(NB * base / yW)];
        const shades = [cLo, cMid, mix(cMid, cHi, 0.45), cHi].map((c) =>
          css(mix(c, sky, misty ? 0.48 : 0.1)));
        const opacity = (0.36 + d * 0.57) * (i % 3 === 1 ? 0.78 : 1);
        const lift = scale * (misty ? 0.38 : 0.65 + 0.26 * hash(i, 43));
        for (let x = 0; x < width; x++) {
          const u = x / scale;
          let crest = 0;
          for (const [center, radius, height] of puffs) {
            const dx = (u - center) / radius;
            if (Math.abs(dx) >= 1) continue;
            const curve = Math.sqrt(1 - dx * dx);
            crest = Math.max(crest, (height - radius * (1 - curve)) * Math.min(1, curve * 1.4));
          }
          if (!crest) continue;
          // Shade one continuous mass. Keep the texture anchored to the moving cloud.
          const ripple = Math.sin(u * 0.58 + i) + 0.5 * Math.sin(u * 1.37);
          const top = Math.round(lift * (crest + ripple * 0.75));
          const bottom = Math.round(scale * (0.13 * crest + Math.sin(u * 0.35 + i)));
          const depth = top + bottom;
          if (depth < 2) continue;
          for (let j = 0; j < depth; j++) {
            const patch = hash((x >> 2) + i * 31, j >> 1) - 0.5;
            const level = (j + 0.5) / depth;
            const lightness = level + 0.11 * ripple + patch * 0.22;
            const shade = Math.min(3, Math.max(0, Math.floor(lightness * 4)));
            g.globalAlpha = opacity * Math.min(1, depth / 6) * (0.22 + 0.78 * smooth(level * 2));
            R(shades[shade], x0 + x, base + bottom - j);
          }
        }
      }
    }
    g.globalAlpha = 1;
    g.drawImage(terC, 0, 0);

    // the water moves slowly: the same ripples drift and softly brighten and fade, nothing jumps about
    if (!frozen) {
      const hi = css(mix(HZ, [255, 255, 255], 0.3)),
        lake = Math.max(10, hx - 52),
        nR = Math.round((lake * (H - yW)) / 490);
      const open = (x, y) => x >= 0 && x < lake && y < fr[x] - 1;
      for (let i = 0; i < nR; i++) {
        const y = yW + 3 + Math.round(hash(i, 81) * (H - yW) * 0.5),
          len = 3 + ((hash(i, 82) * (2 + (y - yW) * 0.22)) | 0);
        const x = Math.round((hash(i, 83) * lake + frame * 0.02 * (0.4 + hash(i, 84))) % lake);
        if (!open(x, y) || !open(x + len, y)) continue;
        g.globalAlpha = (sc.wx === 'fog' ? 0.04 : 0.08 + d * 0.12) * (0.5 + 0.5 * Math.sin(frame * 0.035 + hash(i, 85) * 6.28));
        R(hi, x, y, len, 1);
      }
      if (body)
        for (let y = yW + 2; y < H; y += 2) {
          // the sun or moon lays a quiet path on the water
          const wv = 2 + (y - yW) * 0.3,
            len = 2 + ((y >> 1) % 3),
            x = Math.round(body[0] + Math.sin(y * 1.7 + frame * 0.03) * wv * 0.5 - len / 2);
          if (!open(x, y) || !open(x + len, y)) continue;
          g.globalAlpha = 0.65 * bodyA * (d > 0.5 ? light.strength : 1);
          R(css(body[1]), x, y, len, 1);
        }
      if (starA > 0.3)
        for (let i = 0; i < W / 22; i++) {
          const x = (hash(i, 96) * W) | 0,
            y = yW + 3 + ((hash(i, 97) * (H - yW) * 0.42) | 0);
          if (open(x, y)) {
            g.globalAlpha = starA * 0.18 * (0.6 + 0.4 * Math.sin(frame * 0.03 + i));
            R('#dfe5fb', x, y);
          }
        }
      g.globalAlpha = 1;
    }
    if (sc.wx === 'fog') {
      const mist = mix(HZ, [229, 236, 250], 0.15 + d * 0.55);
      const fogC = css(mist);
      const [red, green, blue] = mist.map(Math.round);
      const mistRgb = `${red},${green},${blue}`;
      const top = Math.floor(yW * 0.4);
      const opacityStep = 17;
      if (fogLayer.width !== W || fogLayer.height !== H) {
        fogLayer.width = W;
        fogLayer.height = H;
      }
      fog.globalAlpha = 1;
      fog.clearRect(0, 0, W, H);
      // Fade the low mist into the open sky without a visible top edge.
      const haze = fog.createLinearGradient(0, yW * 0.4, 0, yW);
      haze.addColorStop(0, `rgba(${mistRgb},0)`);
      haze.addColorStop(0.35, `rgba(${mistRgb},0.04)`);
      haze.addColorStop(0.75, `rgba(${mistRgb},0.18)`);
      haze.addColorStop(1, `rgba(${mistRgb},${(4 * opacityStep) / 255})`);
      fog.fillStyle = haze;
      fog.fillRect(0, top, W, H - top);

      // Reuse a strip with soft edges for the drifting banks of fog.
      if (fogRibbonColor !== fogC) {
        fogRibbonColor = fogC;
        fogRibbon.width = 1;
        fogRibbon.height = 32;
        const ribbon = fogRibbon.getContext('2d');
        const fade = ribbon.createLinearGradient(0, 0, 0, fogRibbon.height);
        fade.addColorStop(0, `rgba(${mistRgb},0)`);
        fade.addColorStop(0.5, fogC);
        fade.addColorStop(1, `rgba(${mistRgb},0)`);
        ribbon.fillStyle = fade;
        ribbon.fillRect(0, 0, fogRibbon.width, fogRibbon.height);
      }
      for (let b = 0; b < 4; b++) {
        const yb = yW + (b - 0.8) * H * 0.038;
        for (let x = 0; x < W; x += 2) {
          const drift = x * 0.022 + b * 2.4 + frame * 0.012 * (b % 2 ? 1 : -1);
          const y = Math.round(yb + H * 0.018 * Math.sin(drift));
          const half = Math.max(1, Math.round(H * (0.03 + 0.012 * Math.cos(drift * 0.75))));
          fog.globalAlpha = 0.18 + 0.22 * (0.5 + 0.5 * Math.sin(drift * 0.65 + b));
          fog.drawImage(fogRibbon, x, y - half, 2, half * 2);
        }
      }

      // Dither only the mist's opacity. Keep the pattern fixed to the scene as the banks drift.
      const mistImage = fog.getImageData(0, top, W, H - top);
      const pixels = mistImage.data;
      for (let y = top, i = 0; y < H; y++) {
        for (let x = 0; x < W; x++, i += 4) {
          const fade = 1 - smooth((y - yW) / Math.max(1, fr[x] - yW));
          const opacity = (pixels[i + 3] * fade) / opacityStep;
          pixels[i] = red;
          pixels[i + 1] = green;
          pixels[i + 2] = blue;
          pixels[i + 3] = Math.floor(opacity + 1 - bay(x, y)) * opacityStep;
        }
      }
      fog.putImageData(mistImage, 0, top);
      g.globalAlpha = 1;
      g.drawImage(fogLayer, 0, 0);
    }
    g.drawImage(shoreC, 0, 0);
    // smoke whenever someone is up
    if (st.left || st.right || (sc.temp < 8 && !st.asleep)) {
      const sm = T('#eceef6');
      for (let k = 0; k < 6; k++) {
        const ph = (frame / 3 + k * 4) % 24,
          x = hx + 35 + Math.sin((ph + k) * 0.5) * 2 + ph * (gloom > 0.8 ? 0.7 : 0.3),
          y = gy - 44 - ph,
          sz = 1 + ((ph / 7) | 0);
        g.globalAlpha = (1 - ph / 24) * 0.7;
        R(css(sm), x, y, sz + 1, sz);
      }
      g.globalAlpha = 1;
    }
    // fireflies, falling leaves
    if (!snowy && (season === 'summer' || m === 4) && d < 0.45 && wx.gloom < 0.8)
      for (let i = 0; i < 16; i++) {
        const x = W * (0.3 + hash(i, 51) * 0.65) + Math.sin(frame * 0.05 + i) * 3,
          y =
            fr[Math.min(W - 1, Math.max(0, x | 0))] -
            2 -
            hash(i, 52) * 16 +
            Math.cos(frame * 0.04 + i * 2) * 2;
        if ((((frame / 5) | 0) + i) % 5 > 1) {
          g.globalAlpha = 0.9;
          R(css(LIT_HI), x, y);
        }
      }
    if (season === 'autumn' && leaf && !snowy)
      for (let i = 0; i < 5; i++) {
        const ph = (frame * 0.35 + i * 9) % 40;
        g.globalAlpha = 0.9;
        R(
          css(T(leaf[i % 2])),
          bx - 6 + i * 3 + Math.sin(ph * 0.3 + i) * 3 - ph * 0.15,
          bBase - 26 + ph
        );
      }
    g.globalAlpha = 1;

    // the little person
    if (manual !== true) guyTick();
    guy.box = null;
    if (guy.out && guy.x >= 0) {
      const cx = Math.round(guy.x),
        fy = Math.round(guy.y),
        ice = guyOnIce(),
        walking = keys.size > 0 || walkPath.length > 0 || (!guy.resumeAt && guy.wait === 0),
        dr = guy.dir;
      const f = !walking
        ? 0
        : ice
          ? Math.floor(guy.step / 3) & 1
            ? 3
            : 1
          : Math.floor(guy.step / 1.6) & 3;
      // rain: a yellow raincoat with the hood up, and green wellies
      const wet = sc.wx === 'rain',
        cold = season === 'winter' && !wet,
        busy = !walking && !ice && !guy.resumeAt && season !== 'winter' && !wet,
        face = busy ? 's' : guy.face;
      const C = (h) => css(T(h)),
        pal = {
          h: C('#7a4a34'),
          H: C('#553024'),
          i: C('#9a6444'),
          s: C('#f0c39a'),
          S: C('#d39c78'),
          y: C(wet ? '#f5cf2a' : cold ? '#3f8f9a' : '#e3a92f'),
          Y: C(wet ? '#c99a12' : cold ? '#2f6f7c' : '#b98024'),
          l: C(wet ? '#fbe36a' : cold ? '#58a9b2' : '#f3c95c'),
          t: C(wet ? '#3e4a6b' : '#56607f'),
          p: C('#2f3140'),
          P: C('#484b5e'),
          b: C(wet ? '#3f7a4a' : '#7a5a44'),
          c: C('#dba63c'),
          C: C('#b5822c'),
          w: C('#f4f5f8'),
          o: C('#9a7410'),
        };
      g.globalAlpha = 0.22;
      R('#0b0c16', cx - 3, fy, 7, 1);
      R('#0b0c16', cx - 2, fy + 1, 5, 1);
      g.globalAlpha = 1;
      if (ice) {
        R(C('#e6ebf7'), cx - 3, fy, 3, 1);
        R(C('#e6ebf7'), cx + 1, fy, 3, 1);
      }
      (wet ? GUY_TOP_RAIN : GUY_TOP)[face].concat(GUY_LEGS[face][f]).forEach((row, j) => {
        for (let i = 0; i < 9; i++) {
          let ch = row[i];
          if (ch === '.') continue;
          if (cold && j === 5 && (ch === 's' || ch === 'S')) ch = 'w'; // winter: a mustard beanie over the hair, a scarf at the neck
          if (wet && j === 15 && (ch === 'p' || ch === 'P')) ch = 'b'; // wellies come up the shin
          R(pal[ch], cx - 4 + (face === 's' && dr < 0 ? 8 - i : i), fy - 17 + j);
        }
      });
      // winter: a knitted beanie, a rounded crown over a ribbed cuff, pulled down to the fringe
      if (cold)
        GUY_HAT.forEach((row, j) => {
          for (let i = 0; i < 9; i++)
            if (row[i] !== '.')
              R(pal[row[i]], cx - 4 + (face === 's' && dr < 0 ? 8 - i : i), fy - 18 + j);
        });
      if (busy) {
        if (season === 'spring' || season === 'summer') {
          R(C('#9da3b8'), cx + dr * 4 - (dr < 0 ? 1 : 0), fy - 7, 2, 2);
          R(C('#8aadf4'), cx + dr * 5, fy - 5 + (frame % 3), 1, 1);
        } else if (season === 'autumn') {
          R(C('#8a5a44'), cx + dr * 4, fy - 10, 1, 10);
          R(C('#8a5a44'), cx + dr * 4 - 1, fy, 3, 1);
        }
      }
      const remaining = heartUntil - performance.now();
      if (remaining > 0) {
        const y = fy - 27 - (calm ? 0 : Math.round(7 * (1 - remaining / 1200)));
        g.globalAlpha = calm ? 1 : Math.min(1, remaining / 400);
        const pink = '#f07892';
        R(pink, cx - 2, y, 2, 1);
        R(pink, cx + 1, y, 2, 1);
        R(pink, cx - 3, y + 1, 7, 2);
        R('#ffd2dc', cx - 2, y + 1);
        R(pink, cx - 2, y + 3, 5, 1);
        R(pink, cx - 1, y + 4, 3, 1);
        R(pink, cx, y + 5);
        g.globalAlpha = 1;
      }
      guy.box = [cx - 5, fy - 19, 11, 21];
    }

    // A thinner veil drifts in front of the trees, cottage and character.
    if (sc.wx === 'fog') {
      for (let x = 0; x < W; x += 2) {
        const phase = x * 0.026 + frame * 0.009;
        const bank = H * (0.81 + 0.032 * Math.sin(phase) + 0.014 * Math.cos(phase * 2));
        g.globalAlpha = 0.22 + 0.09 * Math.cos(phase * 0.7);
        g.drawImage(fogRibbon, x, Math.round(bank - H * 0.21), 2, Math.round(H * 0.42));
        g.globalAlpha = 0.11 + 0.07 * Math.sin(phase);
        g.drawImage(fogRibbon, x, Math.round(H * 0.82), 2, Math.round(H * 0.28));
      }
      g.globalAlpha = 1;
    }

    // weather
    if (sc.wx === 'rain') {
      // two layers of thin, steep streaks: far ones shorter and fainter, near ones longer. Nothing is drawn on the ground.
      const col = css(mix(HZ, [200, 212, 245], 0.6)),
        tr = performance.now() / 1000;
      for (let layer = 0; layer < 2; layer++) {
        // few, faint and all at one speed per layer: many bright drops at mixed speeds make the whole picture shimmer
        const n = (W * H) / (layer ? 800 : 480),
          len = layer ? 7 : 5,
          sp = layer ? 210 : 150;
        g.globalAlpha = layer ? 0.3 : 0.15;
        for (let i = 0; i < n; i++) {
          const y = (hash(i, 62 + layer) * H + tr * sp) % H;
          R(col, (hash(i, 61 + layer) * (W + 40) - y * 0.16 + W + 40) % (W + 40), y, 1, len);
        }
      }
    }
    if (sc.wx === 'snow') {
      const n = (W * H) / 300;
      for (let i = 0; i < n; i++) {
        const big = hash(i, 71) > 0.82,
          v = 0.3 + hash(i, 72) * 0.5 + (big ? 0.3 : 0);
        g.globalAlpha = big ? 0.95 : 0.75;
        R(
          '#ffffff',
          (hash(i, 73) * W + Math.sin(frame * 0.07 + i) * 2.5 + frame * 0.12 + W) % W,
          (hash(i, 74) * H + frame * v) % H,
          big ? 2 : 1,
          big ? 2 : 1
        );
      }
    }

    g.globalAlpha = 1;
  }

  /* ===== the live line, and the mockup controls ===== */
  const $ = (id) => document.getElementById(id);
  function refresh() {
    void checkWeather();
    const sc = now(),
      d = daylight(sc.t, sc.month);
    const say = (id, v) => {
      const el = $(id);
      if (el) el.textContent = v;
    };
    $('pvAP').textContent = d >= 0.5 ? 'Day' : 'Night';
    $('pvLive').hidden = sc.live;
    $('mock').dataset.custom = String(!sc.live);
    $('mock').innerHTML = d >= 0.5 ? SUN_ICON : MOON_ICON;
    try {
      if (sc.live) sessionStorage.removeItem('tdh-scene');
      else
        sessionStorage.setItem(
          'tdh-scene',
          JSON.stringify({ t: sc.t, month: sc.month, wx: sc.wx, temp: sc.temp })
        );
    } catch (e) {}
    document
      .querySelectorAll('#pvSeason button')
      .forEach((b) =>
        b.setAttribute('aria-pressed', String(SEASON[+b.dataset.month] === SEASON[sc.month]))
      );
    document
      .querySelectorAll('#pvWx button')
      .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.wx === sc.wx)));
    draw();
    setDial(sc.t);
  }
  // A mild winter preview keeps the lake open until colder weather is selected.
  function previewTemperature(month, wx) {
    if (wx === 'snow') return -3;
    return { winter: 2, spring: 9, summer: 21, autumn: 10 }[SEASON[month]];
  }
  const manual = () => {
    now();
    scene.live = false;
  };
  $('pvLive').addEventListener('click', () => {
    scene.live = true;
    refresh();
  });
  /* the clock: an ordinary face you wind by dragging the hour hand around it. */
  const dial = $('dial'),
    dg = dial.getContext('2d');
  // plotted circles: for a radius, how far each row reaches from the centre. Concentric ones give clean, even rings.
  const discRows = (R) => {
    const half = new Array(R + 1).fill(-1);
    let x = R,
      y = 0,
      err = 1 - R;
    while (x >= y) {
      half[y] = Math.max(half[y], x);
      half[x] = Math.max(half[x], y);
      y++;
      if (err < 0) err += 2 * y + 1;
      else {
        x--;
        err += 2 * (y - x) + 1;
      }
    }
    return half;
  };
  const DISCS = [15, 14, 12, 11].map((R) => [R, discRows(R)]);
  const inDisc = (k, dx, dy) => {
    const [R, half] = DISCS[k];
    return Math.abs(dy) <= R && Math.abs(dx) <= half[Math.abs(dy)];
  };
  // the clock keeps one set of colours in every flavour: it is an object, not a surface
  const CLK = {
    out: '#5b6078',
    rim: '#8087a2',
    rimLit: '#b8c0e0',
    face: '#dce0f2',
    shade: '#b8c0e0',
    tick: '#8087a2',
    hand: '#363a4f',
    minute: '#6e738d',
  }; // mid tones only, no black: it has to sit on light and dark plates alike
  function setDial(t) {
    const c = 16,
      P = (col, x, y) => {
        dg.fillStyle = col;
        dg.fillRect(x, y, 1, 1);
      };
    dg.clearRect(0, 0, 33, 33);
    // from the outside in: a dark outline, a two-cell rim lit from the upper left, a dark inner line, then the face with a shaded lower right
    for (let dy = -15; dy <= 15; dy++)
      for (let dx = -15; dx <= 15; dx++) {
        if (!inDisc(0, dx, dy)) continue;
        P(
          !inDisc(1, dx, dy)
            ? CLK.out
            : !inDisc(2, dx, dy)
              ? dx + dy < -9
                ? CLK.rimLit
                : CLK.rim
              : !inDisc(3, dx, dy)
                ? CLK.out
                : Math.hypot(dx + 3, dy + 3) > 11.2
                  ? CLK.shade
                  : CLK.face,
          c + dx,
          c + dy
        );
      }
    [
      [0, -10],
      [10, 0],
      [0, 10],
      [-10, 0],
    ].forEach(([dx, dy]) => P(CLK.tick, c + dx, c + dy));
    // Hands only ever point at the twelve hour marks. At this size just three slopes draw cleanly (straight, one-in-two, two-in-one),
    // and turned through the four quarters they give exactly twelve crisp positions, so a hand never looks bent.
    const hand = (k, len, col) => {
      const b = k % 3,
        q = Math.floor(k / 3),
        n = b ? Math.round(len / 1.118) : len;
      for (let i = 1; i <= n; i++) {
        let x = b === 0 ? 0 : b === 1 ? Math.floor(i / 2) : i,
          y = b === 2 ? -Math.floor(i / 2) : -i;
        for (let r = 0; r < q; r++) [x, y] = [-y, x];
        P(col, c + x, c + y);
      }
    };
    hand(Math.floor((t % 1) * 12 + 1e-6) % 12, 10, CLK.minute);
    hand(Math.floor((t % 12) + 1e-6) % 12, 6, CLK.hand); // the hour hand stays on its hour until the next one starts; rounding it made 7:40 read as 8:40
    [
      [0, 0],
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ].forEach(([dx, dy]) => P(CLK.hand, c + dx, c + dy)); // the hub
    dial.setAttribute('aria-valuetext', fmtT(t));
  }
  /* winding: the hour hand points at the pointer. Of the two times of day that put it there, the one nearer the current time wins,
     so going round twice goes through a whole day. The minute hand just follows along. */
  let winding = false;
  const windTo = (e) => {
    const r = dial.getBoundingClientRect(),
      a = Math.atan2(e.clientX - r.left - r.width / 2, -(e.clientY - r.top - r.height / 2));
    const h12 = ((((a / (2 * Math.PI)) * 12 + 0.5) % 12) + 12) % 12,
      cur = now().t; // half an hour either side of a mark belongs to that hour, so the hand sits under the pointer
    let d = (h12 - (cur % 12) + 12) % 12;
    if (d > 6) d -= 12;
    const t = (((Math.round((cur + d) * 12) / 12) % 24) + 24) % 24;
    if (t !== scene.t || scene.live) {
      manual();
      scene.t = t;
      refresh();
    }
  };
  dial.addEventListener('pointerdown', (e) => {
    dial.setPointerCapture(e.pointerId);
    winding = true;
    dial.style.cursor = 'grabbing';
    windTo(e);
  });
  dial.addEventListener('pointermove', (e) => {
    if (winding) windTo(e);
  });
  const windEnd = () => {
    winding = false;
    dial.style.cursor = '';
  };
  dial.addEventListener('pointerup', windEnd);
  dial.addEventListener('pointercancel', windEnd);
  $('pvAP').addEventListener('click', () => {
    const sc = now(),
      light = daylight(sc.t, sc.month) >= 0.5;
    manual();
    scene.t = light ? 0 : 12;
    refresh();
  });
  dial.addEventListener('keydown', (e) => {
    const step = { ArrowRight: 0.5, ArrowUp: 0.5, ArrowLeft: -0.5, ArrowDown: -0.5 }[e.key];
    if (!step) return;
    e.preventDefault();
    manual();
    scene.t = (scene.t + step + 24) % 24;
    refresh();
  });
  $('pvSeason').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    manual();
    scene.month = +b.dataset.month;
    scene.temp = previewTemperature(scene.month, scene.wx);
    refresh();
  });
  $('pvWx').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    manual();
    scene.wx = b.dataset.wx;
    scene.temp = previewTemperature(scene.month, scene.wx);
    refresh();
  });

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && scene.live) refresh();
  });
  new ResizeObserver(draw).observe(box);
  // Fonts can finish loading after the first frame and wrap the mobile links.
  new ResizeObserver(() => {
    if (phone() && document.body.dataset.kind === 'home') {
      statKey = '';
      draw(true);
    }
  }).observe(document.querySelector('.topnav'));
  /* carry on from where the previous page left the clouds and the little person */
  try {
    const last = JSON.parse(sessionStorage.getItem('tdh-scene-shot') || 'null');
    if (last && typeof last.frame === 'number') frame = last.frame;
    if (last && last.guy && typeof last.guy.x === 'number') Object.assign(guy, last.guy);
    if (last && typeof last.visitUntil === 'number') visitUntil = last.visitUntil;
    if (last && typeof last.stayInUntil === 'number') stayInUntil = last.stayInUntil;
  } catch (e) {}
  /* a visitor's own setting lasts for the visit */
  try {
    const saved = JSON.parse(sessionStorage.getItem('tdh-scene') || 'null');
    if (saved?.holidayPreview) {
      sessionStorage.removeItem('tdh-scene');
    } else if (saved && typeof saved.t === 'number') {
      now();
      scene.live = false;
      Object.assign(scene, saved);
    }
  } catch (e) {}
  refresh();
  // Keep the landscape still behind reading panels. Rain uses the same
  // scheduler as the character so a rain frame never needs a second draw.
  let animationTimer;
  let nextStep = 0;
  function animate() {
    clearTimeout(animationTimer);
    if (document.hidden || document.body.dataset.kind !== 'home' || calm) return;
    const time = performance.now();
    const step = time >= nextStep;
    if (step) {
      nextStep = time + 150;
      frame++;
    }
    const raining = scene.wx === 'rain';
    if (step || raining) draw(!step);
    animationTimer = setTimeout(animate, raining ? 50 : 150);
  }
  new MutationObserver(animate).observe(document.body, {
    attributes: true,
    attributeFilter: ['data-kind'],
  });
  document.addEventListener('visibilitychange', animate);
  animate();
  // Refresh the clock and lighting even on a static reading screen.
  setInterval(() => {
    if (!document.hidden && scene.live) refresh();
  }, 30000);
  // Reduced motion redraws only every 20 seconds, so clear the still heart explicitly.
  function greet() {
    heartUntil = performance.now() + 1200;
    draw(true);
    if (calm) setTimeout(() => draw(true), 1250);
  }

  /* walking and greeting the little person */
  let guyTimer = 0;
  addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (
      document.querySelector('dialog[open]') ||
      !'wasd'.includes(k) ||
      k.length !== 1 ||
      e.ctrlKey ||
      e.metaKey ||
      e.altKey ||
      /INPUT|TEXTAREA/.test(document.activeElement.tagName) ||
      document.body.dataset.kind !== 'home' ||
      (goingHome && !cancelCallHome())
    )
      return;
    walkPath = [];
    keys.add(k);
    if (!guyTimer) guyTimer = setInterval(guyManual, 33);
  });
  const guyStop = (k) => {
    if (k) keys.delete(k);
    else keys.clear();
    if (!keys.size && guyTimer) {
      clearInterval(guyTimer);
      guyTimer = 0;
      if (guy.out) guyRest();
    }
  };
  addEventListener('keyup', (e) => guyStop(e.key.toLowerCase()));
  addEventListener('blur', () => guyStop());
  const scenePoint = (e) => {
    const r = cv.getBoundingClientRect();
    return [(e.clientX - r.left) / S, (e.clientY - r.top) / S];
  };
  const guyHit = ([x, y]) => {
    const b = guy.box;
    if (!b) return false;
    return x >= b[0] && x <= b[0] + b[2] && y >= b[1] && y <= b[1] + b[3];
  };
  // the front door and its steps
  const doorHit = ([x, y]) =>
    !!stat && x >= stat.hx + 17 && x <= stat.hx + 29 && y >= stat.gy - 17 && y <= stat.gy + 2;
  box.addEventListener('click', (e) => {
    const point = scenePoint(e);
    const home = document.body.dataset.kind === 'home';
    if (guyHit(point)) {
      if (home) {
        if (!goingHome) {
          guyRest();
          guy.face = 'f';
        }
        greet();
      } else {
        document.querySelector(`.tdh-tabs a[href="${box.dataset.about}"]`)?.click();
      }
      return;
    }
    if (home && doorHit(point)) {
      if (guy.out && guy.x >= 0 && !goingHome) {
        // already outside: the door calls them home, and the next tick walks them back to it
        // (a visit keeps running underneath, so walking them yourself can cancel the call)
        stayInUntil = Date.now() + visitLength;
        guy.resumeAt = 0;
        guy.wait = 0;
        return;
      }
      visitUntil = Date.now() + visitLength;
      stayInUntil = 0;
      goingHome = false;
      if (guy.out && guy.x >= 0) {
        // on the way in: they turn around and stay out after all
        walkPath = [];
        guy.resumeAt = 0;
        guyPick();
      } else {
        guy.out = true;
        guy.x = stat.hx + 23;
        guy.y = stat.gy + 5;
        guy.face = 'f';
        walkPath = [];
        guy.resumeAt = 0;
        guyPick();
        guy.wait = 8;
      }
      greet();
      return;
    }
    if (!home || !guy.out) return;
    const [x, y] = point.map(Math.round);
    const path = guyPathTo(x, y);
    if (!path.length || (goingHome && !cancelCallHome())) return;
    if (calm) {
      guyMove(x, y);
      guyRest();
    } else {
      walkPath = path;
      guy.resumeAt = 0;
      guy.wait = 0;
    }
    draw(true);
  });
  box.addEventListener('mousemove', (e) => {
    const p = scenePoint(e);
    box.style.cursor =
      guyHit(p) || (document.body.dataset.kind === 'home' && doorHit(p)) ? 'pointer' : '';
  });

  /* Keep the picture still between pages: when this page is left, hand the next one a snapshot of the scene.
     The layout shows it at once, so there is no flat-colour flash while the next canvas is being painted. */
  const saveShot = () => {
    try {
      sessionStorage.setItem(
        'tdh-scene-shot',
        JSON.stringify({
          w: W,
          h: H,
          url: cv.toDataURL('image/png'),
          // where the clouds and the little person had got to, so they carry on instead of starting over
          frame,
          guy: { x: guy.x, y: guy.y, dir: guy.dir, face: guy.face, tx: guy.tx, ty: guy.ty },
          visitUntil,
          stayInUntil,
        })
      );
    } catch (e) {}
  };
  addEventListener('pagehide', saveShot);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) saveShot();
  });

  /* keys: Escape closes the panel back to the picture, "/" opens search */
  document.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || document.querySelector('dialog[open]')) return;
    const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName ?? '');
    const home = document.body.dataset.kind === 'home';
    if (e.key === 'Escape' && !home && !typing)
      document.querySelector('.tdh-tabs a[aria-label="Close"]')?.click();
    else if (e.key === '/' && !typing && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      document.querySelector(`${home ? '.topnav' : '.tdh-tabs'} a[aria-label="Search"]`)?.click();
    }
  });
}
