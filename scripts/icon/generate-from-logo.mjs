// Generates the icon set from the master logo (assets/logo/rooots-logo.png, 1024 px, transparent corners).
// Usage: node scripts/icon/generate-from-logo.mjs
//
// Outputs in assets/images/: icon, android-icon-{foreground,background,monochrome}, splash-icon (empty), sprout-* (animated splash layers),
// notification-icon (simplified silhouette, drawn separately because the full logo is unreadable at 24 dp), favicon.
import { writeFileSync } from 'node:fs';

import sharp from 'sharp';

const SRC = new URL('../../assets/logo/rooots-logo.png', import.meta.url).pathname;
const OUT = new URL('../../assets/images/', import.meta.url);
const SIZE = 1024;
const GREEN = '#2C5F35'; // average of the logo background, used to fill the transparent corners
// Centre of the artwork (ring + text + roots) inside the source image.
const CX = 505;
const CY = 498;

const save = (name, buf) => writeFileSync(new URL(name, OUT), buf);
// RGB image + single-channel mask (any image buffer) -> RGBA PNG.
async function withAlpha(rgbBuf, maskBuf) {
  const alpha = await sharp(maskBuf).extractChannel(0).raw().toBuffer();
  const rgb = await sharp(rgbBuf).removeAlpha().raw().toBuffer();
  const out = Buffer.alloc(SIZE * SIZE * 4);
  for (let i = 0; i < SIZE * SIZE; i++) {
    out[i * 4] = rgb[i * 3];
    out[i * 4 + 1] = rgb[i * 3 + 1];
    out[i * 4 + 2] = rgb[i * 3 + 2];
    out[i * 4 + 3] = alpha[i];
  }
  return sharp(out, { raw: { width: SIZE, height: SIZE, channels: 4 } })
    .png()
    .toBuffer();
}
const disc = (r, feather) =>
  Buffer.from(
    `<svg width="${SIZE}" height="${SIZE}"><defs><radialGradient id="g" cx="50%" cy="50%" r="50%"><stop offset="${((r - feather) / (SIZE / 2)) * 100}%" stop-color="#fff"/><stop offset="${(r / (SIZE / 2)) * 100}%" stop-color="#000"/></radialGradient></defs><rect width="${SIZE}" height="${SIZE}" fill="url(#g)"/></svg>`,
  );

// The source has transparent corners and a soft grey shadow under the rounded square. Each such
// pixel takes the colour of the first opaque pixel found walking towards the centre, so the icon
// has no grey fringe and no odd corners.
async function opaqueSquare() {
  const { data } = await sharp(SRC).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const solid = (x, y) => data[(y * SIZE + x) * 4 + 3] >= 215;
  const out = Buffer.alloc(SIZE * SIZE * 3);
  const mid = SIZE / 2;
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      let sx = x;
      let sy = y;
      for (let n = 0; !solid(Math.round(sx), Math.round(sy)) && n < SIZE; n++) {
        const d = Math.hypot(mid - sx, mid - sy) || 1;
        sx += ((mid - sx) / d) * 2;
        sy += ((mid - sy) / d) * 2;
      }
      const i = (Math.round(sy) * SIZE + Math.round(sx)) * 4;
      for (let c = 0; c < 3; c++) out[(y * SIZE + x) * 3 + c] = data[i + c];
    }
  }
  return sharp(out, { raw: { width: SIZE, height: SIZE, channels: 3 } })
    .png()
    .toBuffer();
}

// Full-bleed square version of the logo (the platform applies its own mask).
const square = await sharp(await opaqueSquare())
  .extract({ left: 48, top: 40, width: 920, height: 920 })
  .resize(SIZE, SIZE)
  .png()
  .toBuffer();

