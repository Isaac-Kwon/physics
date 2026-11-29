// Regenerates the PWA icons in public/icons/ from the favicon artwork. Run: node scripts/make-icons.mjs
import sharp from 'sharp';
import fs from 'node:fs/promises';

const ART = '<path d="M4 26 C 12 22, 18 14, 28 5" stroke="#5fe1ff" stroke-width="2.2" fill="none" stroke-linecap="round"/><circle cx="16" cy="16" r="2.2" fill="#ffb547"/>';
// "any": the favicon as is (rounded tile). "maskable": full-bleed square, artwork inside the 80% safe zone.
const ANY = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="6" fill="#05060a"/>${ART}</svg>`;
const MASKABLE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" fill="#05060a"/><g transform="translate(16 16) scale(0.7) translate(-16 -16)">${ART}</g></svg>`;
// iOS adds its own rounding and does not allow transparency.
const APPLE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" fill="#05060a"/><g transform="translate(16 16) scale(0.85) translate(-16 -16)">${ART}</g></svg>`;

const out = [
  ['icon-192.png', ANY, 192],
  ['icon-512.png', ANY, 512],
  ['maskable-512.png', MASKABLE, 512],
  ['apple-touch-icon.png', APPLE, 180],
];
await fs.mkdir('public/icons', { recursive: true });
for (const [name, svg, size] of out) {
  await sharp(Buffer.from(svg), { density: (72 * size) / 32 }).resize(size, size).png().toFile(`public/icons/${name}`);
  console.log(name);
}
