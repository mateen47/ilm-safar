// Draws the app icon and splash (a gold knowledge-diamond inside the glowing
// tunnel rings) with pngjs, so no image assets or editors are needed.
//   node scripts/make-icon.mjs && npx capacitor-assets generate --android ...
import { PNG } from 'pngjs';
import fs from 'node:fs';

const NAVY_IN = [16, 24, 64], NAVY_OUT = [5, 8, 22];
const CYAN = [56, 225, 255], GOLD = [255, 209, 102], GOLD_DEEP = [255, 150, 60];

const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

/**
 * size: square side in px; logo: logo radius as a fraction of the side;
 * bg: draw the navy background (false = transparent, for adaptive foreground).
 */
function render(size, { logo = 0.36, bg = true, rings = true }) {
  const png = new PNG({ width: size, height: size });
  const R = size * logo;
  const c = size / 2;
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const x = px + 0.5 - c, y = py + 0.5 - c;
      let col = [0, 0, 0], a = 0;
      if (bg) {
        const t = Math.min(1, Math.hypot(x, y) / (size * 0.72));
        col = mix(NAVY_IN, NAVY_OUT, t); a = 1;
      }
      const over = (rgb, alpha) => {
        if (alpha <= 0) return;
        alpha = Math.min(1, alpha);
        const na = alpha + a * (1 - alpha);
        col = col.map((v, i) => (rgb[i] * alpha + v * a * (1 - alpha)) / (na || 1));
        a = na;
      };
      // Tunnel rings: concentric ellipses with a soft glow.
      if (rings) {
        for (let k = 0; k < 4; k++) {
          const rx = R * (1.25 - k * 0.24), ry = rx * 0.66;
          const d = Math.abs(Math.hypot(x / rx, (y - R * 0.06) / ry) - 1) * ry;
          const w = R * 0.022;
          const fade = 1 - k * 0.2;
          over(CYAN, (Math.exp(-((d / w) ** 2)) + 0.35 * Math.exp(-d / (w * 4))) * fade);
        }
      }
      // Diamond with glow and a two-tone gradient.
      const dw = R * 0.42, dh = R * 0.62;
      const m = Math.abs(x) / dw + Math.abs(y) / dh;
      if (m > 1) over(GOLD, 0.55 * Math.exp(-(m - 1) * 6));
      else {
        const shade = x < 0 ? (y < 0 ? 0 : 0.35) : (y < 0 ? 0.2 : 0.6);
        over(mix([255, 236, 170], GOLD_DEEP, shade), Math.min(1, (1 - m) * dw * 0.9));
      }
      const i = (py * size + px) * 4;
      png.data[i] = col[0]; png.data[i + 1] = col[1]; png.data[i + 2] = col[2];
      png.data[i + 3] = Math.round(a * 255);
    }
  }
  return PNG.sync.write(png);
}

fs.mkdirSync('assets', { recursive: true });
fs.writeFileSync('assets/icon-only.png', render(1024, { logo: 0.34 }));
// Adaptive icon: Android crops to a circle/squircle, so keep the logo in the middle 66%.
fs.writeFileSync('assets/icon-foreground.png', render(1024, { logo: 0.24, bg: false }));
fs.writeFileSync('assets/icon-background.png', render(1024, { logo: 0, bg: true, rings: false }));
const splash = render(2732, { logo: 0.11 });
fs.writeFileSync('assets/splash.png', splash);
fs.writeFileSync('assets/splash-dark.png', splash);
console.log('assets/ written');
