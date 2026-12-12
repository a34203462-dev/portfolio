/**
 * Vanilla port of the approved AnimatedMapPin from realty-map-banner.
 * Keeps the original path, aperture projection, 5.2s rotation and settling.
 *
 * const pin = mountMapPin(slot, { trigger: slot.closest('.location') });
 * pin.destroy(); // removes listeners/RAF and restores the original slot content
 */
const ORIGINAL_PATH = 'M0 6.99916C0 3.13336 3.18402 0 7.11116 0C11.0383 0 14.2223 3.13424 14.2223 7.00005C14.2223 9.75385 12.6072 12.1361 10.2578 13.2792C8.72273 14.0641 7.82378 14.8845 7.51 15.7397C7.45284 15.8966 7.27816 16.001 7.11116 16.001C6.94416 16.001 6.76716 15.8966 6.71 15.7397C6.39622 14.8845 5.49959 14.0641 3.96447 13.2792C1.61601 12.1352 0 9.75296 0 6.99916Z';

const SEGMENTS = [
  ['M', 0, 6.99916],
  ['C', 0, 3.13336, 3.18402, 0, 7.11116, 0],
  ['C', 11.0383, 0, 14.2223, 3.13424, 14.2223, 7.00005],
  ['C', 14.2223, 9.75385, 12.6072, 12.1361, 10.2578, 13.2792],
  ['C', 8.72273, 14.0641, 7.82378, 14.8845, 7.51, 15.7397],
  ['C', 7.45284, 15.8966, 7.27816, 16.001, 7.11116, 16.001],
  ['C', 6.94416, 16.001, 6.76716, 15.8966, 6.71, 15.7397],
  ['C', 6.39622, 14.8845, 5.49959, 14.0641, 3.96447, 13.2792],
  ['C', 1.61601, 12.1352, 0, 9.75296, 0, 6.99916],
];

const mounts = new WeakMap();
let instance = 0;

