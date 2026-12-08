import { get2DPieceSVG } from './pieces2d';

export interface MoveAnimOptions {
  from: string;
  to: string;
  piece: string;
  color: 'w' | 'b';
  isBlackPerspective: boolean;
  captured?: { type: string; color: 'w' | 'b'; square: string } | null;
  rookSlide?: { from: string; to: string; color: 'w' | 'b' } | null;
  durationMs?: number;
  showArrow?: boolean;
  reverse?: boolean;
}

let activeAnimTimeouts: ReturnType<typeof setTimeout>[] = [];
let activeRafIds: number[] = [];

function squareToDisplayCoords(sq: string, isBlackPerspective: boolean): { col: number; row: number } {
  const fileIdx = sq.charCodeAt(0) - 97;
  const rankIdx = 8 - parseInt(sq[1], 10);
  return {
    col: isBlackPerspective ? 7 - fileIdx : fileIdx,
    row: isBlackPerspective ? 7 - rankIdx : rankIdx,
  };
}

function getAnimLayer(): HTMLElement | null {
  return document.getElementById('board-2d-anim-layer');
}

function unhideAllPieces() {
  document.querySelectorAll('#board-2d .piece-2d-hidden').forEach((el) => {
    el.classList.remove('piece-2d-hidden');
  });
}

export function clearBoardAnimations() {
  activeAnimTimeouts.forEach((t) => clearTimeout(t));
  activeAnimTimeouts = [];
  activeRafIds.forEach((id) => cancelAnimationFrame(id));
  activeRafIds = [];

  const layer = getAnimLayer();
  if (layer) {
    layer.innerHTML = '';
  }
  unhideAllPieces();
}

function createReviewArrowSvg(
  from: string,
  to: string,
  isBlackPerspective: boolean
): SVGSVGElement {
  const fromCoords = squareToDisplayCoords(from, isBlackPerspective);
  const toCoords = squareToDisplayCoords(to, isBlackPerspective);

  const x1 = (fromCoords.col + 0.5) * 12.5;
  const y1 = (fromCoords.row + 0.5) * 12.5;
  const x2 = (toCoords.col + 0.5) * 12.5;
  const y2 = (toCoords.row + 0.5) * 12.5;

  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const trim = 2.6;
  const endX = x2 - (dx / len) * trim;
  const endY = y2 - (dy / len) * trim;

  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('viewBox', '0 0 100 100');
  svg.setAttribute('class', 'anim-review-arrow');

  const defs = document.createElementNS(svgNS, 'defs');
  const marker = document.createElementNS(svgNS, 'marker');
  marker.setAttribute('id', 'chess-review-arrowhead');
  marker.setAttribute('markerWidth', '4');
  marker.setAttribute('markerHeight', '4');
  marker.setAttribute('refX', '2.5');
  marker.setAttribute('refY', '2');
  marker.setAttribute('orient', 'auto');

  const polygon = document.createElementNS(svgNS, 'polygon');
  polygon.setAttribute('points', '0 0.3, 3.6 2, 0 3.7');
  polygon.setAttribute('fill', 'rgba(250, 204, 21, 0.85)');
  marker.appendChild(polygon);
  defs.appendChild(marker);
  svg.appendChild(defs);

  const line = document.createElementNS(svgNS, 'line');
  line.setAttribute('x1', x1.toFixed(2));
  line.setAttribute('y1', y1.toFixed(2));
  line.setAttribute('x2', endX.toFixed(2));
  line.setAttribute('y2', endY.toFixed(2));
  line.setAttribute('stroke', 'rgba(250, 204, 21, 0.78)');
  line.setAttribute('stroke-width', '2.1');
  line.setAttribute('stroke-linecap', 'round');
  line.setAttribute('marker-end', 'url(#chess-review-arrowhead)');
  svg.appendChild(line);

  return svg;
}

function hideSquarePiece(sq: string) {
  const sqEl = document.querySelector(`#board-2d .square-2d[data-square="${sq}"] .piece-2d-wrapper`);
  if (sqEl) {
    sqEl.classList.add('piece-2d-hidden');
  }
}

function pulseSquarePiece(sq: string) {
  const sqEl = document.querySelector(`#board-2d .square-2d[data-square="${sq}"] .piece-2d-wrapper`);
  if (sqEl) {
    sqEl.classList.remove('piece-land-pop');
    void (sqEl as HTMLElement).offsetWidth;
    sqEl.classList.add('piece-land-pop');
  }
}

