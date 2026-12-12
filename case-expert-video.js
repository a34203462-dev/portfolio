/** Keep the case film quiet and only play it while the user is looking at it. */
export function mountExpertVideo(dialog) {
  const video = dialog.querySelector('[data-expert-video]');
  if (!video) return { open() {}, close() {} };
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let visible = false;
  let active = false;

  function configureInline() {
    video.controls = false;
    video.removeAttribute('controls');
    video.muted = true;
    video.defaultMuted = true;
    video.loop = true;
    video.playsInline = true;
    video.setAttribute('playsinline', '');
    video.setAttribute('webkit-playsinline', '');
    video.tabIndex = -1;
    video.disablePictureInPicture = true;
    video.disableRemotePlayback = true;
    video.setAttribute('controlslist', 'nodownload nofullscreen noremoteplayback noplaybackrate');
    video.setAttribute('x-webkit-airplay', 'deny');
  }
  function canPlay() {
    return active && visible && dialog.open && !dialog.classList.contains('is-closing') &&
      !document.hidden && video.dataset.mediaViewerActive !== 'true' && !reducedMotion.matches && !video.error;
  }
  function sync() {
    if (canPlay()) video.play().catch(() => {});
    else video.pause();
  }
  const observer = new IntersectionObserver(entries => {
    visible = entries[0].isIntersecting && entries[0].intersectionRatio >= 0.45;
    sync();
  }, { root: dialog, threshold: [0, 0.45] });
  // A pending play promise or viewer restore must not restart a hidden inline film.
  video.addEventListener('play', () => {
    if (!canPlay()) video.pause();
  });
  video.addEventListener('case-media-viewer-restore', () => {
    configureInline();
    sync();
  });
  video.addEventListener('error', () => {
    video.controls = false;
    video.pause();
  });
  reducedMotion.addEventListener('change', sync);
  document.addEventListener('visibilitychange', sync);
  configureInline();
  return {
    open() {
      if (active) return;
      active = true;
      visible = false;
      // Re-observing requests a fresh intersection after the dialog's scroll
      // reset; a stale position must not start an offscreen film on reopening.
      observer.observe(video);
      sync();
    },
    close() {
      active = false;
      visible = false;
      observer.disconnect();
      video.pause();
    }
  };
}
