/** One gentle entrance per illustration, scoped to the scrollable case dialog. */
export function mountExpertImageMotion(dialog) {
  if (!dialog) return { open() {}, close() {}, destroy() {} };

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const groups = [];
  let active = false;
  let generation = 0;

  function group(triggerSelector, itemSelectors, options = {}) {
    const trigger = dialog.querySelector(triggerSelector);
    const items = itemSelectors.map((selector, index) => {
      const element = dialog.querySelector(selector);
      return element ? { element, delay: (options.stagger || 0) * index, rotate: options.rotations?.[index] || 0 } : null;
    }).filter(Boolean);
    if (trigger && items.length) groups.push({ trigger, items, distance: options.distance || 14, seen: false, pending: false, intersects: false, animations: [] });
  }

  // Both layers of the phone receive identical translation, so the screen
  // remains aligned with its frame at every responsive scale.
  group('.expert-media--hero', ['.expert-hero-art__phone', '.expert-hero-art__screen']);
  // Only the artwork moves; the carousel controls are always visible.
  group('.expert-media--research', ['.expert-carousel__art'], { distance: 12 });
  group('.expert-media--alternatives', [
    '.expert-alternatives__card--first',
    '.expert-alternatives__card--second',
    '.expert-alternatives__card--third'
  ], { distance: 18, stagger: 65, rotations: [-0.7, 0, 0.7] });

  const supported = typeof IntersectionObserver === 'function' && typeof Element.prototype.animate === 'function';
  const observer = supported ? new IntersectionObserver(entries => {
    for (const entry of entries) {
      const current = groups.find(item => item.trigger === entry.target);
      if (!current) continue;
      current.intersects = entry.isIntersecting && entry.intersectionRatio >= 0.12;
      if (current.intersects) reveal(current);
    }
  }, { root: dialog, threshold: [0, 0.12], rootMargin: '0px 0px -24px 0px' }) : null;

  function settle(current) {
    current.animations.forEach(animation => animation.cancel());
    current.animations = [];
    current.pending = false;
    current.seen = true;
    observer?.unobserve(current.trigger);
  }

  function imagesReady(current) {
    const images = current.items.flatMap(({ element }) => element.matches('img') ? [element] : [...element.querySelectorAll('img')]);
    return Promise.allSettled(images.map(image => typeof image.decode === 'function' ? image.decode() : Promise.resolve()));
  }

  async function reveal(current) {
    if (!active || current.seen || current.pending) return;
    current.pending = true;
    const run = generation;
    await imagesReady(current);
    if (!active || run !== generation || !dialog.open || current.seen) return;
    current.pending = false;
    if (reducedMotion.matches || document.hidden) {
      settle(current);
      return;
    }
    // A slow image may finish loading after the user has scrolled past it.
    if (!current.intersects) return;
    current.seen = true;
    observer.unobserve(current.trigger);
    const animations = current.animations;
    animations.forEach(animation => animation.play());
    await Promise.allSettled(animations.map(animation => animation.finished));
    animations.forEach(animation => animation.cancel());
    if (current.animations === animations) current.animations = [];
  }

  function open({ restart = true } = {}) {
    if (active || !dialog.open) return;
    active = true;
    generation += 1;
    for (const current of groups) {
      if (restart) current.seen = false;
      current.pending = false;
      current.intersects = false;
      if (!supported || reducedMotion.matches || document.hidden || current.seen) {
        settle(current);
        continue;
      }
      current.animations = current.items.map(({ element, delay, rotate }) => {
        const animation = element.animate([
          { translate: `0 ${current.distance}px`, rotate: `${rotate}deg`, opacity: 0 },
          { translate: '0 0', rotate: '0deg', opacity: 1 }
        ], { duration: 650, delay, easing: 'cubic-bezier(.22, 1, .36, 1)', fill: 'both' });
        animation.pause();
        animation.currentTime = 0;
        return animation;
      });
      observer.observe(current.trigger);
    }
  }

  function close() {
    active = false;
    generation += 1;
    observer?.disconnect();
    groups.forEach(settle);
  }

  function onFocus(event) {
    for (const current of groups) {
      if (current.trigger.contains(event.target) || current.trigger.parentElement === event.target) settle(current);
    }
  }
  function onReducedMotion() {
    if (reducedMotion.matches) groups.forEach(settle);
  }
  function onVisibility() {
    if (document.hidden && active) groups.forEach(settle);
  }

  dialog.addEventListener('focusin', onFocus);
  reducedMotion.addEventListener('change', onReducedMotion);
  document.addEventListener('visibilitychange', onVisibility);

  return {
    open,
    close,
    destroy() {
      close();
      dialog.removeEventListener('focusin', onFocus);
      reducedMotion.removeEventListener('change', onReducedMotion);
      document.removeEventListener('visibilitychange', onVisibility);
    }
  };
}
