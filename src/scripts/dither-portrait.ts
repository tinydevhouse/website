/**
 * Turns a photo into a dithered picture in the current tone's own colours, so it
 * sits with the pixel art instead of looking like a photograph dropped onto the page.
 *
 * Markup: <figure data-dither-portrait><img /><canvas></canvas></figure>
 * Optional: data-dither-cell="3" sets the size of one dot in CSS pixels (default 3,
 * one scene pixel; 1 gives the fine newspaper-like dither).
 */
const BAYER = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

/** The picture's two tones, taken from the theme. They are sorted by brightness before
 *  use, so shadows stay dark and highlights light in the day flavour as well as at night. */
const TONES = ['var(--paper)', 'var(--ink)'];

const brightness = (c: number[]) => c[0] * 0.299 + c[1] * 0.587 + c[2] * 0.114;

const parseColor = (value: string) => {
  const probe = document.createElement('span');
  probe.style.color = value;
  document.body.append(probe);
  const color = getComputedStyle(probe).color;
  probe.remove();

  const channels = color.match(/\d+(\.\d+)?/g)?.map(Number) ?? [0, 0, 0];
  return channels.slice(0, 3);
};

const drawPortrait = (figure: Element) => {
  const image = figure.querySelector('img');
  const canvas = figure.querySelector('canvas');

  if (!(image instanceof HTMLImageElement) || !(canvas instanceof HTMLCanvasElement)) return;

  const paint = () => {
    // Off screen there is no size to draw at. The size observer calls again when it returns.
    if (!figure.clientWidth || !image.naturalWidth) return;
    figure.removeAttribute('data-dither-failed');

    try {
      const cell = Number(figure.getAttribute('data-dither-cell')) || 3;
      // clientWidth leaves any border out, so the cells divide the picture exactly
      const cells = Math.max(
        1,
        Math.round(Math.min(figure.clientWidth, figure.clientHeight) / cell)
      );

      // The canvas holds one pixel per cell; CSS scales it up without smoothing.
      canvas.width = cells;
      canvas.height = cells;

      const target = canvas.getContext('2d', { willReadFrequently: true });
      if (!target) throw new Error('Could not create portrait canvas context.');

      const cropSize = Math.min(image.naturalWidth, image.naturalHeight);
      const sx = (image.naturalWidth - cropSize) / 2;
      const sy = (image.naturalHeight - cropSize) / 2;
      target.drawImage(image, sx, sy, cropSize, cropSize, 0, 0, cells, cells);

      const frame = target.getImageData(0, 0, cells, cells);
      const pixels = frame.data;
      const tones = TONES.map(parseColor).sort((a, b) => brightness(a) - brightness(b));
      const top = tones.length - 1;

      for (let y = 0; y < cells; y += 1) {
        for (let x = 0; x < cells; x += 1) {
          const i = (y * cells + x) * 4;
          const luma = (pixels[i] * 0.299 + pixels[i + 1] * 0.587 + pixels[i + 2] * 0.114) / 255;
          // nudge each cell by the dither pattern, then snap it to the nearest tone
          const bayer = (BAYER[y % 4][x % 4] + 0.5) / 16 - 0.5;
          const level = Math.min(top, Math.max(0, Math.round(luma * top + bayer * 0.32)));
          const color = tones[level];

          pixels[i] = color[0];
          pixels[i + 1] = color[1];
          pixels[i + 2] = color[2];
          pixels[i + 3] = 255;
        }
      }

      target.putImageData(frame, 0, 0);
      figure.setAttribute('data-dither-ready', 'true');
    } catch {
      figure.removeAttribute('data-dither-ready');
      figure.setAttribute('data-dither-failed', 'true');
    }
  };

  image.addEventListener('load', paint, { once: true });
  // Runs once straight away, then whenever the portrait changes size or its page is shown again.
  new ResizeObserver(paint).observe(figure);

  // The colours follow the scene's time of day, so repaint when the tone changes.
  const toneObserver = new MutationObserver(paint);
  toneObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-tone'],
  });
};

export function mountDitherPortraits(root: ParentNode) {
  root.querySelectorAll('[data-dither-portrait]').forEach((figure) => drawPortrait(figure));
}
