import { mountExpertImageMotion } from './case-expert-images.js';
import { mountExpertVideo } from './case-expert-video.js?v=inline-film-3';

const caseDialog = document.querySelector('#expert-case');
const caseTrigger = document.querySelector('[data-open-expert]');
const caseHash = '#case-expert';

if (caseDialog && caseTrigger) {
  const imageMotion = mountExpertImageMotion(caseDialog);
  const caseVideo = mountExpertVideo(caseDialog);
  const note = caseDialog.querySelector('.expert-note');
  const term = note.querySelector('button');
  const definition = note.querySelector('[role="tooltip"]');
  const intro = note.closest('.expert-case__intro');
  const title = document.querySelector('#expert-case-title');
  let initialPageTitle;
  const media = [...caseDialog.querySelectorAll('[data-expert-media]')];
  const carousel = caseDialog.querySelector('[data-expert-carousel]');
  const slides = [...carousel.querySelectorAll('[data-expert-slide]')];
  const previous = carousel.querySelector('[data-expert-prev]');
  const next = carousel.querySelector('[data-expert-next]');
  const slideStatus = carousel.querySelector('[data-expert-slide-status]');
  const panel = caseDialog.querySelector('.expert-case');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let slideIndex = 0;
  let slideAnimations = [];
  let slideRun = 0;
  let motionVersion = 0;
  let closing = false;
  let historyCloseRequested = false;
  let returnFocus = caseTrigger;
  let savedScroll = 0;
  let backdropPointer = false;
  let touchStart = null;
  let definitionPinned = false;
  let hoverPoint = null;
  let hideDefinitionTimer;

  function positionDefinition() {
    if (definition.hidden) return;
    const origin = intro.getBoundingClientRect();
    const word = term.getBoundingClientRect();
    const card = definition.getBoundingClientRect();
    const frame = panel.getBoundingClientRect();
    const scale = origin.width / intro.offsetWidth;
    const leftEdge = Math.max(frame.left, 0) + 12;
    const rightEdge = Math.min(frame.right, caseDialog.clientWidth) - 12;
    const topEdge = Math.max(frame.top, 0) + 8;
    const bottomEdge = Math.min(frame.bottom, caseDialog.clientHeight) - 8;
    const wordCenter = word.left + word.width / 2;
    // At either end of the line, let the card extend toward the available space.
    const alignment = (wordCenter - leftEdge) / (rightEdge - leftEdge);
    const left = hoverPoint ? hoverPoint.x - card.width * alignment : wordCenter - card.width / 2;
    const below = hoverPoint ? hoverPoint.y + 14 : word.bottom + 8;
    const above = (hoverPoint ? hoverPoint.y - 14 : word.top - 8) - card.height;
    const top = below + card.height <= bottomEdge ? below : above;
    definition.style.left = `${(Math.max(leftEdge, Math.min(left, rightEdge - card.width)) - origin.left) / scale}px`;
    definition.style.top = `${(Math.max(topEdge, Math.min(top, bottomEdge - card.height)) - origin.top) / scale}px`;
  }

  function showDefinition(open) {
    clearTimeout(hideDefinitionTimer);
    definition.hidden = !open;
    term.setAttribute('aria-expanded', String(open));
    if (open) positionDefinition();
    else {
      definitionPinned = false;
      hoverPoint = null;
    }
  }

  term.addEventListener('pointerenter', event => {
    if (event.pointerType !== 'mouse' || definitionPinned) return;
    hoverPoint = { x: event.clientX, y: event.clientY };
    showDefinition(true);
  });
  term.addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse' || definition.hidden || definitionPinned) return;
    hoverPoint = { x: event.clientX, y: event.clientY };
    positionDefinition();
  });
  note.addEventListener('pointerenter', () => clearTimeout(hideDefinitionTimer));
  // Give the pointer time to cross the gap and rest on the explanation itself.
  note.addEventListener('pointerleave', event => {
    if (event.pointerType === 'mouse' && !definitionPinned && !term.matches(':focus-visible')) {
      hideDefinitionTimer = setTimeout(() => showDefinition(false), 180);
    }
  });
  term.addEventListener('focus', () => {
    if (term.matches(':focus-visible')) {
      hoverPoint = null;
      showDefinition(true);
    }
  });
  term.addEventListener('blur', () => showDefinition(false));
  term.addEventListener('click', () => {
    definitionPinned = !definitionPinned;
    showDefinition(definitionPinned);
  });
  caseDialog.addEventListener('pointerdown', event => {
    if (!definition.hidden && !note.contains(event.target)) showDefinition(false);
  });
  new ResizeObserver(positionDefinition).observe(intro);

  function sizeMedia() {
    media.forEach(element => {
      // Layout width stays stable while the panel itself scales into view.
      const width = element.clientWidth;
      if (width > 0) element.style.setProperty('--media-scale', width / 664);
    });
  }

  const resizeObserver = new ResizeObserver(sizeMedia);
  media.forEach(element => resizeObserver.observe(element));

  function settleSlides() {
    slideRun += 1;
    slideAnimations.forEach(animation => animation.cancel());
    slideAnimations = [];
    slides.forEach((slide, i) => {
      slide.hidden = i !== slideIndex;
      slide.setAttribute('aria-hidden', String(i !== slideIndex));
    });
  }

  function showSlide(index, animate = true) {
    const targetIndex = Math.max(0, Math.min(slides.length - 1, index));
    const outgoing = slides[slideIndex];
    const incoming = slides[targetIndex];
    const direction = targetIndex > slideIndex ? 1 : -1;
    const shouldAnimate = animate && targetIndex !== slideIndex && caseDialog.open && !reducedMotion.matches;
    // Sample before cancellation so fast direction changes remain continuous.
    const currentVisual = slide => slide.hidden ? null : {
      opacity: getComputedStyle(slide).opacity,
      transform: getComputedStyle(slide).transform
    };
    const incomingStart = shouldAnimate ? currentVisual(incoming) : null;
    const outgoingStart = shouldAnimate ? currentVisual(outgoing) : null;
    slideIndex = targetIndex;
    settleSlides();
    if (shouldAnimate) {
      const run = slideRun;
      outgoing.hidden = false;
      slideAnimations = [
        outgoing.animate([
          outgoingStart || { opacity: 1, transform: 'none' },
          { opacity: 0, transform: `translateX(${-direction * 18}px)` }
        ], { duration: 240, easing: 'ease-out', fill: 'both' }),
        incoming.animate([
          incomingStart || { opacity: 0, transform: `translateX(${direction * 24}px)` },
          { opacity: 1, transform: 'none' }
        ], { duration: 320, easing: 'cubic-bezier(.22, 1, .36, 1)', fill: 'both' })
      ];
      Promise.allSettled(slideAnimations.map(animation => animation.finished)).then(() => {
        if (run === slideRun) settleSlides();
      });
    }
    if ((slideIndex === 0 && document.activeElement === previous) ||
        (slideIndex === slides.length - 1 && document.activeElement === next)) {
      carousel.focus({ preventScroll: true });
    }
    previous.disabled = slideIndex === 0;
    next.disabled = slideIndex === slides.length - 1;
    const previousIcon = previous.querySelector('img');
    const nextIcon = next.querySelector('img');
    previousIcon.src = previous.disabled ? 'assets/1eb8b42112bf9dd2.svg' : 'assets/eec687fbd6d2961e.svg';
    previousIcon.style.transform = previous.disabled ? '' : 'rotate(180deg)';
    nextIcon.src = next.disabled ? 'assets/1eb8b42112bf9dd2.svg' : 'assets/eec687fbd6d2961e.svg';
    nextIcon.style.transform = next.disabled ? 'rotate(180deg)' : '';
    slideStatus.textContent = `Карточка ${slideIndex + 1} из\u00a0${slides.length}`;
    carousel.dataset.slideIndex = String(slideIndex);
    sizeMedia();
  }

  previous.addEventListener('click', () => showSlide(slideIndex - 1));
  next.addEventListener('click', () => showSlide(slideIndex + 1));
  // Keep the case on the image chosen in the full-screen viewer.
  carousel.addEventListener('expert-slide-select', event => {
    const index = slides.indexOf(event.target.closest('[data-expert-slide]'));
    if (index >= 0) showSlide(index, false);
  });
  carousel.addEventListener('keydown', event => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    showSlide(slideIndex + (event.key === 'ArrowRight' ? 1 : -1));
  });
  carousel.addEventListener('touchstart', event => {
    if (event.touches.length !== 1) return;
    touchStart = { x: event.touches[0].clientX, y: event.touches[0].clientY };
  }, { passive: true });
  carousel.addEventListener('touchend', event => {
    if (!touchStart || !event.changedTouches.length) return;
    const dx = event.changedTouches[0].clientX - touchStart.x;
    const dy = event.changedTouches[0].clientY - touchStart.y;
    touchStart = null;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      showSlide(slideIndex + (dx < 0 ? 1 : -1));
    }
  }, { passive: true });
  carousel.addEventListener('touchcancel', () => { touchStart = null; });

  function openCase() {
    historyCloseRequested = false;
    if (caseDialog.open) {
      if (closing) {
        motionVersion += 1;
        closing = false;
        caseDialog.classList.remove('is-closing');
        caseDialog.classList.add('is-visible');
        imageMotion.open({ restart: false });
        caseVideo.open();
      }
      return;
    }
    motionVersion += 1;
    closing = false;
    returnFocus = document.activeElement instanceof HTMLElement && document.activeElement !== document.body
      ? document.activeElement : caseTrigger;
    savedScroll = window.scrollY;
    initialPageTitle = document.title;
    document.documentElement.classList.add('expert-is-open');
    // Hidden slides must load before the carousel entrance waits for image.decode().
    carousel.querySelectorAll('img[loading="lazy"]').forEach(image => {
      image.loading = 'eager';
    });
    const video = caseDialog.querySelector('video[data-poster]');
    if (video && !video.poster) video.poster = video.dataset.poster;
    caseDialog.classList.remove('is-visible', 'is-closing');
    panel.style.setProperty('--expert-motion-origin', '80px');
    caseDialog.showModal();
    caseDialog.scrollTop = 0;
    title.tabIndex = -1;
    title.focus({ preventScroll: true });
    document.title = 'Кейс Татьяны Андрияновой «Помощь эксперта»';
    showSlide(0, false);
    sizeMedia();
    imageMotion.open();
    caseVideo.open();
    // Establish the starting style before transitioning into the top layer.
    panel.getBoundingClientRect();
    getComputedStyle(caseDialog, '::backdrop').backgroundColor;
    caseDialog.classList.add('is-visible');
  }

  async function closeCase() {
    historyCloseRequested = false;
    if (!caseDialog.open || closing) return;
    closing = true;
    showDefinition(false);
    imageMotion.close();
    caseVideo.close();
    const version = ++motionVersion;
    settleSlides();
    panel.style.setProperty('--expert-motion-origin', `${caseDialog.scrollTop + 80}px`);
    caseDialog.classList.add('is-closing');
    caseDialog.classList.remove('is-visible');
    if (!reducedMotion.matches) {
      await Promise.allSettled(caseDialog.getAnimations({ subtree: true }).map(animation => animation.finished));
    }
    // Forward navigation can reopen the case before its exit has finished.
    if (version !== motionVersion || !closing) return;
    caseDialog.close();
    closing = false;
    caseDialog.classList.remove('is-closing');
    document.documentElement.classList.remove('expert-is-open');
    document.title = initialPageTitle;
    window.scrollTo({ top: savedScroll, behavior: 'instant' });
    returnFocus?.focus({ preventScroll: true });
  }

  function syncRoute() {
    if (window.location.hash === caseHash) openCase();
    else closeCase();
  }

  function requestClose() {
    if (closing || historyCloseRequested) return;
    if (window.location.hash === caseHash) {
      if (history.state?.portfolioExpertCase) {
        historyCloseRequested = true;
        history.back();
      } else {
        // A directly shared case URL has no portfolio entry to go back to.
        history.replaceState(history.state, '', window.location.pathname + window.location.search);
        closeCase();
      }
    } else closeCase();
  }

  caseTrigger.addEventListener('click', event => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (window.location.hash !== caseHash) {
      history.pushState({ ...history.state, portfolioExpertCase: true }, '', caseHash);
    }
    openCase();
  });
  caseDialog.querySelectorAll('[data-expert-close]').forEach(button => button.addEventListener('click', requestClose));
  caseDialog.addEventListener('cancel', event => {
    event.preventDefault();
    if (definition.hidden) requestClose();
    else showDefinition(false);
  });
  function isBackdrop(target) {
    return target === caseDialog || target.classList?.contains('expert-dialog__stage');
  }
  caseDialog.addEventListener('pointerdown', event => { backdropPointer = isBackdrop(event.target); });
  caseDialog.addEventListener('click', event => {
    if (backdropPointer && isBackdrop(event.target)) requestClose();
    backdropPointer = false;
  });
  window.addEventListener('popstate', syncRoute);
  window.addEventListener('hashchange', syncRoute);
  window.addEventListener('pageshow', syncRoute);
  syncRoute();
}