// Logo cropped to a feathered disc (adaptive-icon foreground / monochrome source).
// Android keeps the central 66 % (radius ~340) of the 1024 canvas visible, the artwork fits inside r = 320.
async function logoDisc(k = 0.78) {
  const logo = await sharp(SRC)
    .flatten({ background: GREEN })
    .resize(Math.round(SIZE * k), Math.round(SIZE * k))
    .png()
    .toBuffer();
  const canvas = await sharp({
    create: { width: SIZE, height: SIZE, channels: 3, background: GREEN },
  })
    .composite([
      {
        input: logo,
        left: Math.round(SIZE / 2 - CX * k),
        top: Math.round(SIZE / 2 - CY * k),
      },
    ])
    .png()
    .toBuffer();
  const mask = await sharp(disc(350, 28)).extractChannel(0).toBuffer();
  return { rgb: canvas, mask };
}

const { rgb, mask } = await logoDisc();
const foreground = await withAlpha(rgb, mask);
save('android-icon-foreground.png', foreground);

// Background layer: a smooth gradient of the logo's colours, so the feathered edge of the foreground melts into it.
save(
  'android-icon-background.png',
  await sharp(
    Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}"><defs><radialGradient id="g" cx="50%" cy="50%" r="70%"><stop offset="0%" stop-color="#1B4527"/><stop offset="55%" stop-color="#2E6B3A"/><stop offset="100%" stop-color="#4A8040"/></radialGradient></defs><rect width="${SIZE}" height="${SIZE}" fill="url(#g)"/></svg>`,
    ),
  )
    .png()
    .toBuffer(),
);

// Themed (monochrome) icon: alpha only, keep what is lighter than the logo background.
const keyed = await sharp(rgb)
  .grayscale()
  .linear(255 / (128 - 92), (-92 * 255) / (128 - 92))
  .toBuffer();
// Tighter than the foreground disc (ring + the text band), so background highlights stay out.
const monoMask = await sharp(
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}"><defs><filter id="b"><feGaussianBlur stdDeviation="5"/></filter></defs><rect width="${SIZE}" height="${SIZE}" fill="#000"/><g fill="#fff" filter="url(#b)"><circle cx="512" cy="512" r="272"/><rect x="190" y="492" width="644" height="165"/></g></svg>`,
  ),
)
  .extractChannel(0)
  .toBuffer();
const monoAlpha = await sharp(keyed)
  .composite([{ input: monoMask, blend: 'multiply' }])
  .toBuffer();
save(
  'android-icon-monochrome.png',
  await withAlpha(
    await sharp({
      create: { width: SIZE, height: SIZE, channels: 3, background: '#ffffff' },
    })
      .png()
      .toBuffer(),
    monoAlpha,
  ),
);

save('icon.png', square);
save('favicon.png', await sharp(square).resize(48, 48).png().toBuffer());

// Simplified silhouette: two big leaves and a stem, drawn in a 96 box.
const leaf = (fill, flip) =>
  `<path transform="${flip ? 'translate(96 0) scale(-1 1)' : ''}" d="M49 63 C 47 32 64 11 92 6 C 94 38 79 62 49 63 Z" fill="${fill}"/>`;
const sprout = (fill) =>
  `${leaf(fill, false)}${leaf(fill, true)}<rect x="43" y="52" width="10" height="40" rx="5" fill="${fill}"/>`;

// Notification icon: fills the canvas, white (Android only uses the alpha channel).
save(
  'notification-icon.png',
  await sharp(
    Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96">${sprout('#fff')}</svg>`,
    ),
    { density: 288 },
  )
    .resize(96, 96)
    .png()
    .toBuffer(),
);

// Native splash: an empty transparent image, so only the background colour shows. The app then
// plays the animated sprout (src/components/animated-splash.tsx) from the three layers below.
save(
  'splash-icon.png',
  await sharp({
    create: { width: SIZE, height: SIZE, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .png()
    .toBuffer(),
);
const layer = (body) =>
  sharp(
    Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96">${body}</svg>`,
    ),
    { density: 288 },
  )
    .resize(384, 384)
    .png()
    .toBuffer();
save('sprout-leaf-right.png', await layer(leaf('#fff', false)));
save('sprout-leaf-left.png', await layer(leaf('#fff', true)));
save(
  'sprout-stem.png',
  await layer('<rect x="43" y="52" width="10" height="40" rx="5" fill="#fff"/>'),
);

console.log('Icon set generated in assets/images/');
