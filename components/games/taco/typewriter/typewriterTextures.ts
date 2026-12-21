import * as THREE from 'three';

export interface PaperRenderState {
  pastLines: Array<{ text: string; typed: string }>;
  activeLines: Array<{ text: string; typed: string }>;
  activeLineIdx: number;
  upcomingLines: string[];
  scrollLines: number;
  showCursor: boolean;
  flashState: 'none' | 'correct' | 'wrong';
}

// Canvas aspect EXACTLY matches physical paper aspect (PAPER_W=3.72 / PAPER_TOTAL_S=2.836)
// so every character is 1.000:1.000 square with ZERO vertical squishing or warping!
export const PAPER_CANVAS_W = 1024;
export const PAPER_CANVAS_H = 780;
export const PAPER_LINE_CHARS = 34;

const MARGIN_LEFT = 64;
const TEXT_WIDTH = PAPER_CANVAS_W - MARGIN_LEFT * 2; // 896px
export const PAPER_FONT_SIZE = 44;
export const PAPER_LINE_HEIGHT = 68;
// Active typing baseline sits clearly on the FLAT upright sheet above the platen curve (bend is at y=682)
export const STRIKE_CANVAS_Y = 556;
const CONTENT_CLIP_TOP = 136;
const CONTENT_CLIP_BOTTOM = 735;

const TYPEWRITER_FONT = '"Comic Sans MS", "Comic Sans", "Comic Neue", cursive, sans-serif';
const GUIDE_FONT = '"Comic Sans MS", "Comic Sans", "Comic Neue", cursive, sans-serif';

