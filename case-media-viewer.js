/** Mobile-only, dependency-free media viewer for case illustrations and video. */
const MOBILE_QUERY = '(max-width: 600px), (max-width: 1000px) and (hover: none) and (pointer: coarse)';
const MEDIA = '#expert-case .expert-case__body img[alt], #expert-case .expert-case__body video';
const WRAPPERS = '[data-expert-slide], .expert-hero-art__screen, .expert-alternatives__card, .expert-case__video';
let mounted;

export function mountCaseMediaViewer() {
  if (mounted) return mounted;
  const mobile = matchMedia(MOBILE_QUERY);
  const sources = [...document.querySelectorAll(MEDIA)].filter(media => {
    if (!media.matches('img, video') || media.closest('a, button, .case-rec, [data-media-viewer-ignore], .case-soft-scene')) return false;
    return media.tagName === 'VIDEO' || media.alt.trim() || media.hasAttribute('data-media-viewer');
  });
  const attributes = new Map();
  const dialog = document.createElement('dialog');
  dialog.className = 'case-media-viewer';
  dialog.setAttribute('aria-label', 'Просмотр изображения');
  dialog.innerHTML = `
    <button class="case-media-viewer__close" type="button" aria-label="Закрыть просмотр"><span aria-hidden="true">×</span></button>
    <p class="case-media-viewer__hint" hidden>Листай изображение пальцем</p>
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
  let active = null;
  let gesture = null;
  let closing = false;

  function isVisible(source) {
    return source.isConnected && !source.closest('[hidden], [aria-hidden="true"], dialog:not([open])') && source.getBoundingClientRect().width > 0;
  }
  function resolveTarget(event) {
    const target = event.target instanceof Element ? event.target : null;
    if (!target || target.closest('a, button, [data-media-viewer-ignore], .case-media-viewer')) return null;
    const direct = target.closest('img, video');
    if (sources.includes(direct) && isVisible(direct)) return direct;
    const wrapper = target.closest(WRAPPERS);
    if (!wrapper) return null;
    // Screens inside a phone can have pointer-events:none; masks can also sit
    // over a research image. Resolve their content without changing the markup.
    return [...wrapper.querySelectorAll('video, img')].find(media => sources.includes(media) && isVisible(media)) || null;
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
        source.setAttribute('aria-label', `${saved['aria-label'] || source.alt || 'Видео'}. Открыть на весь экран`);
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
    const media = active.media;
    const width = media.naturalWidth || active.source.naturalWidth || media.videoWidth || active.source.videoWidth || 1;
    const height = media.naturalHeight || active.source.naturalHeight || media.videoHeight || active.source.videoHeight || 1;
    const availableWidth = Math.max(1, viewport.clientWidth - 32);
    const availableHeight = Math.max(1, viewport.clientHeight - 32);
    // The source film is square with a portrait phone in its centre. Crop only
    // its side background in the viewer; never rotate the film or the screen.
    const displayWidth = active.video ? Math.min(width, height * 9 / 16) : width;
    const ratio = Math.min(availableWidth / displayWidth, availableHeight / height);
    canvas.style.width = `${displayWidth * ratio * active.zoom}px`;
    canvas.style.height = `${height * ratio * active.zoom}px`;
    fitButton.textContent = `${Math.round(active.zoom * 100)}%`;
    hint.hidden = active.video || active.zoom <= 1;
    tools.querySelector('[data-media-zoom="out"]').disabled = active.zoom <= 1;
    tools.querySelector('[data-media-zoom="in"]').disabled = active.zoom >= 4;
  }
  function changeZoom(next) {
    if (!active || active.video) return;
    const old = active.zoom;
    const newZoom = Math.min(4, Math.max(1, next));
    const x = (viewport.scrollLeft + viewport.clientWidth / 2) / old;
    const y = (viewport.scrollTop + viewport.clientHeight / 2) / old;
    active.zoom = newZoom;
    resizeMedia();
    viewport.scrollLeft = newZoom === 1 ? 0 : x * newZoom - viewport.clientWidth / 2;
    viewport.scrollTop = newZoom === 1 ? 0 : y * newZoom - viewport.clientHeight / 2;
  }
  function finishClose({ restoreScroll = true } = {}) {
    if (!active) return;
    const previous = active;
    active = null;
    closing = false;
    previous.owner?.removeEventListener('close', previous.onOwnerClose);
    if (previous.video) {
      const { source, media } = previous;
      const loaded = media.readyState >= 1;
      // The fullscreen film autoplays without controls; return to the source's
      // prior playing/paused state rather than implicitly changing that choice.
      const paused = !previous.wasPlaying;
      const currentTime = loaded ? media.currentTime : previous.sourceTime;
      media.pause();
      source.removeEventListener('play', previous.keepSourcePaused);
      delete source.dataset.mediaViewerActive;
      if (Number.isFinite(currentTime)) {
        try { source.currentTime = currentTime; } catch { /* Metadata may still be loading. */ }
      }
      source.muted = media.muted;
      source.volume = media.volume;
      source.playbackRate = media.playbackRate;
      source.dispatchEvent(new CustomEvent('case-media-viewer-restore', { detail: { paused } }));
      const owner = source.closest('dialog');
      if (!source.matches('[data-expert-video]')) {
        if (!paused && !document.hidden && (!owner || (owner.open && !owner.classList.contains('is-closing')))) source.play().catch(() => {});
        else source.pause();
      }
      media.removeAttribute('src');
      media.load();
    }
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
    if (!mobile.matches || active || !isVisible(source)) return;
    const isVideo = source.tagName === 'VIDEO';
    const media = document.createElement(isVideo ? 'video' : 'img');
    const researchImage = !isVideo && Boolean(source.closest('[data-expert-slide], .expert-media--research'));
    const initialZoom = isVideo ? 1 : Math.min(4, Math.max(1, Number(source.dataset.mediaViewerZoom) || (researchImage ? 3 : 1)));
    const scroll = [];
    for (let ancestor = source.parentElement; ancestor; ancestor = ancestor.parentElement) {
      if (ancestor.scrollTop || ancestor.scrollLeft) scroll.push([ancestor, ancestor.scrollTop, ancestor.scrollLeft]);
    }
    const state = {
      source, media, video: isVideo, zoom: initialZoom, scroll,
      owner: source.closest('dialog'),
      focus: document.activeElement, windowX: window.scrollX, windowY: window.scrollY,
      historyKey: `media-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    };
    active = state;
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
    status.textContent = '';
    tools.hidden = isVideo;
    dialog.classList.toggle('is-video', isVideo);
    dialog.setAttribute('aria-label', isVideo ? 'Просмотр видео' : (source.alt || 'Просмотр изображения'));
    if (isVideo) {
      const wasPlaying = !source.paused;
      const currentTime = source.currentTime;
      state.wasPlaying = wasPlaying;
      state.sourceTime = currentTime;
      source.dataset.mediaViewerActive = 'true';
      state.keepSourcePaused = () => source.pause();
      source.addEventListener('play', state.keepSourcePaused);
      source.pause();
      media.controls = false;
      media.playsInline = true;
      media.setAttribute('playsinline', '');
      media.setAttribute('webkit-playsinline', '');
      media.setAttribute('controlslist', 'nodownload nofullscreen noremoteplayback');
      media.disablePictureInPicture = true;
      media.disableRemotePlayback = true;
      media.muted = true;
      media.defaultMuted = true;
      media.volume = source.volume;
      media.loop = true;
      media.autoplay = true;
      media.playbackRate = source.playbackRate;
      media.preload = 'auto';
      media.poster = source.poster;
      media.src = source.currentSrc || source.getAttribute('src') || source.querySelector('source')?.src || '';
      media.addEventListener('loadedmetadata', () => {
        if (active !== state) return;
        if (Number.isFinite(currentTime)) {
          try { media.currentTime = currentTime; } catch { /* Playback is still available from the beginning. */ }
        }
        resizeMedia();
        if (!document.hidden) media.play().catch(() => {});
      }, { once: true });
    } else {
      media.alt = source.alt;
      media.draggable = false;
      media.src = source.currentSrc || source.src;
      media.addEventListener('load', resizeMedia, { once: true });
    }
    media.addEventListener('error', () => { if (active === state) status.textContent = 'Не удалось загрузить файл'; }, { once: true });
    canvas.replaceChildren(media);
    document.documentElement.classList.add('case-media-is-open');
    dialog.showModal();
    closeButton.focus({ preventScroll: true });
    viewport.scrollTop = viewport.scrollLeft = 0;
    resizeMedia();
    if (!isVideo && state.zoom > 1) {
      viewport.scrollLeft = Math.max(0, (viewport.scrollWidth - viewport.clientWidth) / 2);
    }
    if (isVideo) media.play().catch(() => {});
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
  });
  dialog.addEventListener('close', () => { if (active) finishClose(); });
  closeButton.addEventListener('click', requestClose);
  tools.addEventListener('click', event => {
    const action = event.target.closest('[data-media-zoom]')?.dataset.mediaZoom;
    if (action) changeZoom(action === 'fit' ? 1 : active.zoom * (action === 'in' ? 1.6 : 1 / 1.6));
  });
  window.addEventListener('popstate', () => { if (active && history.state?.caseMediaViewer !== active.historyKey) finishClose(); });
  window.addEventListener('resize', resizeMedia);
  document.addEventListener('visibilitychange', () => {
    if (!active?.video) return;
    if (document.hidden) active.media.pause();
    else active.media.play().catch(() => {});
  });
  mobile.addEventListener('change', refreshSources);
  refreshSources();
  mounted = { open, close: requestClose, refresh: refreshSources };
  return mounted;
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountCaseMediaViewer, { once: true });
else mountCaseMediaViewer();
