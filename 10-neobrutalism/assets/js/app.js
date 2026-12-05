import { microAudio } from './audio.js';
import { initCustomCursor } from './cursor.js';
import { getBarcodePattern, exportTicketPng } from './ticket-canvas.js';

const MODES = {
  rave: {
    kicker: 'RAVE PASS // ADMIT ONE',
    eventTitle: 'SUBBASS 04 // WAREHOUSE 09',
    holderLabel: 'ATTENDEE',
    holderDefault: 'DJ KINETIC',
    field1Label: 'ZONE / TIER',
    field1Default: 'VIP PIT // FLOOR A',
    field2Label: 'DOORS OPEN',
    field2Default: '14 DEC // 23:00 WIB',
    stubBadge: 'NO FLASH',
    stubFoot: 'VALID 1X ENTRY'
  },
  hacker: {
    kicker: 'CONF ID // CLEARANCE',
    eventTitle: 'NULLCON // KERNEL SUMMIT',
    holderLabel: 'HANDLE / NAME',
    holderDefault: 'ROOT@ZDIQIM',
    field1Label: 'TRACK / ROLE',
    field1Default: 'RED TEAM // SPEAKER',
    field2Label: 'BADGE LEVEL',
    field2Default: 'LVL-03 // ALL ACCESS',
    stubBadge: 'KEY VERIFIED',
    stubFoot: 'PGP SIGNED'
  },
  boarding: {
    kicker: 'BOARDING PASS // ORBITAL AIR',
    eventTitle: 'FLIGHT OA-404 // CGK TO NRT',
    holderLabel: 'PASSENGER',
    holderDefault: 'NOVA PRATAMA',
    field1Label: 'SEAT / GATE',
    field1Default: '14A // GATE B2',
    field2Label: 'CLASS / BOARDING',
    field2Default: 'CABIN ZERO // 06:40',
    stubBadge: 'PRIORITY',
    stubFoot: 'NON-TRANSFERABLE'
  }
};

const STICKER_PRESETS = [
  { id: 'verified', label: 'VERIFIED', xPct: 58, yPct: 24, rot: -6 },
  { id: 'all-access', label: 'ALL ACCESS', xPct: 60, yPct: 66, rot: 4 },
  { id: 'no-flash', label: 'NO FLASH', xPct: 28, yPct: 20, rot: -4 },
  { id: 'fragile', label: 'FRAGILE', xPct: 48, yPct: 46, rot: 7 },
  { id: 'vip-001', label: 'VIP 001', xPct: 62, yPct: 45, rot: -8 },
  { id: 'hazard', label: 'HIGH VOLT', xPct: 34, yPct: 68, rot: 5 }
];

function generateSerial(mode) {
  const prefix = mode === 'rave' ? 'RV' : mode === 'hacker' ? 'NC' : 'OA';
  const num = Math.floor(100000 + Math.random() * 899999);
  return `${prefix}-${num}`;
}

const state = {
  mode: 'rave',
  holderName: MODES.rave.holderDefault,
  field1: MODES.rave.field1Default,
  field2: MODES.rave.field2Default,
  bgColor: '#FFE500',
  barcodeStyle: 'code128',
  serial: generateSerial('rave'),
  stickers: [{ ...STICKER_PRESETS[0] }]
};

