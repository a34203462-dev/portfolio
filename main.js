import { mountMapPin } from './interactive-pin.js';
import { mountPageMotion } from './motion.js?v=touch-headings-1';
import { mountCaseOverlays } from './case-overlays.js';
import { mountEmailCopy } from './email-copy.js?v=1';

const header = document.querySelector('.site-header');
const contact = header.querySelector('.header__contact');
const location = header.querySelector('.location');
let compact = false;
let frame = 0;
function updateHeader() {
  frame = 0;
  const next = compact ? window.scrollY > 64 : window.scrollY > 120;
  if (next === compact) return;
  compact = next;
  header.classList.toggle('is-compact', compact);
  contact.tabIndex = compact ? 0 : -1;
  contact.setAttribute('aria-hidden', String(!compact));
  location.tabIndex = compact ? -1 : 0;
  location.setAttribute('aria-hidden', String(compact));
}
window.addEventListener('scroll', () => {
  if (!frame) frame = requestAnimationFrame(updateHeader);
}, { passive: true });
updateHeader();
window.addEventListener('pageshow', updateHeader);

const cards = document.querySelectorAll('.case-card');
// Blur a copy of the visual scene instead of sampling a masked backdrop.
// This avoids Safari's hard edge on backdrop-filter inside a scaled card.
for (const card of cards) {
  const art = card.querySelector('.case-art');
  const softScene = art.querySelector('.case-soft-scene__content');
  if (!softScene) continue;
  const visualLayers = [...art.children].filter(element =>
    !element.matches('.case-soft-scene, .case-fade, .case-fade-wrap, .case-card__title')
  );
  for (const layer of visualLayers) {
    const copy = layer.cloneNode(true);
    for (const element of [copy, ...copy.querySelectorAll('*')]) {
      for (const attribute of ['id', 'data-node-id', 'tabindex', 'role', 'aria-label', 'aria-labelledby']) {
        element.removeAttribute(attribute);
      }
      if (element.tagName === 'IMG') element.alt = '';
    }
    softScene.append(copy);
  }
}
const sizeCards = new ResizeObserver(entries => {
  for (const entry of entries) entry.target.style.setProperty('--card-scale', entry.contentRect.width / 540);
});
cards.forEach(card => sizeCards.observe(card));

const pinHost = document.querySelector('.location__pin');
mountMapPin(pinHost, { trigger: document.querySelector('.location') });
mountPageMotion();
mountCaseOverlays();
mountEmailCopy();

// The green stop sits at 43% of a gradient twice the width of the text.
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
for (const text of document.querySelectorAll('.rainbow')) {
  const trigger = text.closest('.brand, .location') || text;
  const rabbit = trigger.querySelector('.brand__portrait svg');
  let x;
  let target;
  let animation;

  let lastFrame;
  function follow(now) {
    // Smooth over 135 ms regardless of the display refresh rate.
    const elapsed = Math.max(0, now - lastFrame);
    lastFrame = now;
    x += (target - x) * (1 - Math.exp(-elapsed / 135));
    if (Math.abs(target - x) < 0.001) x = target;
    text.style.setProperty('--rainbow-shift', (x - 0.86) * text.clientWidth + 'px');
    if (rabbit) rabbit.style.setProperty('--rabbit-shift', (x * 36 - 31) + 'px');
    animation = x === target ? 0 : requestAnimationFrame(follow);
  }

  function track(event) {
    if (event.pointerType === 'touch' || reducedMotion.matches) return;
    const rect = text.getBoundingClientRect();
    target = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    if (x === undefined) x = target;
    if (!animation) {
      lastFrame = performance.now();
      animation = requestAnimationFrame(follow);
    }
  }

  trigger.addEventListener('pointerenter', track);
  trigger.addEventListener('pointermove', track);
  trigger.addEventListener('pointerleave', () => {
    cancelAnimationFrame(animation);
    animation = 0;
    x = undefined;
  });
}
