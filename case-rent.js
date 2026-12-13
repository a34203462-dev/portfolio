(() => {
  const panel = document.querySelector('.rent-case');
  if (!panel) return;
  const dialog = panel.closest('dialog');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const mobile = matchMedia('(max-width: 600px)');
  const galleries = new Map();

  function mountGallery(gallery) {
    const track = gallery.querySelector('.rent-track');
    const phones = [...track.querySelectorAll('.rent-phone')];
    const [prev, next] = gallery.querySelectorAll('button');
    const status = gallery.querySelector('[role="status"]');
    const disabledIcon = prev.firstElementChild.getAttribute('src');
    const activeIcon = next.firstElementChild.getAttribute('src');
    const limit = () => Math.max(0, track.scrollWidth - track.clientWidth);
    const step = () => phones[1].offsetLeft - phones[0].offsetLeft;
    let pointer, pending, stopTimer;
    let layoutWidth = 0, layoutLimit = 0, scale = 1, position = 0;

    function updateButton(button, disabled) {
      if (disabled === button.disabled) return;
      if (disabled && document.activeElement === button) track.focus({ preventScroll: true });
      button.disabled = disabled;
      button.firstElementChild.src = disabled ? disabledIcon : activeIcon;
    }

    function sync() {
      // Ignore the intermediate scroll event from a resize before the strip is rescaled.
      if (track.clientWidth !== layoutWidth || limit() !== layoutLimit) return;
      const x = track.scrollLeft;
      position = layoutLimit && x >= layoutLimit - 1 ? 'end' : x / scale;
      updateButton(prev, x < 1);
      updateButton(next, x >= limit() - 1);
      clearTimeout(stopTimer);
      stopTimer = setTimeout(() => {
        pending = null;
        const shown = phones.filter(p => p.offsetLeft >= track.scrollLeft - 1 &&
          p.offsetLeft + p.offsetWidth <= track.scrollLeft + track.clientWidth + 1);
        status.textContent = shown.map(p => p.querySelector('img').alt).join('. ');
      }, 120);
    }

    // One screen per press. Repeated presses can be queued during smooth scrolling.
    function move(direction) {
      const from = pending ?? track.scrollLeft;
      const stops = phones.map(p => p.offsetLeft - phones[0].offsetLeft)
        .filter(x => x < limit() - step() * 0.25);
      stops.push(limit());
      pending = direction > 0
        ? stops.find(x => x > from + 1) ?? limit()
        : stops.reverse().find(x => x < from - 1) ?? 0;
      track.scrollTo({ left: pending, behavior: reduced.matches ? 'instant' : 'smooth' });
    }
    prev.addEventListener('click', () => move(-1));
    next.addEventListener('click', () => move(1));
    gallery.addEventListener('keydown', e => {
      if (e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        move(e.key === 'ArrowLeft' ? -1 : 1);
      } else if (e.key === 'Home' || e.key === 'End') {
        e.preventDefault();
        pending = null;
        track.scrollLeft = e.key === 'Home' ? 0 : limit();
      }
    });
    track.addEventListener('scroll', sync, { passive: true });

    // Let the browser route vertical scrolling to the article and horizontal gestures to the strip.
    // Only mouse dragging needs custom handling.
    track.addEventListener('pointerdown', e => {
      if (e.pointerType !== 'mouse' || e.button !== 0 || !e.isPrimary) return;
      pending = null;
      pointer = { id: e.pointerId, x: e.clientX, start: track.scrollLeft };
      track.setPointerCapture(e.pointerId);
      track.classList.add('is-dragging');
    });
    track.addEventListener('pointermove', e => {
      if (pointer?.id === e.pointerId) track.scrollLeft = pointer.start + pointer.x - e.clientX;
    });
    track.addEventListener('lostpointercapture', () => {
      pointer = null;
      track.classList.remove('is-dragging');
    });

    return reset => {
      if (reset) position = 0;
      scale = mobile.matches ? Math.min(1, gallery.clientWidth / 366) : gallery.clientWidth / 664;
      gallery.style.setProperty('--unit', scale + 'px');
      gallery.style.setProperty('--media-scale', scale);
      pending = null;
      layoutWidth = track.clientWidth;
      layoutLimit = limit();
      track.scrollLeft = position === 'end' ? layoutLimit : position * scale;
      sync();
    };
  }

  panel.querySelectorAll('.rent-gallery').forEach(el => galleries.set(el, mountGallery(el)));

  // Browsers can defer slides outside a horizontal scrollport until the first swipe.
  // Warm each row as it approaches, including the screens clipped on the right.
  const upcoming = new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) continue;
      upcoming.unobserve(target);
      target.querySelectorAll('img[loading="lazy"]').forEach(image => {
        image.loading = 'eager';
      });
    }
  }, { root: dialog, rootMargin: '900px 0px' });
  galleries.forEach((_, gallery) => upcoming.observe(gallery));

  function sizeArtwork(reset = false) {
    if (!panel.clientWidth) return;
    panel.querySelectorAll('[data-rent-art]').forEach(art => {
      art.style.setProperty('--media-scale', art.clientWidth / 664);
    });
    galleries.forEach(layout => layout(reset));
  }
  new ResizeObserver(() => sizeArtwork()).observe(panel.querySelector('.expert-case__body'));
  mobile.addEventListener('change', () => sizeArtwork());
  if (!dialog) {
    sizeArtwork(true);
    return;
  }

  const trigger = document.querySelector('[data-open-rent]');
  const hash = '#case-rent';
  const originalTitle = document.title;
  let previousFocus, inBackdrop, closing = false, scrollPosition;
  const isBackdrop = target => target === dialog || target.classList.contains('expert-dialog__stage');
  function open() {
    if (dialog.open && !closing) return;
    closing = false;
    dialog.classList.remove('is-closing');
    if (!dialog.open) {
      previousFocus = document.activeElement;
      scrollPosition = window.scrollY;
      document.documentElement.classList.add('rent-is-open');
      dialog.showModal();
      dialog.scrollTop = 0;
      panel.querySelector('h1').focus({ preventScroll: true });
      document.title = 'Автоуплата налогов в Яндекс Аренде | Татьяна Андриянова';
      sizeArtwork(true);
    }
    panel.style.setProperty('--expert-motion-origin', dialog.scrollTop + 80 + 'px');
    panel.getBoundingClientRect();
    dialog.classList.add('is-visible');
  }
  async function close() {
    if (!dialog.open || closing) return;
    closing = true;
    dialog.classList.add('is-closing');
    panel.style.setProperty('--expert-motion-origin', dialog.scrollTop + 80 + 'px');
    dialog.classList.remove('is-visible');
    if (!reduced.matches) await Promise.allSettled(panel.getAnimations().map(anim => anim.finished));
    if (!closing) return;
    dialog.close();
    closing = false;
    document.documentElement.classList.remove('rent-is-open');
    document.title = originalTitle;
    window.scrollTo({ top: scrollPosition, behavior: 'instant' });
    previousFocus?.focus({ preventScroll: true });
  }
  function dismiss() {
    if (closing) return;
    if (history.state?.rentCase && location.hash === hash) history.back();
    else {
      if (location.hash === hash) history.replaceState(history.state, '', location.pathname + location.search);
      close();
    }
  }
  trigger.addEventListener('click', event => {
    if (event.button || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    event.preventDefault();
    if (location.hash !== hash) history.pushState({ ...history.state, rentCase: true }, '', hash);
    open();
  });
  dialog.addEventListener('cancel', e => { e.preventDefault(); dismiss(); });
  dialog.querySelector('[data-rent-close]').addEventListener('click', dismiss);
  dialog.addEventListener('pointerdown', e => { inBackdrop = isBackdrop(e.target); });
  dialog.addEventListener('click', e => {
    if (inBackdrop && isBackdrop(e.target)) dismiss();
    inBackdrop = false;
  });
  const syncRoute = () => location.hash === hash ? open() : close();
  ['hashchange', 'popstate', 'pageshow'].forEach(event => window.addEventListener(event, syncRoute));
  syncRoute();
})();