export function mountMapPin(host, { trigger = host, autoplay = false } = {}) {
  if (!host?.ownerDocument || !trigger?.addEventListener) {
    throw new TypeError('mountMapPin needs a DOM host and an optional trigger element.');
  }
  mounts.get(host)?.destroy();

  const document = host.ownerDocument;
  const window = document.defaultView;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const savedContent = [...host.childNodes];
  const id = `portfolio-map-pin-${++instance}`;
  const cleanups = [];

  function node(name, attributes = {}) {
    const element = document.createElementNS('http://www.w3.org/2000/svg', name);
    for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
    return element;
  }

  const svg = node('svg', {
    viewBox: '-0.889 -0.002 16 16.004',
    width: '24',
    height: '24',
    'aria-hidden': 'true',
    focusable: 'false',
    'data-animated-map-pin': '',
    'data-motion-state': 'idle',
  });
  // Keep the decorative icon's colour independent from the text's rainbow hover.
  Object.assign(svg.style, { display: 'block', overflow: 'visible', flex: 'none', color: '#020202' });
  const defs = node('defs');
  const clip = node('clipPath', { id: `${id}-aperture`, clipPathUnits: 'userSpaceOnUse' });
  const exit = node('ellipse', { cx: '7.11116', cy: '7', rx: '2.032', ry: '2' });
  clip.append(exit);
  const mask = node('mask', {
    id: `${id}-mask`, maskUnits: 'userSpaceOnUse', x: '-3', y: '-3', width: '21', height: '22',
  });
  const entry = node('ellipse', {
    cx: '7.11116', cy: '7', rx: '2.032', ry: '2', fill: 'black',
    'clip-path': `url(#${id}-aperture)`,
  });
  mask.append(node('rect', { x: '-3', y: '-3', width: '21', height: '22', fill: 'white' }), entry);
  defs.append(clip, mask);
  const body = node('path', { mask: `url(#${id}-mask)`, fill: 'currentColor', d: ORIGINAL_PATH });
  svg.append(defs, body);
  host.replaceChildren(svg);

  let hovering = false;
  let keyboardFocus = false;
  let touching = false;
  let angle = 0;
  let speed = 0;
  let intensity = 1;
  let previous = 0;
  let frame = null;
  let destroyed = false;

  const active = () => (autoplay || hovering || keyboardFocus || touching) && !reduced.matches && !document.hidden;

  function draw(degrees, amount = 1) {
    const theta = degrees * Math.PI / 180;
    const sine = Math.sin(theta);
    const cosine = Math.cos(theta);
    const tip = 1.2 * sine * amount;
    const tipLift = .25 * (1 - cosine) * amount;
    const path = SEGMENTS.map(([command, ...coordinates]) => {
      let result = command;
      for (let i = 0; i < coordinates.length; i += 2) {
        const x = coordinates[i];
        const y = coordinates[i + 1];
        const t = Math.max(0, Math.min(1, (y - 12.1361) / (16.001 - 12.1361)));
        const tail = t * t * (3 - 2 * t);
        result += `${(x + tip * tail).toFixed(4)} ${(y - tipLift * tail).toFixed(4)} `;
      }
      return result;
    }).join('') + 'Z';
    body.setAttribute('d', path);

    const sideT = Math.max(-1, Math.min(1, cosine / .35));
    const side = sideT * (3 - sideT * sideT) / 2;
    const center = 7.11116 + 6.1 * sine * side * amount;
    const radius = Math.max(.0001, 2.032 * (1 + (Math.abs(cosine) - 1) * amount));
    const offset = sine * amount;
    entry.setAttribute('cx', (center + offset).toFixed(4));
    exit.setAttribute('cx', (center - offset).toFixed(4));
    entry.setAttribute('cy', '7.0000');
    exit.setAttribute('cy', '7.0000');
    entry.setAttribute('rx', radius.toFixed(4));
    exit.setAttribute('rx', radius.toFixed(4));
  }

  function reset() {
    if (frame !== null) window.cancelAnimationFrame(frame);
    frame = null;
    previous = 0;
    angle = 0;
    speed = 0;
    intensity = 1;
    body.setAttribute('d', ORIGINAL_PATH);
    for (const mouth of [entry, exit]) {
      mouth.setAttribute('cx', '7.11116');
      mouth.setAttribute('cy', '7');
      mouth.setAttribute('rx', '2.032');
    }
    svg.setAttribute('data-motion-state', 'idle');
  }

  function tick(now) {
    if (destroyed) return;
    const dt = previous ? Math.min((now - previous) / 1000, .05) : 1 / 60;
    previous = now;
    if (active()) {
      intensity += (1 - intensity) * (1 - Math.exp(-dt / .14));
      speed += (360 / 5.2 - speed) * (1 - Math.exp(-dt / .16));
      angle = (angle + speed * dt) % 360;
      svg.setAttribute('data-motion-state', 'turning');
    } else {
      speed = 0;
      intensity *= Math.exp(-dt / .095);
      svg.setAttribute('data-motion-state', 'settling');
      if (intensity < .001 || angle === 0) {
        reset();
        return;
      }
    }
    draw(angle, intensity);
    frame = window.requestAnimationFrame(tick);
  }

  function sync() {
    if (destroyed) return;
    if (reduced.matches || document.hidden) {
      reset();
      return;
    }
    if (active() && frame === null) frame = window.requestAnimationFrame(tick);
  }

  function listen(target, event, callback) {
    target.addEventListener(event, callback);
    cleanups.push(() => target.removeEventListener(event, callback));
  }

  function syncFocus() {
    const focused = document.activeElement;
    keyboardFocus = !!focused && (focused === trigger || trigger.contains(focused)) && focused.matches(':focus-visible');
    sync();
  }

  listen(trigger, 'pointerenter', event => {
    if (event.pointerType !== 'touch') hovering = true;
    sync();
  });
  listen(trigger, 'pointerleave', () => { hovering = false; touching = false; sync(); });
  listen(trigger, 'focusin', syncFocus);
  listen(trigger, 'focusout', () => window.queueMicrotask(() => { if (!destroyed) syncFocus(); }));
  listen(trigger, 'pointerdown', event => {
    keyboardFocus = false;
    if (event.pointerType === 'touch') touching = true;
    sync();
  });
  listen(trigger, 'pointerup', () => { touching = false; sync(); });
  listen(trigger, 'pointercancel', () => { hovering = false; touching = false; sync(); });
  listen(document, 'visibilitychange', () => {
    if (!document.hidden) hovering = trigger.matches(':hover');
    sync();
  });
  listen(reduced, 'change', sync);

  const api = {
    element: svg,
    destroy() {
      if (destroyed) return;
      destroyed = true;
      reset();
      cleanups.forEach(cleanup => cleanup());
      if (svg.parentNode === host) host.replaceChildren(...savedContent);
      mounts.delete(host);
    },
  };
  mounts.set(host, api);
  reset();
  syncFocus();
  return api;
}
