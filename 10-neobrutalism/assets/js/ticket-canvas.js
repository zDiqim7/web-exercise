/**
 * Generates deterministic bar widths / matrix cells from a serial string.
 */
export function hashSerial(serial) {
  let hash = 2166136261;
  for (let i = 0; i < serial.length; i++) {
    hash ^= serial.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function getBarcodePattern(serial, style) {
  let seed = hashSerial(serial || 'PASS-0000');
  const nextBit = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return (seed >>> 24) & 1;
  };

  if (style === 'matrix') {
    const size = 9;
    const cells = [];
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        // Keep finder-like corners solid for brutalist matrix look
        const isCorner = (r < 2 && c < 2) || (r < 2 && c > size - 3) || (r > size - 3 && c < 2);
        cells.push(isCorner ? 1 : nextBit());
      }
    }
    return { type: 'matrix', size, cells };
  }

  const barCount = style === 'compact' ? 22 : 34;
  const bars = [];
  for (let i = 0; i < barCount; i++) {
    const isGuard = i === 0 || i === barCount - 1 || i === Math.floor(barCount / 2);
    const width = isGuard ? 3 : nextBit() ? 3 : 1.5;
    const dark = isGuard ? true : nextBit() === 1 || i % 2 === 0;
    bars.push({ width, dark });
  }
  return { type: 'bars', bars };
}

/**
 * Renders the current ticket state onto an offscreen 2x <canvas> and triggers PNG download.
 */
