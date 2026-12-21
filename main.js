import { mountMapPin } from './interactive-pin.js';
import { mountPageMotion } from './motion.js?v=touch-headings-1';
import { mountCaseOverlays } from './case-overlays.js';
import { mountEmailCopy, copyText } from './email-copy.js?v=2';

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


function mountContacts() {
  const panel = document.createElement('dialog');
  if (!panel.showModal) return;
  panel.className = 'contact-panel';
  panel.setAttribute('aria-label', 'Контакты');
  const links = document.querySelectorAll('.footer__socials a');
  const email = document.querySelector('.footer__email').dataset.copyEmail;
  const items = [
    [links[0], 'Написать в Telegram', 'M21 3 3 10l7 3 3 7 8-17ZM10 13 21 3'],
    [null, 'Скопировать почту', 'M3 5h18v14H3z M3 6l9 7 9-7'],
    [links[2], 'LinkedIn', 'M4 9v11M4 4v.5M10 20V9m0 5a5 5 0 0 1 10 0v6'],
    [links[3], 'Telegram-канал', 'M3 9h5l12-5v16l-12-5H3z M8 9v6l2 5H6l-2-5']
  ];
  const list = document.createElement('div');
  panel.append(list);
  document.body.append(panel);
  let timer;
  for (const [source, label, path] of items) {
    const row = document.createElement(source ? 'a' : 'button');
    row.innerHTML = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg><span>${label}</span>`;
    if (source) {
      row.href = source.href;
      row.target = '_blank';
      row.rel = 'noopener noreferrer';
      row.onclick = dismiss;
    } else {
      row.title = email;
      const status = row.lastElementChild;
      status.setAttribute('aria-live', 'polite');
      row.onclick = async () => {
        const copied = await copyText(email);
        status.textContent = copied ? 'Почта скопирована' : email;
        clearTimeout(timer);
        timer = setTimeout(() => status.textContent = label, 2400);
      };
    }
    list.append(row);
  }

  let origin, closing;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  function dismiss() {
    if (closing || !panel.open) return;
    closing = true;
    list.animate([{opacity:1},{opacity:0}], {duration:75, fill:'forwards'});
    panel.animate([{}, origin], {duration:reduced.matches ? 0 : 210, easing:'ease-in-out'})
      .onfinish = () => panel.close();
  }
  panel.oncancel = event => { event.preventDefault(); dismiss(); };
  panel.onclick = event => {
    if (event.target !== panel) return;
    const r = panel.getBoundingClientRect();
    if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dismiss();
  };
  window.addEventListener('resize', dismiss);
  window.addEventListener('scroll', dismiss, {passive:true});
  for (const trigger of document.querySelectorAll('.hero__contact, .header__contact, .header__mobile-contact')) {
    trigger.setAttribute('aria-haspopup', 'dialog');
    trigger.onclick = event => {
      event.preventDefault();
      closing = false;
      const r = trigger.getBoundingClientRect();
      list.getAnimations().forEach(a => a.cancel());
      panel.showModal();
      const w = panel.offsetWidth, h = panel.offsetHeight;
      const x = Math.max(12, Math.min(innerWidth-w-12, r.left+(r.width-w)/2));
      const y = Math.max(12, Math.min(innerHeight-h-12, r.top+(r.height-h)/2));
      panel.style.left = x+'px';
      panel.style.top = y+'px';
      origin = {transform:`translate(${r.left-x}px,${r.top-y}px) scale(${r.width/w},${r.height/h})`, borderRadius:`${h/2}px`};
      if (reduced.matches) return;
      panel.animate([origin, {transform:'scale(1.025)',borderRadius:'23px',offset:.73}, {transform:'none',borderRadius:'22px'}],
        {duration:390,easing:'cubic-bezier(.22,.75,.32,1)'});
      list.animate([{opacity:0,transform:'translateY(6px)'},{opacity:1,transform:'none'}],
        {delay:130,duration:190,fill:'backwards'});
    };
  }
}
mountContacts();
