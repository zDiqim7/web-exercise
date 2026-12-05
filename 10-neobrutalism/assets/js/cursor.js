export function initCustomCursor() {
  const cursorEl = document.getElementById('custom-cursor');
  const labelEl = document.getElementById('custom-cursor-label');
  if (!cursorEl || !labelEl) return;

  const supportsHoverFine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!supportsHoverFine || prefersReducedMotion) return;

  document.body.classList.add('has-custom-cursor');

  let mouseX = -100;
  let mouseY = -100;
  let posX = -100;
  let posY = -100;
  let rafId = null;

  function render() {
    posX += (mouseX - posX) * 0.35;
    posY += (mouseY - posY) * 0.35;
    cursorEl.style.left = `${posX}px`;
    cursorEl.style.top = `${posY}px`;
    rafId = requestAnimationFrame(render);
  }

  function updateContext(target) {
    const hit = target && target.closest ? target.closest('[data-cursor]') : null;
    if (hit) {
      const text = hit.getAttribute('data-cursor');
      if (text) {
        labelEl.textContent = text;
        cursorEl.classList.add('has-label');
        return;
      }
    }
    cursorEl.classList.remove('has-label');
    labelEl.textContent = '';
  }

  document.addEventListener('mousemove', (e) => {
    mouseX = e.clientX;
    mouseY = e.clientY;
    if (!cursorEl.classList.contains('is-visible')) {
      posX = mouseX;
      posY = mouseY;
      cursorEl.classList.add('is-visible');
      if (!rafId) rafId = requestAnimationFrame(render);
    }
    updateContext(e.target);
  });

  document.addEventListener('mousedown', () => {
    cursorEl.classList.add('is-pressed');
  });

  document.addEventListener('mouseup', () => {
    cursorEl.classList.remove('is-pressed');
  });

  document.addEventListener('mouseleave', () => {
    cursorEl.classList.remove('is-visible');
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  });
}
