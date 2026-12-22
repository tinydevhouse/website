import sharp from 'sharp';

// Bake only the light/dark pattern. CSS supplies both inks as the scene changes.
export async function portraitMask(file: string, size = 264) {
  const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const rgb = await sharp(file)
    .autoOrient()
    .resize(size, size, { position: 'centre' })
    .removeAlpha()
    .toColourspace('srgb')
    .raw()
    .toBuffer();
  const mask = Buffer.alloc(size * size * 2);
  for (let i = 0; i < size * size; i++) {
    const j = i * 3;
    const light = (rgb[j] * 0.299 + rgb[j + 1] * 0.587 + rgb[j + 2] * 0.114) / 255;
    const threshold = (bayer[(Math.floor(i / size) % 4) * 4 + ((i % size) % 4)] + 0.5) / 16;
    mask[2 * i + 1] = light + (threshold - 0.5) * 0.32 >= 0.5 ? 255 : 0;
  }
  const png = await sharp(mask, { raw: { width: size, height: size, channels: 2 } })
    .png({ palette: true, colours: 2 })
    .toBuffer();
  return `url(data:image/png;base64,${png.toString('base64')})`;
}