export async function exportTicketPng(state, modeConfig) {
  if (document.fonts && document.fonts.ready) {
    await document.fonts.ready;
  }

  const width = 1000;
  const height = 560;
  const scale = 2;

  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context is unavailable.');
  }

  ctx.scale(scale, scale);

  const ink = '#0B0B0B';
  const paper = '#F4F1EA';
  const surface = '#FFFFFF';
  const stubX = 720;

  // Background paper margin
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, width, height);

  const cardX = 24;
  const cardY = 24;
  const cardW = width - 58;
  const cardH = height - 58;

  // Hard offset shadow
  ctx.fillStyle = ink;
  ctx.fillRect(cardX + 12, cardY + 12, cardW, cardH);

  // Ticket body fill
  ctx.fillStyle = state.bgColor;
  ctx.fillRect(cardX, cardY, cardW, cardH);

  // Stub tint overlay
  ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.fillRect(stubX, cardY, cardX + cardW - stubX, cardH);

  // Outer 4px border
  ctx.strokeStyle = ink;
  ctx.lineWidth = 5;
  ctx.strokeRect(cardX, cardY, cardW, cardH);

  // Dashed perforation line
  ctx.save();
  ctx.beginPath();
  ctx.setLineDash([10, 8]);
  ctx.lineWidth = 3;
  ctx.moveTo(stubX, cardY);
  ctx.lineTo(stubX, cardY + cardH);
  ctx.stroke();
  ctx.restore();

  // Top & bottom notches
  const drawNotch = (cy) => {
    ctx.beginPath();
    ctx.arc(stubX, cy, 16, 0, Math.PI * 2);
    ctx.fillStyle = paper;
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = ink;
    ctx.stroke();
  };
  drawNotch(cardY);
  drawNotch(cardY + cardH);

  // Left main area text
  const padX = cardX + 36;
  const mainMaxW = stubX - padX - 28;

  // Kicker badge
  ctx.fillStyle = ink;
  ctx.font = '800 16px "JetBrains Mono", monospace';
  const kickerText = modeConfig.kicker.toUpperCase();
  const kickerW = ctx.measureText(kickerText).width + 24;
  ctx.fillRect(padX, cardY + 34, kickerW, 32);
  ctx.fillStyle = surface;
  ctx.fillText(kickerText, padX + 12, cardY + 56);

  // Serial top-right of main
  ctx.fillStyle = ink;
  ctx.font = '800 16px "JetBrains Mono", monospace';
  ctx.textAlign = 'right';
  ctx.fillText(state.serial, stubX - 30, cardY + 56);
  ctx.textAlign = 'left';

  // Event title
  ctx.font = '800 22px "JetBrains Mono", monospace';
  ctx.fillText(modeConfig.eventTitle.toUpperCase(), padX, cardY + 106, mainMaxW);

  // Holder label & name
  ctx.font = '800 14px "JetBrains Mono", monospace';
  ctx.fillText(modeConfig.holderLabel.toUpperCase(), padX, cardY + 190);

  const displayName = (state.holderName.trim() || '[UNNAMED HOLDER]').toUpperCase();
  ctx.font = '800 44px "JetBrains Mono", monospace';
  ctx.fillText(displayName, padX, cardY + 242, mainMaxW);

  // Divider line
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(padX, cardY + 344);
  ctx.lineTo(stubX - 30, cardY + 344);
  ctx.stroke();

  // Meta fields (2 columns)
  const col2X = padX + 310;
  ctx.font = '800 13px "JetBrains Mono", monospace';
  ctx.fillText(modeConfig.field1Label.toUpperCase(), padX, cardY + 378);
  ctx.fillText(modeConfig.field2Label.toUpperCase(), col2X, cardY + 378);

  ctx.font = '800 20px "JetBrains Mono", monospace';
  ctx.fillText((state.field1 || modeConfig.field1Default).toUpperCase(), padX, cardY + 410, 285);
  ctx.fillText((state.field2 || modeConfig.field2Default).toUpperCase(), col2X, cardY + 410, 285);

  // Stub right column
  const stubCenterX = stubX + (cardX + cardW - stubX) / 2;
  const stubInnerW = cardX + cardW - stubX - 44;
  const stubBoxX = stubX + 22;

  // Stub badge
  ctx.fillStyle = surface;
  ctx.fillRect(stubBoxX, cardY + 34, stubInnerW, 34);
  ctx.lineWidth = 3;
  ctx.strokeRect(stubBoxX, cardY + 34, stubInnerW, 34);
  ctx.fillStyle = ink;
  ctx.font = '800 14px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(modeConfig.stubBadge.toUpperCase(), stubCenterX, cardY + 57);

  // Barcode box
  const bcBoxY = cardY + 132;
  const bcBoxH = 210;
  ctx.fillStyle = surface;
  ctx.fillRect(stubBoxX, bcBoxY, stubInnerW, bcBoxH);
  ctx.strokeRect(stubBoxX, bcBoxY, stubInnerW, bcBoxH);

  const pattern = getBarcodePattern(state.serial, state.barcodeStyle);
  const bcPad = 16;
  const bcDrawW = stubInnerW - bcPad * 2;
  const bcDrawH = 140;
  const bcDrawX = stubBoxX + bcPad;
  const bcDrawY = bcBoxY + 18;

  ctx.fillStyle = ink;
  if (pattern.type === 'matrix') {
    const cellSize = Math.floor(Math.min(bcDrawW, bcDrawH) / pattern.size);
    const offsetX = bcDrawX + (bcDrawW - cellSize * pattern.size) / 2;
    const offsetY = bcDrawY + (bcDrawH - cellSize * pattern.size) / 2;
    pattern.cells.forEach((cell, idx) => {
      if (!cell) return;
      const r = Math.floor(idx / pattern.size);
      const c = idx % pattern.size;
      ctx.fillRect(offsetX + c * cellSize, offsetY + r * cellSize, cellSize - 1, cellSize - 1);
    });
  } else {
    const totalUnits = pattern.bars.reduce((acc, b) => acc + b.width + 1.4, 0);
    const unitPx = bcDrawW / totalUnits;
    let cursorX = bcDrawX;
    pattern.bars.forEach((bar) => {
      const w = bar.width * unitPx;
      if (bar.dark) {
        ctx.fillRect(cursorX, bcDrawY, Math.max(1.5, w), bcDrawH);
      }
      cursorX += w + 1.4 * unitPx;
    });
  }

  ctx.font = '800 13px "JetBrains Mono", monospace';
  ctx.fillText(state.serial, stubCenterX, bcBoxY + bcBoxH - 18);

  // Stub footer
  ctx.font = '800 13px "JetBrains Mono", monospace';
  ctx.fillText(modeConfig.stubFoot.toUpperCase(), stubCenterX, cardY + cardH - 34);
  ctx.textAlign = 'left';

  // Placed Stickers
  state.stickers.forEach((sticker) => {
    const sx = cardX + (sticker.xPct / 100) * cardW;
    const sy = cardY + (sticker.yPct / 100) * cardH;

    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate((sticker.rot * Math.PI) / 180);
    ctx.font = '800 14px "JetBrains Mono", monospace';
    const tw = ctx.measureText(sticker.label).width;
    const bw = tw + 24;
    const bh = 32;

    // Sticker hard shadow
    ctx.fillStyle = ink;
    ctx.fillRect(-bw / 2 + 4, -bh / 2 + 4, bw, bh);

    // Sticker body
    ctx.fillStyle = surface;
    ctx.fillRect(-bw / 2, -bh / 2, bw, bh);
    ctx.lineWidth = 3;
    ctx.strokeStyle = ink;
    ctx.strokeRect(-bw / 2, -bh / 2, bw, bh);

    ctx.fillStyle = ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(sticker.label, 0, 1);
    ctx.restore();
  });

  const dataUrl = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  const safeSlug = (state.holderName.trim() || 'pass')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  link.download = `passforge-${state.mode}-${safeSlug || 'ticket'}.png`;
  link.href = dataUrl;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