// DOM References
const els = {
  muteBtn: document.getElementById('mute-toggle'),
  modeBtns: document.querySelectorAll('[data-mode]'),
  holderInput: document.getElementById('input-holder'),
  holderError: document.getElementById('holder-error'),
  field1Label: document.getElementById('label-field1'),
  field1Input: document.getElementById('input-field1'),
  field2Label: document.getElementById('label-field2'),
  field2Input: document.getElementById('input-field2'),
  swatchBtns: document.querySelectorAll('[data-color]'),
  stickerBtns: document.querySelectorAll('[data-sticker]'),
  barcodeBtns: document.querySelectorAll('[data-barcode]'),
  randomizeBtn: document.getElementById('btn-randomize'),
  downloadBtn: document.getElementById('btn-download'),
  resetBtn: document.getElementById('btn-reset'),
  copySerialBtn: document.getElementById('btn-copy-serial'),
  statusBanner: document.getElementById('status-banner'),

  // Ticket preview elements
  tiltWrap: document.getElementById('ticket-tilt-wrap'),
  ticketCard: document.getElementById('ticket-card'),
  ticketKicker: document.getElementById('ticket-kicker'),
  ticketSerial: document.getElementById('ticket-serial'),
  ticketEvent: document.getElementById('ticket-event'),
  ticketHolderLabel: document.getElementById('ticket-holder-label'),
  ticketHolderName: document.getElementById('ticket-holder-name'),
  ticketField1Label: document.getElementById('ticket-field1-label'),
  ticketField1Value: document.getElementById('ticket-field1-value'),
  ticketField2Label: document.getElementById('ticket-field2-label'),
  ticketField2Value: document.getElementById('ticket-field2-value'),
  ticketStubBadge: document.getElementById('ticket-stub-badge'),
  ticketStubFoot: document.getElementById('ticket-stub-foot'),
  ticketBarcodeSvg: document.getElementById('ticket-barcode-svg'),
  ticketBarcodeCode: document.getElementById('ticket-barcode-code'),
  stickersLayer: document.getElementById('ticket-stickers-layer'),
  stageSerialReadout: document.getElementById('stage-serial-readout')
};

function setStatus(message, type = 'neutral') {
  els.statusBanner.textContent = message;
  els.statusBanner.className = 'status-banner';
  if (type === 'error') els.statusBanner.classList.add('is-error');
  if (type === 'success') els.statusBanner.classList.add('is-success');
}

function updateMuteButton() {
  const isMuted = microAudio.muted;
  els.muteBtn.setAttribute('aria-pressed', String(isMuted));
  els.muteBtn.textContent = isMuted ? 'SFX: OFF' : 'SFX: ON';
}

function renderBarcodeSvg() {
  const pattern = getBarcodePattern(state.serial, state.barcodeStyle);
  const svg = els.ticketBarcodeSvg;
  svg.innerHTML = '';

  if (pattern.type === 'matrix') {
    svg.setAttribute('viewBox', `0 0 ${pattern.size * 10} ${pattern.size * 10}`);
    pattern.cells.forEach((cell, idx) => {
      if (!cell) return;
      const r = Math.floor(idx / pattern.size);
      const c = idx % pattern.size;
      const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      rect.setAttribute('x', String(c * 10));
      rect.setAttribute('y', String(r * 10));
      rect.setAttribute('width', '9');
      rect.setAttribute('height', '9');
      rect.setAttribute('fill', '#0B0B0B');
      svg.appendChild(rect);
    });
    return;
  }

  let x = 0;
  pattern.bars.forEach((bar) => {
    const w = bar.width * 3;
    if (bar.dark) {
      const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      rect.setAttribute('x', String(x));
      rect.setAttribute('y', '0');
      rect.setAttribute('width', String(w));
      rect.setAttribute('height', '76');
      rect.setAttribute('fill', '#0B0B0B');
      svg.appendChild(rect);
    }
    x += w + 4;
  });
  svg.setAttribute('viewBox', `0 0 ${Math.max(1, x)} 76`);
}

function renderStickers() {
  els.stickersLayer.innerHTML = '';
  state.stickers.forEach((sticker) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'placed-sticker';
    btn.textContent = sticker.label;
    btn.setAttribute('data-cursor', 'DRAG');
    btn.setAttribute('aria-label', `${sticker.label} sticker, drag or press Enter to reposition`);
    btn.style.left = `${sticker.xPct}%`;
    btn.style.top = `${sticker.yPct}%`;
    btn.style.transform = `translate(-50%, -50%) rotate(${sticker.rot}deg)`;

    let dragging = false;
    let moved = false;
    let startX = 0;
    let startY = 0;

    btn.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      dragging = true;
      moved = false;
      startX = e.clientX;
      startY = e.clientY;
      btn.setPointerCapture(e.pointerId);
      microAudio.playClick();
    });

    btn.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const dx = Math.abs(e.clientX - startX);
      const dy = Math.abs(e.clientY - startY);
      if (dx > 3 || dy > 3) moved = true;

      const rect = els.ticketCard.getBoundingClientRect();
      const xPct = Math.min(90, Math.max(10, ((e.clientX - rect.left) / rect.width) * 100));
      const yPct = Math.min(86, Math.max(14, ((e.clientY - rect.top) / rect.height) * 100));
      sticker.xPct = xPct;
      sticker.yPct = yPct;
      btn.style.left = `${xPct}%`;
      btn.style.top = `${yPct}%`;
    });

    btn.addEventListener('pointerup', (e) => {
      if (!dragging) return;
      dragging = false;
      btn.releasePointerCapture(e.pointerId);
      if (moved) {
        microAudio.playPop();
      }
    });

    // Keyboard fallback: Space/Enter cycles sticker corner
    btn.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        sticker.xPct = sticker.xPct > 50 ? 26 : 62;
        sticker.yPct = sticker.yPct > 50 ? 24 : 68;
        btn.style.left = `${sticker.xPct}%`;
        btn.style.top = `${sticker.yPct}%`;
        microAudio.playPop();
      }
    });

    els.stickersLayer.appendChild(btn);
  });
}