function seededRand(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function charHash(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

export function createCrinkleEnamelTextures(maxAnisotropy: number) {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  const cImg = cCtx.createImageData(size, size);
  const bImg = bCtx.createImageData(size, size);
  const rand = seededRand(4049);

  for (let i = 0; i < size * size; i++) {
    const grain = (rand() + rand()) * 0.5;
    const base = 22 + Math.floor(grain * 20);
    const bump = 90 + Math.floor(grain * 150);
    const p = i * 4;
    cImg.data[p] = base + 3;
    cImg.data[p + 1] = base + 2;
    cImg.data[p + 2] = base;
    cImg.data[p + 3] = 255;

    bImg.data[p] = bump;
    bImg.data[p + 1] = bump;
    bImg.data[p + 2] = bump;
    bImg.data[p + 3] = 255;
  }
  cCtx.putImageData(cImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  for (let i = 0; i < 65; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 8 + rand() * 34;
    const ang = rand() * Math.PI * 2;
    cCtx.strokeStyle = rand() > 0.35 ? 'rgba(92, 86, 76, 0.14)' : 'rgba(140, 128, 108, 0.12)';
    cCtx.lineWidth = 0.8 + rand() * 0.8;
    cCtx.beginPath();
    cCtx.moveTo(x, y);
    cCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    cCtx.stroke();
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3, 3);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(3, 3);
  bumpMap.anisotropy = maxAnisotropy;

  return { map, bumpMap };
}

export function createWalnutDeskTextures(maxAnisotropy: number) {
  const w = 1024;
  const h = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = w;
  colorCanvas.height = h;
  const ctx = colorCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = w;
  roughCanvas.height = h;
  const rCtx = roughCanvas.getContext('2d')!;

  ctx.fillStyle = '#1d140f';
  ctx.fillRect(0, 0, w, h);
  rCtx.fillStyle = '#999999';
  rCtx.fillRect(0, 0, w, h);

  const rand = seededRand(8123);
  for (let y = 0; y < h; y++) {
    const wave = Math.sin(y * 0.045) * 6 + Math.sin(y * 0.13) * 2.5;
    const tone = 24 + Math.floor(Math.sin((y + wave) * 0.18) * 10 + rand() * 8);
    ctx.fillStyle = `rgb(${tone + 15}, ${tone + 4}, ${Math.max(8, tone - 6)})`;
    ctx.fillRect(0, y, w, 1);

    const rv = 130 + Math.floor(Math.sin((y + wave) * 0.18) * 34 + rand() * 20);
    rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
    rCtx.fillRect(0, y, w, 1);
  }

  for (let i = 0; i < 480; i++) {
    const y = rand() * h;
    const x = rand() * w;
    const len = 60 + rand() * 280;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(72, 46, 26, 0.24)' : 'rgba(8, 5, 3, 0.3)';
    ctx.fillRect(x, y, len, 1 + rand() * 1.4);
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 2);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(2, 2);
  roughnessMap.anisotropy = maxAnisotropy;

  return { map, roughnessMap };
}

export function createNameplateTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 192;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#0e0d0c';
  ctx.fillRect(0, 0, c.width, c.height);

  ctx.strokeStyle = '#c9a156';
  ctx.lineWidth = 8;
  ctx.strokeRect(12, 12, c.width - 24, c.height - 24);
  ctx.strokeStyle = 'rgba(201, 161, 86, 0.45)';
  ctx.lineWidth = 2;
  ctx.strokeRect(24, 24, c.width - 48, c.height - 48);

  const barY = 148;
  ctx.fillStyle = '#3b82f6';
  ctx.fillRect(280, barY, 150, 7);
  ctx.fillStyle = '#22c55e';
  ctx.fillRect(437, barY, 150, 7);
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(594, barY, 150, 7);

  ctx.fillStyle = '#dfc388';
  ctx.font = 'bold 62px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('TACO  TYPER', c.width / 2, 74);

  ctx.fillStyle = '#a89b84';
  ctx.font = '600 22px "Courier Prime", "Courier New", monospace';
  ctx.fillText('MODEL  NO. 4   ·   EST.  1927', c.width / 2, 122);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createKeycapTexture(label: string, maxAnisotropy: number, isAccent = false): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createRadialGradient(size * 0.44, size * 0.38, 12, size * 0.5, size * 0.5, size * 0.52);
  if (isAccent) {
    grad.addColorStop(0, '#36211c');
    grad.addColorStop(1, '#140b09');
  } else {
    grad.addColorStop(0, '#2a2621');
    grad.addColorStop(0.7, '#171512');
    grad.addColorStop(1, '#0b0a08');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size * 0.44, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(205, 174, 118, 0.25)';
  ctx.lineWidth = 6;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size * 0.4, Math.PI * 1.06, Math.PI * 1.72);
  ctx.strokeStyle = 'rgba(255, 244, 214, 0.2)';
  ctx.lineWidth = 9;
  ctx.stroke();

  ctx.fillStyle = '#e7d5ad';
  const fontSize = label.length > 2 ? 44 : 114;
  ctx.font = `700 ${fontSize}px "Courier Prime", "Courier New", Courier, monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, size / 2, size / 2 + 6);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createRulerTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 64;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#c8b48a');
  grad.addColorStop(0.5, '#e6d7b4');
  grad.addColorStop(1, '#8c7752');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = '#1d1711';
  ctx.fillStyle = '#1d1711';
  ctx.font = 'bold 20px monospace';
  ctx.textAlign = 'center';

  for (let i = 0; i <= 50; i++) {
    const x = 40 + (i / 50) * (w - 80);
    const major = i % 5 === 0;
    ctx.lineWidth = major ? 3 : 1.5;
    ctx.beginPath();
    ctx.moveTo(x, h);
    ctx.lineTo(x, major ? 24 : 38);
    ctx.stroke();
    if (major && i > 0 && i < 50) {
      ctx.fillText(String(i), x, 19);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createRadialGradient(size / 2, size / 2, 20, size / 2, size / 2, size * 0.48);
  grad.addColorStop(0, 'rgba(0,0,0,0.76)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.38)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class PaperCanvasController {
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  readonly texture: THREE.CanvasTexture;
  private baseCanvas: HTMLCanvasElement;
  private charWidth = 0;
  private onFontReadyCallback?: () => void;

  constructor(maxAnisotropy: number, onFontReady?: () => void) {
    this.onFontReadyCallback = onFontReady;
    this.canvas = document.createElement('canvas');
    this.canvas.width = PAPER_CANVAS_W;
    this.canvas.height = PAPER_CANVAS_H;
    this.ctx = this.canvas.getContext('2d')!;

    this.baseCanvas = document.createElement('canvas');
    this.baseCanvas.width = PAPER_CANVAS_W;
    this.baseCanvas.height = PAPER_CANVAS_H;
    this.bakePaperBase();

    this.measureFont();

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = maxAnisotropy;
    this.texture.minFilter = THREE.LinearMipmapLinearFilter;
    this.texture.magFilter = THREE.LinearFilter;

    if (typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready.then(() => {
        this.measureFont();
        this.bakePaperBase();
        this.onFontReadyCallback?.();
      });
    }
  }

  private measureFont() {
    this.ctx.font = `700 ${PAPER_FONT_SIZE}px ${GUIDE_FONT}`;
    this.charWidth = Math.min(this.ctx.measureText('n').width, TEXT_WIDTH / PAPER_LINE_CHARS);
  }

  private measureGlyph(ch: string): number {
    this.ctx.font = `700 ${PAPER_FONT_SIZE}px ${GUIDE_FONT}`;
    return Math.max(this.ctx.measureText(ch || ' ').width, ch === ' ' ? 12 : 8);
  }

  getCharWidthFraction(): number {
    return this.charWidth / PAPER_CANVAS_W;
  }

  getLeftMarginFraction(): number {
    return MARGIN_LEFT / PAPER_CANVAS_W;
  }

  getCursorXFraction(lineText: string, typedLen: number): number {
    let x = MARGIN_LEFT;
    const count = Math.max(0, typedLen);
    for (let i = 0; i < count; i++) {
      const ch = i < lineText.length ? lineText[i] : 'n';
      x += this.measureGlyph(ch);
    }
    const activeW = count < lineText.length ? this.measureGlyph(lineText[count]) : this.charWidth;
    return (x + activeW * 0.5) / PAPER_CANVAS_W;
  }

  private bakePaperBase() {
    const ctx = this.baseCanvas.getContext('2d')!;
    const grad = ctx.createLinearGradient(0, 0, 0, PAPER_CANVAS_H);
    grad.addColorStop(0, '#d8c092');
    grad.addColorStop(0.16, '#ebd9b2');
    grad.addColorStop(0.62, '#efe0bc');
    grad.addColorStop(0.88, '#dac294');
    grad.addColorStop(1, '#b89c6a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, PAPER_CANVAS_W, PAPER_CANVAS_H);

    // Subtle tea/oxidation age stains
    const rand = seededRand(9917);
    const stains = [
      { x: 100, y: 80, r: 220, a: 0.14 },
      { x: 920, y: 120, r: 240, a: 0.12 },
      { x: 160, y: 620, r: 240, a: 0.11 },
      { x: 880, y: 580, r: 200, a: 0.1 },
      { x: 520, y: 40, r: 280, a: 0.1 },
    ];
    for (const s of stains) {
      const sg = ctx.createRadialGradient(s.x, s.y, 10, s.x, s.y, s.r);
      sg.addColorStop(0, `rgba(128, 92, 46, ${s.a})`);
      sg.addColorStop(0.6, `rgba(138, 102, 54, ${s.a * 0.45})`);
      sg.addColorStop(1, 'rgba(138, 102, 54, 0)');
      ctx.fillStyle = sg;
      ctx.fillRect(0, 0, PAPER_CANVAS_W, PAPER_CANVAS_H);
    }

    // Subtle laid-paper horizontal lines & vertical chain lines
    ctx.fillStyle = 'rgba(104, 78, 44, 0.045)';
    for (let y = 0; y < PAPER_CANVAS_H; y += 6) ctx.fillRect(0, y, PAPER_CANVAS_W, 1);
    ctx.fillStyle = 'rgba(92, 68, 38, 0.035)';
    for (let x = 36; x < PAPER_CANVAS_W; x += 64) ctx.fillRect(x, 0, 1, PAPER_CANVAS_H);

    // Organic fibers & light foxing spots
    for (let i = 0; i < 4200; i++) {
      const x = rand() * PAPER_CANVAS_W;
      const y = rand() * PAPER_CANVAS_H;
      const r = rand();
      ctx.fillStyle =
        r > 0.65
          ? 'rgba(112, 82, 46, 0.1)'
          : r > 0.3
          ? 'rgba(165, 132, 86, 0.07)'
          : 'rgba(255, 248, 226, 0.18)';
      ctx.fillRect(x, y, 1 + rand() * 3.5, 1 + rand() * 1.4);
    }
    for (let i = 0; i < 65; i++) {
      const x = rand() * PAPER_CANVAS_W;
      const y = rand() * PAPER_CANVAS_H;
      ctx.fillStyle = `rgba(118, 76, 36, ${0.06 + rand() * 0.1})`;
      ctx.beginPath();
      ctx.arc(x, y, 1.2 + rand() * 4.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Faint horizontal fold crease across mid-upper sheet
    const foldY = 300;
    const foldGrad = ctx.createLinearGradient(0, foldY - 10, 0, foldY + 10);
    foldGrad.addColorStop(0, 'rgba(92, 66, 34, 0)');
    foldGrad.addColorStop(0.45, 'rgba(92, 66, 34, 0.1)');
    foldGrad.addColorStop(0.55, 'rgba(255, 248, 224, 0.18)');
    foldGrad.addColorStop(1, 'rgba(92, 66, 34, 0)');
    ctx.fillStyle = foldGrad;
    ctx.fillRect(0, foldY - 10, PAPER_CANVAS_W, 20);

    // Aged edge vignette
    const edgeL = ctx.createLinearGradient(0, 0, 52, 0);
    edgeL.addColorStop(0, 'rgba(78, 52, 24, 0.34)');
    edgeL.addColorStop(1, 'rgba(78, 52, 24, 0)');
    ctx.fillStyle = edgeL;
    ctx.fillRect(0, 0, 52, PAPER_CANVAS_H);

    const edgeR = ctx.createLinearGradient(PAPER_CANVAS_W - 52, 0, PAPER_CANVAS_W, 0);
    edgeR.addColorStop(0, 'rgba(78, 52, 24, 0)');
    edgeR.addColorStop(1, 'rgba(78, 52, 24, 0.34)');
    ctx.fillStyle = edgeR;
    ctx.fillRect(PAPER_CANVAS_W - 52, 0, 52, PAPER_CANVAS_H);

    const edgeT = ctx.createLinearGradient(0, 0, 0, 44);
    edgeT.addColorStop(0, 'rgba(78, 52, 24, 0.28)');
    edgeT.addColorStop(1, 'rgba(78, 52, 24, 0)');
    ctx.fillStyle = edgeT;
    ctx.fillRect(0, 0, PAPER_CANVAS_W, 44);

    // Classic double crimson left margin & subtle right guide
    ctx.strokeStyle = 'rgba(155, 58, 48, 0.28)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(MARGIN_LEFT - 18, 0);
    ctx.lineTo(MARGIN_LEFT - 18, PAPER_CANVAS_H);
    ctx.moveTo(MARGIN_LEFT - 12, 0);
    ctx.lineTo(MARGIN_LEFT - 12, PAPER_CANVAS_H);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(155, 58, 48, 0.14)';
    ctx.beginPath();
    ctx.moveTo(MARGIN_LEFT + TEXT_WIDTH + 12, 0);
    ctx.lineTo(MARGIN_LEFT + TEXT_WIDTH + 12, PAPER_CANVAS_H);
    ctx.stroke();
  }

  render(state: PaperRenderState) {
    const ctx = this.ctx;
    ctx.drawImage(this.baseCanvas, 0, 0);

    // Crisp vintage letterhead pinned at top of sheet
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = 'rgba(48, 32, 18, 0.78)';
    ctx.font = '700 30px Georgia, serif';
    ctx.fillText('TACO  TYPER  DISPATCH', PAPER_CANVAS_W / 2, 66);
    ctx.fillStyle = 'rgba(78, 56, 32, 0.68)';
    ctx.font = `700 18px ${GUIDE_FONT}`;
    ctx.fillText('NO. 4  ·  EST. 1927  ·  CORRESPONDENCE SHEET', PAPER_CANVAS_W / 2, 96);
    ctx.strokeStyle = 'rgba(72, 50, 28, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(MARGIN_LEFT, 110);
    ctx.lineTo(PAPER_CANVAS_W - MARGIN_LEFT, 110);
    ctx.stroke();
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(MARGIN_LEFT, 116);
    ctx.lineTo(PAPER_CANVAS_W - MARGIN_LEFT, 116);
    ctx.stroke();
    ctx.restore();

    // Soft clipping region so past lines glide smoothly beneath the letterhead with ZERO sudden popping
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, CONTENT_CLIP_TOP, PAPER_CANVAS_W, CONTENT_CLIP_BOTTOM - CONTENT_CLIP_TOP);
    ctx.clip();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';

    const offsetPx = state.scrollLines * PAPER_LINE_HEIGHT;

    // Past completed lines smoothly gliding upward
    const visiblePast = state.pastLines.slice(-8);
    for (let i = 0; i < visiblePast.length; i++) {
      const distFromActive = visiblePast.length - i + state.activeLineIdx;
      const y = STRIKE_CANVAS_Y - distFromActive * PAPER_LINE_HEIGHT + offsetPx;
      if (y < CONTENT_CLIP_TOP - PAPER_LINE_HEIGHT || y > CONTENT_CLIP_BOTTOM + PAPER_LINE_HEIGHT) continue;
      const fade = y < CONTENT_CLIP_TOP + 54 ? Math.max(0, (y - CONTENT_CLIP_TOP) / 54) : 1;
      ctx.save();
      ctx.globalAlpha = fade * 0.86;
      this.drawLine(visiblePast[i].text, visiblePast[i].typed, y, true, false, false, i * 31);
      ctx.restore();
    }

    // Active 2-line passage (LARGE, BOLD, HIGH CONTRAST, 100% un-squished!)
    for (let i = 0; i < state.activeLines.length; i++) {
      const delta = i - state.activeLineIdx;
      const y = STRIKE_CANVAS_Y + delta * PAPER_LINE_HEIGHT + offsetPx;
      if (y < CONTENT_CLIP_TOP - PAPER_LINE_HEIGHT || y > CONTENT_CLIP_BOTTOM + PAPER_LINE_HEIGHT) continue;

      if (i === state.activeLineIdx) {
        ctx.fillStyle =
          state.flashState === 'correct'
            ? 'rgba(21, 128, 61, 0.16)'
            : state.flashState === 'wrong'
            ? 'rgba(185, 28, 28, 0.18)'
            : 'rgba(37, 99, 235, 0.12)';
        ctx.fillRect(MARGIN_LEFT - 10, y - PAPER_FONT_SIZE - 8, TEXT_WIDTH + 20, PAPER_LINE_HEIGHT - 6);

        ctx.fillStyle = '#1d4ed8';
        ctx.font = `700 32px ${GUIDE_FONT}`;
        ctx.fillText('▸', 20, y - 3);
      }

      this.drawLine(
        state.activeLines[i].text,
        state.activeLines[i].typed,
        y,
        i < state.activeLineIdx,
        i === state.activeLineIdx,
        state.showCursor && i === state.activeLineIdx,
        1000 + i * 73
      );
    }

    // Upcoming paragraph preview positioned cleanly at exact scroll-return distance (1.85 lines after line 2)
    const afterBaseIdx = state.activeLines.length - state.activeLineIdx;
    ctx.font = `700 ${PAPER_FONT_SIZE}px ${GUIDE_FONT}`;
    for (let i = 0; i < Math.min(2, state.upcomingLines.length); i++) {
      const y = STRIKE_CANVAS_Y + (afterBaseIdx + 0.85 + i) * PAPER_LINE_HEIGHT + offsetPx;
      if (y < CONTENT_CLIP_TOP - PAPER_LINE_HEIGHT || y > CONTENT_CLIP_BOTTOM + PAPER_LINE_HEIGHT) continue;
      const bottomFade = y > CONTENT_CLIP_BOTTOM - 56 ? Math.max(0.25, (CONTENT_CLIP_BOTTOM - y) / 56) : 1;
      ctx.save();
      ctx.globalAlpha = bottomFade;
      ctx.fillStyle = 'rgba(38, 26, 16, 0.64)';
      ctx.strokeStyle = 'rgba(38, 26, 16, 0.32)';
      ctx.lineWidth = 0.85;
      const line = state.upcomingLines[i];
      ctx.strokeText(line, MARGIN_LEFT, y);
      ctx.fillText(line, MARGIN_LEFT, y);
      ctx.restore();
    }

    ctx.restore(); // end clip

    // Subtle platen shadow roll gradient near very bottom of visible sheet
    const rollShade = ctx.createLinearGradient(0, 668, 0, PAPER_CANVAS_H);
    rollShade.addColorStop(0, 'rgba(32, 20, 10, 0)');
    rollShade.addColorStop(0.55, 'rgba(32, 20, 10, 0.22)');
    rollShade.addColorStop(1, 'rgba(18, 12, 6, 0.52)');
    ctx.fillStyle = rollShade;
    ctx.fillRect(0, 668, PAPER_CANVAS_W, PAPER_CANVAS_H - 668);

    this.texture.needsUpdate = true;
  }

  private drawLine(
    target: string,
    typed: string,
    baselineY: number,
    isPast: boolean,
    isCurrent: boolean,
    showCursor: boolean,
    seedBase: number
  ) {
    const ctx = this.ctx;

    ctx.strokeStyle = isCurrent ? 'rgba(68, 48, 28, 0.42)' : 'rgba(68, 48, 28, 0.16)';
    ctx.lineWidth = isCurrent ? 2.5 : 1.2;
    ctx.beginPath();
    ctx.moveTo(MARGIN_LEFT - 4, baselineY + 12);
    ctx.lineTo(PAPER_CANVAS_W - MARGIN_LEFT + 4, baselineY + 12);
    ctx.stroke();

    const maxLen = Math.max(target.length, typed.length);
    let x = MARGIN_LEFT;
    for (let i = 0; i < maxLen; i++) {
      const targetCh = i < target.length ? target[i] : '';
      const typedCh = i < typed.length ? typed[i] : undefined;
      const metricCh = targetCh || typedCh || ' ';
      const advance = this.measureGlyph(metricCh);

      const jitterY = (charHash(seedBase + i * 13) - 0.5) * 2.0;
      const jitterX = (charHash(seedBase + i * 29 + 7) - 0.5) * 0.6;

      if (typedCh !== undefined) {
        ctx.font = `700 ${PAPER_FONT_SIZE}px ${TYPEWRITER_FONT}`;
        if (targetCh && typedCh === targetCh) {
          const inkAlpha = 0.88 + charHash(seedBase + i * 17) * 0.12;
          const color = isPast
            ? `rgba(10, 96, 46, ${inkAlpha * 0.88})`
            : `rgba(8, 108, 48, ${inkAlpha})`;
          ctx.fillStyle = color;
          ctx.strokeStyle = color;
          ctx.lineWidth = 0.9;
          ctx.strokeText(targetCh, x + jitterX, baselineY + jitterY);
          ctx.fillText(targetCh, x + jitterX, baselineY + jitterY);
          ctx.fillStyle = 'rgba(8, 108, 48, 0.2)';
          ctx.fillText(targetCh, x + jitterX + 0.7, baselineY + jitterY + 0.5);
        } else {
          const displayCh = targetCh || typedCh;
          const chStr = displayCh === ' ' ? '·' : displayCh;
          ctx.fillStyle = 'rgba(185, 28, 28, 0.18)';
          ctx.fillRect(x - 1, baselineY - PAPER_FONT_SIZE + 2, advance + 2, PAPER_FONT_SIZE + 10);
          const color = isPast ? 'rgba(165, 22, 22, 0.9)' : '#a91919';
          ctx.fillStyle = color;
          ctx.strokeStyle = color;
          ctx.lineWidth = 0.9;
          ctx.strokeText(chStr, x + jitterX, baselineY + jitterY);
          ctx.fillText(chStr, x + jitterX, baselineY + jitterY);
          ctx.fillStyle = 'rgba(169, 25, 25, 0.28)';
          ctx.fillText(chStr, x + jitterX + 0.7, baselineY + jitterY + 0.5);
          ctx.fillStyle = '#a91919';
          ctx.fillRect(x, baselineY + 6, Math.max(advance - 1, 8), 3.5);
        }
      } else if (isPast && targetCh) {
        ctx.font = `700 ${PAPER_FONT_SIZE}px ${TYPEWRITER_FONT}`;
        ctx.fillStyle = 'rgba(165, 28, 28, 0.6)';
        ctx.strokeStyle = 'rgba(165, 28, 28, 0.35)';
        ctx.lineWidth = 0.75;
        ctx.strokeText(targetCh, x, baselineY);
        ctx.fillText(targetCh, x, baselineY);
      } else if (targetCh) {
        ctx.font = `700 ${PAPER_FONT_SIZE}px ${GUIDE_FONT}`;
        const color = isCurrent ? '#140d07' : 'rgba(30, 20, 11, 0.84)';
        ctx.fillStyle = color;
        ctx.strokeStyle = color;
        ctx.lineWidth = isCurrent ? 0.9 : 0.65;
        ctx.strokeText(targetCh, x, baselineY);
        ctx.fillText(targetCh, x, baselineY);
      }

      if (showCursor && i === typed.length) {
        const cursorW = Math.max(advance, 14);
        ctx.fillStyle = '#2563eb';
        ctx.fillRect(x - 1, baselineY + 6, cursorW, 6);
        ctx.fillStyle = 'rgba(37, 99, 235, 0.22)';
        ctx.fillRect(x - 1, baselineY - PAPER_FONT_SIZE + 2, cursorW, PAPER_FONT_SIZE + 10);
      }

      x += advance;
    }

    if (showCursor && typed.length >= maxLen) {
      ctx.fillStyle = '#2563eb';
      ctx.fillRect(x, baselineY + 6, 18, 6);
    }
  }

  dispose() {
    this.texture.dispose();
  }
}
