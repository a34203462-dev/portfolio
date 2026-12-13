/** Mobile image viewer with swipe navigation, pinch zoom and panning. */
const MOBILE_QUERY = '(max-width: 600px), (max-width: 1000px) and (hover: none) and (pointer: coarse)';
const MEDIA = '#expert-case .expert-case__body img[alt]';
const WRAPPERS = '[data-expert-slide], .expert-hero-art__screen, .expert-alternatives__card';
const MAX_ZOOM = 6;
let mounted;

export function mountCaseMediaViewer() {
  if (mounted) return mounted;
  const mobile = matchMedia(MOBILE_QUERY);
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const sources = [...document.querySelectorAll(MEDIA)].filter(media =>
    media.matches('img') && media.alt.trim() && !media.closest('a, button, .case-rec, [data-media-viewer-ignore], .case-soft-scene')
  );
  const attributes = new Map();
  const dialog = document.createElement('dialog');
  dialog.className = 'case-media-viewer';
  dialog.setAttribute('aria-label', 'Просмотр изображения');
  dialog.innerHTML = `
    <button class="case-media-viewer__close" type="button" aria-label="Закрыть просмотр"><span aria-hidden="true">×</span></button>
    <p class="case-media-viewer__hint">Разводи пальцы, чтобы приблизить</p>
    <div class="case-media-viewer__pages" role="group" aria-label="Схемы" hidden></div>
    <div class="case-media-viewer__viewport"><div class="case-media-viewer__canvas"></div></div>
    <div class="case-media-viewer__tools">
      <button type="button" data-media-zoom="out" aria-label="Уменьшить изображение">−</button>
      <button type="button" data-media-zoom="fit" aria-label="Показать изображение целиком">100%</button>
      <button type="button" data-media-zoom="in" aria-label="Увеличить изображение">+</button>
    </div>
    <p class="case-media-viewer__status" role="status"></p>`;
  document.body.append(dialog);
  const closeButton = dialog.querySelector('.case-media-viewer__close');
  const viewport = dialog.querySelector('.case-media-viewer__viewport');
  const canvas = dialog.querySelector('.case-media-viewer__canvas');
  const tools = dialog.querySelector('.case-media-viewer__tools');
  const fitButton = tools.querySelector('[data-media-zoom="fit"]');
  const status = dialog.querySelector('.case-media-viewer__status');
  const hint = dialog.querySelector('.case-media-viewer__hint');
  const pages = dialog.querySelector('.case-media-viewer__pages');
  const pointers = new Map();
  let active = null;
  let gesture = null;
  let pinch = null;
  let swipe = null;
  let closing = false;

  function isVisible(source) {
    return source.isConnected && !source.closest('[hidden], [aria-hidden="true"], dialog:not([open])') && source.getBoundingClientRect().width > 0;
  }
  function resolveTarget(event) {
    const target = event.target instanceof Element ? event.target : null;
    if (!target || target.closest('a, button, [data-media-viewer-ignore], .case-media-viewer')) return null;
    const direct = target.closest('img');
    if (sources.includes(direct) && isVisible(direct)) return direct;
    const wrapper = target.closest(WRAPPERS);
    if (!wrapper) return null;
    // Phone frames and research masks can sit above the actual image.
    return [...wrapper.querySelectorAll('img')].find(media => sources.includes(media) && isVisible(media)) || null;
  }
  function refreshSources() {
    for (const source of sources) {
      if (mobile.matches && !attributes.has(source)) {
        const saved = {};
        for (const name of ['tabindex', 'role', 'aria-haspopup', 'aria-label']) saved[name] = source.getAttribute(name);
        attributes.set(source, saved);
        source.classList.add('case-media-viewer-source');
        source.tabIndex = 0;
        source.setAttribute('role', 'button');
        source.setAttribute('aria-haspopup', 'dialog');
        source.setAttribute('aria-label', `${saved['aria-label'] || source.alt}. Открыть на весь экран`);
      } else if (!mobile.matches && attributes.has(source)) {
        for (const [name, value] of Object.entries(attributes.get(source))) {
          if (value === null) source.removeAttribute(name);
          else source.setAttribute(name, value);
        }
        source.classList.remove('case-media-viewer-source');
        attributes.delete(source);
      }
    }
    if (!mobile.matches && active) requestClose();
  }
  function resizeMedia() {
    if (!active) return;
    const width = active.media.naturalWidth || active.source.naturalWidth || 1;
    const height = active.media.naturalHeight || active.source.naturalHeight || 1;
    const availableWidth = Math.max(1, viewport.clientWidth - 32);
    const availableHeight = Math.max(1, viewport.clientHeight - 32);
    const ratio = Math.min(availableWidth / width, availableHeight / height);
    canvas.style.width = `${width * ratio * active.zoom}px`;
    canvas.style.height = `${height * ratio * active.zoom}px`;
    fitButton.textContent = `${Math.round(active.zoom * 100)}%`;
    if (!hint.hidden) hint.textContent = active.zoom > 1 ? 'Перемещай одним пальцем, масштабируй двумя' : 'Разводи пальцы, чтобы приблизить';
    viewport.classList.toggle('is-zoomed', active.zoom > 1);
    tools.querySelector('[data-media-zoom="out"]').disabled = active.zoom <= 1;
    tools.querySelector('[data-media-zoom="in"]').disabled = active.zoom >= MAX_ZOOM;
  }
  function anchorAt(x, y) {
    const rect = canvas.getBoundingClientRect();
    return { x: (x - rect.left) / rect.width, y: (y - rect.top) / rect.height };
  }
  function changeZoom(next, point, anchor) {
    if (!active) return;
    const rect = viewport.getBoundingClientRect();
    point ||= { x: rect.left + viewport.clientWidth / 2, y: rect.top + viewport.clientHeight / 2 };
    anchor ||= anchorAt(point.x, point.y);
    active.zoom = Math.min(MAX_ZOOM, Math.max(1, next));
    resizeMedia();
    const imageRect = canvas.getBoundingClientRect();
    // Keep the part of the image between the fingers underneath their midpoint.
    viewport.scrollLeft += imageRect.left + anchor.x * imageRect.width - point.x;
    viewport.scrollTop += imageRect.top + anchor.y * imageRect.height - point.y;
    if (active.zoom === 1) viewport.scrollTop = viewport.scrollLeft = 0;
  }
  function showImage(index) {
    const source = active.images[index];
    if (!source || closing || index === active.index) return;
    const direction = Math.sign(index - (active.index ?? index));
    const media = document.createElement('img');
    active.index = index;
    active.source = source;
    active.media = media;
    active.zoom = 1;
    status.textContent = '';
    dialog.setAttribute('aria-label', source.alt);
    media.alt = source.alt;
    media.draggable = false;
    media.addEventListener('load', () => { if (active?.media === media) resizeMedia(); }, { once: true });
    media.addEventListener('error', () => {
      if (active?.media === media) status.textContent = 'Не удалось загрузить файл';
    }, { once: true });
    media.src = source.currentSrc || source.src;
    canvas.replaceChildren(media);
    viewport.scrollTop = viewport.scrollLeft = 0;
    resizeMedia();
    [...pages.children].forEach((button, i) => button.setAttribute('aria-current', String(i === index)));
    if (direction) {
      source.dispatchEvent(new CustomEvent('expert-slide-select', { bubbles: true }));
      if (!reducedMotion.matches) media.animate([
        { opacity: .4, transform: `translateX(${direction * 36}px)` },
        { opacity: 1, transform: 'none' }
      ], { duration: 240, easing: 'cubic-bezier(.22, 1, .36, 1)' });
    }
  }
  function resetPointers() { pointers.clear(); pinch = null; swipe = null; }
  function beginPinch() {
    const [a, b] = [...pointers.values()];
    if (!a || !b || !active) { pinch = null; return; }
    const x = (a.x + b.x) / 2;
    const y = (a.y + b.y) / 2;
    pinch = { distance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), zoom: active.zoom, anchor: anchorAt(x, y) };
  }
  viewport.addEventListener('pointerdown', event => {
    if (!active || (event.pointerType === 'mouse' && event.button !== 0)) return;
    event.preventDefault();
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    viewport.setPointerCapture(event.pointerId);
    // A pinch stays a pinch until every finger lifts, even if it ends at 100%.
    swipe = pointers.size === 1 && active.zoom === 1 && active.images.length > 1
      ? { x: event.clientX, y: event.clientY } : null;
    if (pointers.size === 2) beginPinch();
  });
  viewport.addEventListener('pointermove', event => {
    const previous = pointers.get(event.pointerId);
    if (!active || !previous) return;
    event.preventDefault();
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size >= 2 && pinch) {
      const [a, b] = [...pointers.values()];
      changeZoom(pinch.zoom * Math.hypot(a.x - b.x, a.y - b.y) / pinch.distance,
        { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, pinch.anchor);
    } else {
      viewport.scrollLeft -= event.clientX - previous.x;
      viewport.scrollTop -= event.clientY - previous.y;
    }
  });
  function releasePointer(event) {
    if (!pointers.delete(event.pointerId)) return;
    const start = swipe;
    swipe = null;
    beginPinch();
    if (!start || event.type !== 'pointerup' || active?.zoom !== 1) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.abs(dx) > 40 && Math.abs(dx) > 1.5 * Math.abs(dy)) {
      showImage(active.index + (dx < 0 ? 1 : -1));
    }
  }
  viewport.addEventListener('pointerup', releasePointer);
  viewport.addEventListener('pointercancel', releasePointer);
  viewport.addEventListener('lostpointercapture', releasePointer);

  function finishClose({ restoreScroll = true } = {}) {
    if (!active) return;
    const previous = active;
    active = null;
    closing = false;
    resetPointers();
    previous.owner?.removeEventListener('close', previous.onOwnerClose);
    if (dialog.open) dialog.close();
    canvas.replaceChildren();
    document.documentElement.classList.remove('case-media-is-open');
    if (restoreScroll) {
      for (const [element, top, left] of previous.scroll) {
        element.scrollTop = top;
        element.scrollLeft = left;
      }
      window.scrollTo({ left: previous.windowX, top: previous.windowY, behavior: 'instant' });
    }
    const focus = isVisible(previous.source) ? previous.source : previous.focus;
    if (focus?.isConnected && !focus.closest('dialog:not([open])')) focus.focus({ preventScroll: true });
  }
  function requestClose() {
    if (!active || closing) return;
    if (history.state?.caseMediaViewer === active.historyKey) {
      closing = true;
      history.back();
    } else finishClose();
  }
  function open(source) {
    if (!mobile.matches || active || !sources.includes(source) || !isVisible(source)) return;
    const carousel = source.closest('[data-expert-carousel]');
    const images = carousel ? sources.filter(image => image.closest('[data-expert-carousel]') === carousel) : [source];
    const scroll = [];
    for (let ancestor = source.parentElement; ancestor; ancestor = ancestor.parentElement) {
      if (ancestor.scrollTop || ancestor.scrollLeft) scroll.push([ancestor, ancestor.scrollTop, ancestor.scrollLeft]);
    }
    const state = {
      images, scroll, owner: source.closest('dialog'),
      focus: document.activeElement, windowX: window.scrollX, windowY: window.scrollY,
      historyKey: `media-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    };
    active = state;
    resetPointers();
    state.onOwnerClose = () => {
      if (active !== state) return;
      if (history.state?.caseMediaViewer === state.historyKey) {
        const nextState = { ...history.state };
        delete nextState.caseMediaViewer;
        history.replaceState(nextState, '', location.href);
      }
      finishClose({ restoreScroll: false });
    };
    state.owner?.addEventListener('close', state.onOwnerClose);
    hint.hidden = Boolean(carousel);
    pages.hidden = images.length < 2;
    pages.replaceChildren();
    if (!pages.hidden) images.forEach((image, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.setAttribute('aria-label', `Схема ${index + 1} из ${images.length}`);
      button.addEventListener('click', () => showImage(index));
      pages.append(button);
    });
    document.documentElement.classList.add('case-media-is-open');
    dialog.setAttribute('aria-label', source.alt);
    dialog.showModal();
    closeButton.focus({ preventScroll: true });
    showImage(images.indexOf(source));
    try { history.pushState({ ...(history.state || {}), caseMediaViewer: state.historyKey }, '', location.href); }
    catch { state.historyKey = null; }
  }

  document.addEventListener('pointerdown', event => {
    if (!mobile.matches || active) return;
    if (gesture && gesture.down) gesture.moved = true;
    else gesture = { source: resolveTarget(event), x: event.clientX, y: event.clientY, moved: false, down: true, at: performance.now(), scroll: window.scrollY };
  }, { capture: true, passive: true });
  document.addEventListener('pointermove', event => {
    if (gesture?.down && Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) > 10) gesture.moved = true;
  }, { capture: true, passive: true });
  document.addEventListener('pointerup', () => { if (gesture) gesture.down = false; }, { capture: true, passive: true });
  document.addEventListener('pointercancel', () => { if (gesture) { gesture.moved = true; gesture.down = false; } }, { capture: true, passive: true });
  document.addEventListener('click', event => {
    if (!mobile.matches || active || event.button > 0) return;
    const source = resolveTarget(event);
    if (!source) return;
    if (event.detail !== 0 && gesture && (gesture.moved || gesture.source !== source || Math.abs(window.scrollY - gesture.scroll) > 5 || performance.now() - gesture.at > 1200)) return;
    event.preventDefault();
    event.stopPropagation();
    open(source);
  }, true);
  document.addEventListener('keydown', event => {
    if (!mobile.matches || active || !['Enter', ' '].includes(event.key)) return;
    const source = sources.includes(event.target) ? event.target : null;
    if (!source) return;
    event.preventDefault();
    event.stopPropagation();
    open(source);
  }, true);
  dialog.addEventListener('cancel', event => { event.preventDefault(); event.stopPropagation(); requestClose(); });
  dialog.addEventListener('keydown', event => {
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); requestClose(); }
    if (active?.images.length > 1 && ['ArrowLeft', 'ArrowRight'].includes(event.key)) {
      event.preventDefault();
      showImage(active.index + (event.key === 'ArrowRight' ? 1 : -1));
    }
  });
  dialog.addEventListener('close', () => { if (active) finishClose(); });
  closeButton.addEventListener('click', requestClose);
  tools.addEventListener('click', event => {
    const action = event.target.closest('[data-media-zoom]')?.dataset.mediaZoom;
    if (action && active) changeZoom(action === 'fit' ? 1 : active.zoom * (action === 'in' ? 1.6 : 1 / 1.6));
  });
  window.addEventListener('popstate', () => { if (active && history.state?.caseMediaViewer !== active.historyKey) finishClose(); });
  window.addEventListener('resize', () => { resetPointers(); resizeMedia(); });
  mobile.addEventListener('change', refreshSources);
  refreshSources();
  mounted = { open, close: requestClose, refresh: refreshSources };
  return mounted;
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountCaseMediaViewer, { once: true });
else mountCaseMediaViewer();