function render() {
  const modeCfg = MODES[state.mode];

  // Control deck sync
  els.modeBtns.forEach((btn) => {
    const active = btn.getAttribute('data-mode') === state.mode;
    btn.classList.toggle('is-selected', active);
    btn.setAttribute('aria-pressed', String(active));
  });

  els.swatchBtns.forEach((btn) => {
    const active = btn.getAttribute('data-color') === state.bgColor;
    btn.classList.toggle('is-selected', active);
    btn.setAttribute('aria-pressed', String(active));
  });

  els.stickerBtns.forEach((btn) => {
    const id = btn.getAttribute('data-sticker');
    const active = state.stickers.some((s) => s.id === id);
    btn.classList.toggle('is-selected', active);
    btn.setAttribute('aria-pressed', String(active));
  });

  els.barcodeBtns.forEach((btn) => {
    const active = btn.getAttribute('data-barcode') === state.barcodeStyle;
    btn.classList.toggle('is-selected', active);
    btn.setAttribute('aria-pressed', String(active));
  });

  els.field1Label.textContent = modeCfg.field1Label;
  els.field2Label.textContent = modeCfg.field2Label;

  // Ticket live preview
  els.ticketCard.style.backgroundColor = state.bgColor;
  els.ticketKicker.textContent = modeCfg.kicker;
  els.ticketSerial.textContent = state.serial;
  els.ticketEvent.textContent = modeCfg.eventTitle;
  els.ticketHolderLabel.textContent = modeCfg.holderLabel;

  const trimmedName = state.holderName.trim();
  if (trimmedName) {
    els.ticketHolderName.textContent = trimmedName;
    els.ticketHolderName.classList.remove('is-empty');
    els.holderInput.classList.remove('is-invalid');
    els.holderError.hidden = true;
  } else {
    els.ticketHolderName.textContent = '[UNNAMED HOLDER]';
    els.ticketHolderName.classList.add('is-empty');
    els.holderInput.classList.add('is-invalid');
    els.holderError.hidden = false;
  }

  els.ticketField1Label.textContent = modeCfg.field1Label;
  els.ticketField1Value.textContent = state.field1.trim() || modeCfg.field1Default;
  els.ticketField2Label.textContent = modeCfg.field2Label;
  els.ticketField2Value.textContent = state.field2.trim() || modeCfg.field2Default;

  els.ticketStubBadge.textContent = modeCfg.stubBadge;
  els.ticketStubFoot.textContent = modeCfg.stubFoot;
  els.ticketBarcodeCode.textContent = state.serial;
  els.stageSerialReadout.textContent = `SERIAL: ${state.serial}`;

  renderBarcodeSvg();
  renderStickers();
}

function initTiltEffect() {
  const wrap = els.tiltWrap;
  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const supportsHover = window.matchMedia('(hover: hover)').matches;
  if (!wrap || prefersReduced || !supportsHover) return;

  wrap.addEventListener('mousemove', (e) => {
    const rect = wrap.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    const rotateY = (x * 14).toFixed(2);
    const rotateX = (-y * 12).toFixed(2);
    wrap.style.transform = `rotateX(${rotateX}deg) rotateY(${rotateY}deg)`;
  });

  wrap.addEventListener('mouseleave', () => {
    wrap.style.transform = 'rotateX(0deg) rotateY(0deg)';
  });
}

