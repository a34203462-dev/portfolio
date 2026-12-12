/** Keep pending-case labels close to the pointer, within the card's edges. */
export function mountCaseOverlays() {
  const states = [...document.querySelectorAll('article[data-case-pending]')]
    .map(card => ({ card, label: card.querySelector('.case-overlay__label'), x: 0, y: 0, targetX: 0, targetY: 0 }))
    .filter(state => state.label);
  if (!states.length) return () => {};

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = matchMedia('(any-hover: hover) and (any-pointer: fine)');
  const removeListeners = [];
  let frame = 0;
  let previous = 0;

  function listen(target, event, handler) {
    target.addEventListener(event, handler, { passive: true });
    removeListeners.push(() => target.removeEventListener(event, handler));
  }
  function draw(state) {
    state.label.style.setProperty('--case-label-x', `${state.x}px`);
    state.label.style.setProperty('--case-label-y', `${state.y}px`);
  }
  function tick(now) {
    frame = 0;
    const dt = previous ? Math.min((now - previous) / 1000, .05) : 1 / 60;
    previous = now;
    const ease = 1 - Math.exp(-dt / .09);
    let moving = false;
    for (const state of states) {
      const dx = state.targetX - state.x;
      const dy = state.targetY - state.y;
      if (Math.abs(dx) < .05 && Math.abs(dy) < .05) {
        if (dx || dy) {
          state.x = state.targetX;
          state.y = state.targetY;
          draw(state);
        }
        continue;
      }
      state.x += dx * ease;
      state.y += dy * ease;
      draw(state);
      moving = true;
    }
    if (moving && !reduced.matches && !document.hidden) frame = requestAnimationFrame(tick);
    else previous = 0;
  }
  function start() {
    if (!frame && !reduced.matches && !document.hidden) frame = requestAnimationFrame(tick);
  }
  function center(state, immediate = false) {
    state.targetX = state.targetY = 0;
    if (immediate) {
      state.x = state.y = 0;
      draw(state);
    } else start();
  }
  function reset() {
    if (frame) cancelAnimationFrame(frame);
    frame = previous = 0;
    states.forEach(state => center(state, true));
  }
  function follow(state, event, immediate = false) {
    if (event.pointerType !== 'mouse' || !finePointer.matches || reduced.matches || document.hidden ||
        state.card.matches(':focus-visible') || state.card.querySelector(':focus-visible')) {
      center(state, true);
      return;
    }
    const rect = state.card.getBoundingClientRect();
    const width = state.card.clientWidth;
    const height = state.card.clientHeight;
    if (!rect.width || !rect.height) return;
    const roomX = Math.max(0, (width - state.label.offsetWidth) / 2 - 16);
    const roomY = Math.max(0, (height - state.label.offsetHeight) / 2 - 16);
    const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
    state.targetX = clamp((event.clientX - rect.left) * width / rect.width - width / 2, -roomX, roomX);
    // The label's CSS centre is half a pixel below the card's midpoint.
    state.targetY = clamp((event.clientY - rect.top) * height / rect.height - height / 2 - .5, -roomY - .5, roomY - .5);
    if (immediate) {
      state.x = state.targetX;
      state.y = state.targetY;
      draw(state);
    } else start();
  }

  for (const state of states) {
    listen(state.card, 'pointerenter', event => follow(state, event, true));
    listen(state.card, 'pointermove', event => follow(state, event));
    listen(state.card, 'pointerleave', () => center(state));
    listen(state.card, 'pointercancel', () => center(state, true));
    listen(state.card, 'focusin', () => {
      if (state.card.matches(':focus-visible') || state.card.querySelector(':focus-visible')) center(state, true);
    });
  }

  const resize = new ResizeObserver(reset);
  for (const { card, label } of states) {
    resize.observe(card);
    resize.observe(label);
  }
  listen(reduced, 'change', reset);
  listen(finePointer, 'change', reset);
  listen(document, 'visibilitychange', reset);

  return () => {
    reset();
    resize.disconnect();
    removeListeners.forEach(remove => remove());
  };
}
