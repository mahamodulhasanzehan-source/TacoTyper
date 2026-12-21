export const KNIFE = {
  bladeLength: 36,
  bladeWidth: 4.5,
  guardWidth: 8.5,
  guardHeight: 4,
  handleWidth: 4,
  handleHeight: 20,
  pommelRadius: 3.5,
  embedDepth: 12
};

export const TOTAL_KNIFE_LENGTH =
  KNIFE.bladeLength + KNIFE.guardHeight + KNIFE.handleHeight + KNIFE.pommelRadius * 2;

export function getCollisionAngleDeg(targetRadius: number): number {
  const halfSpan = KNIFE.handleWidth * 1.1 + KNIFE.bladeWidth * 0.9;
  const sinVal = Math.min(0.95, halfSpan / Math.max(20, targetRadius));
  return Math.asin(sinVal) * (180 / Math.PI) * 1.12;
}

export function drawKnifeShape(ctx: CanvasRenderingContext2D, alpha = 1, shadow = false) {
  ctx.save();
  ctx.globalAlpha = alpha;

  if (shadow) {
    ctx.shadowColor = 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = 6;
    ctx.shadowOffsetY = 2;
  }

  // Left shaded steel bevel
  ctx.fillStyle = '#94a3b8';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-KNIFE.bladeWidth, KNIFE.bladeLength);
  ctx.lineTo(0, KNIFE.bladeLength);
  ctx.closePath();
  ctx.fill();

  // Right bright steel bevel
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(KNIFE.bladeWidth, KNIFE.bladeLength);
  ctx.lineTo(0, KNIFE.bladeLength);
  ctx.closePath();
  ctx.fill();

  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  // Specular glint stripe
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(0.8, 3);
  ctx.lineTo(2.4, KNIFE.bladeLength - 4);
  ctx.stroke();

  // Center ridge
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, KNIFE.bladeLength);
  ctx.stroke();

  // Crossguard
  const guardGrad = ctx.createLinearGradient(-KNIFE.guardWidth, 0, KNIFE.guardWidth, 0);
  guardGrad.addColorStop(0, '#334155');
  guardGrad.addColorStop(0.5, '#64748b');
  guardGrad.addColorStop(1, '#1e293b');
  ctx.fillStyle = guardGrad;
  ctx.beginPath();
  ctx.roundRect(-KNIFE.guardWidth, KNIFE.bladeLength, KNIFE.guardWidth * 2, KNIFE.guardHeight, 1.5);
  ctx.fill();

  // Crimson ribbed handle
  const handleStart = KNIFE.bladeLength + KNIFE.guardHeight;
  const handleGrad = ctx.createLinearGradient(-KNIFE.handleWidth, 0, KNIFE.handleWidth, 0);
  handleGrad.addColorStop(0, '#9f1239');
  handleGrad.addColorStop(0.45, '#e11d48');
  handleGrad.addColorStop(1, '#881337');
  ctx.fillStyle = handleGrad;
  ctx.beginPath();
  ctx.roundRect(-KNIFE.handleWidth, handleStart, KNIFE.handleWidth * 2, KNIFE.handleHeight, 2);
  ctx.fill();

  ctx.strokeStyle = '#4c0519';
  ctx.lineWidth = 1.1;
  for (let y = handleStart + 4; y < handleStart + KNIFE.handleHeight - 2; y += 4.2) {
    ctx.beginPath();
    ctx.moveTo(-KNIFE.handleWidth + 0.8, y);
    ctx.lineTo(KNIFE.handleWidth - 0.8, y);
    ctx.stroke();
  }

  // Steel pommel
  ctx.fillStyle = '#cbd5e1';
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(0, handleStart + KNIFE.handleHeight + KNIFE.pommelRadius - 0.5, KNIFE.pommelRadius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

export function drawLogTarget(ctx: CanvasRenderingContext2D, targetRadius: number) {
  // Cast shadow
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.75)';
  ctx.shadowBlur = 28;
  ctx.fillStyle = '#3b1d0c';
  ctx.beginPath();
  ctx.arc(0, 0, targetRadius + 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Outer bark ridges
  const barkNotches = 24;
  ctx.fillStyle = '#2c1407';
  ctx.beginPath();
  for (let i = 0; i <= barkNotches; i++) {
    const a = (i / barkNotches) * Math.PI * 2;
    const wobble = (i % 2 === 0 ? 1.8 : -0.8);
    const rx = Math.cos(a) * (targetRadius + wobble);
    const ry = Math.sin(a) * (targetRadius + wobble);
    if (i === 0) ctx.moveTo(rx, ry);
    else ctx.lineTo(rx, ry);
  }
  ctx.closePath();
  ctx.fill();

  // Warm cut-wood face gradient
  const woodGrad = ctx.createRadialGradient(-targetRadius * 0.18, -targetRadius * 0.18, 4, 0, 0, targetRadius);
  woodGrad.addColorStop(0, '#eab372');
  woodGrad.addColorStop(0.32, '#c88240');
  woodGrad.addColorStop(0.76, '#8f4f1d');
  woodGrad.addColorStop(0.95, '#59290d');
  woodGrad.addColorStop(1, '#3b1a07');
  ctx.fillStyle = woodGrad;
  ctx.beginPath();
  ctx.arc(0, 0, targetRadius - 4, 0, Math.PI * 2);
  ctx.fill();

  // Concentric growth rings
  const ringRatios = [0.84, 0.70, 0.56, 0.42, 0.27];
  ringRatios.forEach((ratio, idx) => {
    ctx.strokeStyle = idx % 2 === 0 ? 'rgba(69,26,3,0.45)' : 'rgba(120,53,15,0.38)';
    ctx.lineWidth = idx === 0 ? 2.2 : 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, targetRadius * ratio, 0, Math.PI * 2);
    ctx.stroke();
  });

  // Subtle radial wood cracks for visible spin cue
  ctx.strokeStyle = 'rgba(59,26,7,0.45)';
  ctx.lineWidth = 1.2;
  [0.2, 2.1, 4.35].forEach(ang => {
    ctx.beginPath();
    ctx.moveTo(Math.cos(ang) * 6, Math.sin(ang) * 6);
    ctx.lineTo(Math.cos(ang) * (targetRadius * 0.72), Math.sin(ang) * (targetRadius * 0.72));
    ctx.stroke();
  });

  // Pith heartwood center
  ctx.fillStyle = '#6d3510';
  ctx.beginPath();
  ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
  ctx.fill();

  // Outer bark rim stroke
  ctx.strokeStyle = '#1f0c03';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, targetRadius - 1.5, 0, Math.PI * 2);
  ctx.stroke();
}

export function getStageTargetSpeed(stage: number, t: number): number {
  const baseDir = stage % 2 === 0 ? -1 : 1;
  const baseMag = Math.min(2.6, 1.35 + stage * 0.11);
  const pattern = (stage - 1) % 4;

  if (pattern === 0) {
    return baseDir * baseMag;
  }
  if (pattern === 1) {
    return baseDir * (baseMag * (0.65 + 0.55 * Math.sin(t * 1.4)));
  }
  if (pattern === 2) {
    return baseDir * baseMag * Math.sin(t * 0.95) * 1.25;
  }
  const cycle = t % 4.4;
  if (cycle < 1.8) return baseDir * baseMag * 1.15;
  if (cycle < 2.3) return 0;
  return -baseDir * baseMag * 1.05;
}
