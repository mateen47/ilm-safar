import * as THREE from 'three';

const LETTERS = ['A', 'B', 'C', 'D'];

function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const t = line ? line + ' ' + w : w;
    if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; }
    else line = t;
  }
  if (line) lines.push(line);
  return lines;
}

/** A glowing answer panel drawn to a canvas: letter badge + auto-fitted text. */
export function gateTexture(i: number, text: string, color: string): THREE.CanvasTexture {
  const W = 768, H = 480;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d')!;

  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, 'rgb(16,22,50)');
  g.addColorStop(1, 'rgb(6,9,24)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.roundRect(10, 10, W - 20, H - 20, 40);
  ctx.fill();
  ctx.lineWidth = 12;
  ctx.strokeStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = 24;
  ctx.stroke();
  ctx.shadowBlur = 0;

  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(W / 2, 84, 50, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0a0f24';
  ctx.font = 'bold 62px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(LETTERS[i], W / 2, 87);

  ctx.fillStyle = '#ffffff';
  // Urdu: right-to-left, and Nastaliq needs much taller lines than Latin text.
  const rtl = /[\u0600-\u06FF]/.test(text);
  ctx.direction = rtl ? 'rtl' : 'ltr';
  const lhK = rtl ? 1.7 : 1.15;
  // Shrink until the lines fit both the height and the width of the panel. Checking height alone let a short
  // answer with one long word ("Khaliquzzaman") pass at full size and run off both edges.
  const maxW = W - 70, maxH = H - 165;
  let size = 132;
  let lines: string[] = [];
  let widest = 0;
  for (; size >= 34; size -= 2) {
    ctx.font = `700 ${size}px Urdu, system-ui, sans-serif`;
    lines = wrap(ctx, text, maxW);
    widest = Math.max(...lines.map((l) => ctx.measureText(l).width));
    if (lines.length * size * lhK <= maxH && widest <= maxW) break;
  }
  if (size < 34) size = 34;
  const lh = size * lhK;
  const top = 145 + (maxH - lines.length * lh) / 2 + lh / 2;
  ctx.lineWidth = 6;
  ctx.strokeStyle = 'rgba(0,0,0,0.8)';
  ctx.lineJoin = 'round';
  lines.forEach((l, k) => {
    // Last resort for a single word too long even at the smallest size: squeeze that line sideways to fit.
    const lw = ctx.measureText(l).width;
    const sx = lw > maxW ? maxW / lw : 1;
    ctx.save();
    ctx.translate(W / 2, top + k * lh);
    ctx.scale(sx, 1);
    ctx.strokeText(l, 0, 0);
    ctx.fillText(l, 0, 0);
    ctx.restore();
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}
