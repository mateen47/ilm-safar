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
  let size = 132;
  let lines: string[] = [];
  for (; size >= 34; size -= 2) {
    ctx.font = `700 ${size}px Urdu, system-ui, sans-serif`;
    lines = wrap(ctx, text, W - 70);
    if (lines.length * size * lhK <= H - 165) break;
  }
  const lh = size * lhK;
  const top = 145 + (H - 165 - lines.length * lh) / 2 + lh / 2;
  ctx.lineWidth = 6;
  ctx.strokeStyle = 'rgba(0,0,0,0.8)';
  ctx.lineJoin = 'round';
  lines.forEach((l, k) => { ctx.strokeText(l, W / 2, top + k * lh); ctx.fillText(l, W / 2, top + k * lh); });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}