function bindEvents() {
  els.muteBtn.addEventListener('click', () => {
    microAudio.toggleMute();
    updateMuteButton();
  });

  els.modeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextMode = btn.getAttribute('data-mode');
      if (!nextMode || nextMode === state.mode) return;
      state.mode = nextMode;
      const cfg = MODES[nextMode];
      state.holderName = cfg.holderDefault;
      state.field1 = cfg.field1Default;
      state.field2 = cfg.field2Default;
      state.serial = generateSerial(nextMode);
      els.holderInput.value = state.holderName;
      els.field1Input.value = state.field1;
      els.field2Input.value = state.field2;
      microAudio.playClick();
      setStatus(`Switched template to ${cfg.kicker}.`);
      render();
    });
  });

  els.holderInput.addEventListener('input', (e) => {
    state.holderName = e.target.value;
    render();
  });

  els.field1Input.addEventListener('input', (e) => {
    state.field1 = e.target.value;
    render();
  });

  els.field2Input.addEventListener('input', (e) => {
    state.field2 = e.target.value;
    render();
  });

  els.swatchBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.bgColor = btn.getAttribute('data-color');
      microAudio.playPop();
      render();
    });
  });

  els.stickerBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-sticker');
      const existingIdx = state.stickers.findIndex((s) => s.id === id);
      if (existingIdx >= 0) {
        state.stickers.splice(existingIdx, 1);
        microAudio.playClick();
      } else {
        if (state.stickers.length >= 3) {
          setStatus('Max 3 stickers per pass. Remove one first.', 'error');
          microAudio.playClick();
          return;
        }
        const preset = STICKER_PRESETS.find((p) => p.id === id);
        if (preset) {
          state.stickers.push({ ...preset });
          microAudio.playPop();
          setStatus(`Stamped ${preset.label}. Drag it on the pass to move.`);
        }
      }
      render();
    });
  });

  els.barcodeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.barcodeStyle = btn.getAttribute('data-barcode');
      microAudio.playClick();
      render();
    });
  });

  els.randomizeBtn.addEventListener('click', () => {
    state.serial = generateSerial(state.mode);
    microAudio.playPop();
    setStatus(`Generated new serial ${state.serial}.`);
    render();
  });

  els.copySerialBtn.addEventListener('click', async () => {
    microAudio.playClick();
    try {
      await navigator.clipboard.writeText(state.serial);
      const prev = els.copySerialBtn.textContent;
      els.copySerialBtn.textContent = 'COPIED!';
      setTimeout(() => {
        els.copySerialBtn.textContent = prev;
      }, 1200);
    } catch {
      setStatus(`Serial: ${state.serial}`, 'neutral');
    }
  });

  els.downloadBtn.addEventListener('click', async () => {
    if (!state.holderName.trim()) {
      microAudio.playClick();
      setStatus('Enter a holder name before exporting PNG.', 'error');
      els.holderInput.focus();
      render();
      return;
    }

    const originalText = els.downloadBtn.textContent;
    els.downloadBtn.disabled = true;
    els.downloadBtn.textContent = 'RENDERING PNG...';
    setStatus('Rendering 2x canvas PNG...', 'neutral');

    try {
      await exportTicketPng(state, MODES[state.mode]);
      microAudio.playExport();
      setStatus('PNG exported and downloaded.', 'success');
    } catch (err) {
      setStatus(`Export failed: ${err.message}`, 'error');
    } finally {
      els.downloadBtn.disabled = false;
      els.downloadBtn.textContent = originalText;
    }
  });

  els.resetBtn.addEventListener('click', () => {
    const cfg = MODES[state.mode];
    state.holderName = cfg.holderDefault;
    state.field1 = cfg.field1Default;
    state.field2 = cfg.field2Default;
    state.bgColor = '#FFE500';
    state.barcodeStyle = 'code128';
    state.serial = generateSerial(state.mode);
    state.stickers = [{ ...STICKER_PRESETS[0] }];
    els.holderInput.value = state.holderName;
    els.field1Input.value = state.field1;
    els.field2Input.value = state.field2;
    microAudio.playClick();
    setStatus('Pass reset to defaults.');
    render();
  });
}

// Init
updateMuteButton();
els.holderInput.value = state.holderName;
els.field1Input.value = state.field1;
els.field2Input.value = state.field2;
initCustomCursor();
initTiltEffect();
bindEvents();
render();