export function animateChessMove(options: MoveAnimOptions) {
  const {
    from,
    to,
    piece,
    color,
    isBlackPerspective,
    captured,
    rookSlide,
    durationMs = 230,
    showArrow = false,
  } = options;

  if (!from || !to || from === to) return;

  const layer = getAnimLayer();
  if (!layer) return;

  clearBoardAnimations();

  const fromCoords = squareToDisplayCoords(from, isBlackPerspective);
  const toCoords = squareToDisplayCoords(to, isBlackPerspective);
  const deltaX = (toCoords.col - fromCoords.col) * 100;
  const deltaY = (toCoords.row - fromCoords.row) * 100;

  // Keep real destination piece hidden while the animated piece slides across the board
  hideSquarePiece(to);
  if (rookSlide) {
    hideSquarePiece(rookSlide.to);
  }

  // In review mode, draw a crisp move direction arrow underneath the sliding piece
  let arrowEl: SVGSVGElement | null = null;
  if (showArrow) {
    arrowEl = createReviewArrowSvg(from, to, isBlackPerspective);
    layer.appendChild(arrowEl);
  }

  // If this move captured a piece, render the captured piece underneath so the attacker slides on top of it
  let capturedEl: HTMLElement | null = null;
  if (captured) {
    const capCoords = squareToDisplayCoords(captured.square, isBlackPerspective);
    capturedEl = document.createElement('div');
    capturedEl.className = 'anim-captured-ghost';
    capturedEl.style.left = `${capCoords.col * 12.5}%`;
    capturedEl.style.top = `${capCoords.row * 12.5}%`;
    capturedEl.innerHTML = get2DPieceSVG(captured.type, captured.color);
    layer.appendChild(capturedEl);
  }

  // Create the sliding moving piece overlay
  const sliderEl = document.createElement('div');
  sliderEl.className = 'anim-sliding-piece';
  sliderEl.style.left = `${fromCoords.col * 12.5}%`;
  sliderEl.style.top = `${fromCoords.row * 12.5}%`;
  sliderEl.style.transition = `transform ${durationMs}ms cubic-bezier(0.22, 1, 0.36, 1)`;
  sliderEl.innerHTML = get2DPieceSVG(piece, color);
  layer.appendChild(sliderEl);

  // If castling, slide the rook simultaneously
  let rookSliderEl: HTMLElement | null = null;
  let rookDeltaX = 0;
  let rookDeltaY = 0;
  if (rookSlide) {
    const rf = squareToDisplayCoords(rookSlide.from, isBlackPerspective);
    const rt = squareToDisplayCoords(rookSlide.to, isBlackPerspective);
    rookDeltaX = (rt.col - rf.col) * 100;
    rookDeltaY = (rt.row - rf.row) * 100;
    rookSliderEl = document.createElement('div');
    rookSliderEl.className = 'anim-sliding-piece';
    rookSliderEl.style.left = `${rf.col * 12.5}%`;
    rookSliderEl.style.top = `${rf.row * 12.5}%`;
    rookSliderEl.style.transition = `transform ${durationMs}ms cubic-bezier(0.22, 1, 0.36, 1)`;
    rookSliderEl.innerHTML = get2DPieceSVG('r', rookSlide.color);
    layer.appendChild(rookSliderEl);
  }

  const raf1 = requestAnimationFrame(() => {
    const raf2 = requestAnimationFrame(() => {
      sliderEl.style.transform = `translate3d(${deltaX}%, ${deltaY}%, 0) scale(1.07)`;
      if (rookSliderEl) {
        rookSliderEl.style.transform = `translate3d(${rookDeltaX}%, ${rookDeltaY}%, 0)`;
      }
    });
    activeRafIds.push(raf2);
  });
  activeRafIds.push(raf1);

  // Trigger captured piece impact/dissolve as the moving piece arrives on top of it
  if (capturedEl) {
    const impactTimer = setTimeout(() => {
      capturedEl?.classList.add('capturing-impact');
      const ring = document.createElement('div');
      ring.className = 'anim-capture-ring';
      ring.style.left = `${toCoords.col * 12.5}%`;
      ring.style.top = `${toCoords.row * 12.5}%`;
      layer.appendChild(ring);
    }, Math.round(durationMs * 0.68));
    activeAnimTimeouts.push(impactTimer);
  }

  const finishTimer = setTimeout(() => {
    sliderEl.remove();
    if (rookSliderEl) rookSliderEl.remove();
    if (capturedEl) capturedEl.remove();
    layer.querySelectorAll('.anim-capture-ring').forEach((el) => el.remove());
    unhideAllPieces();
    pulseSquarePiece(to);
  }, durationMs + 30);

  activeAnimTimeouts.push(finishTimer);
}
