/** Keep the case film quiet and only play it while the user is looking at it. */
export function mountExpertVideo(dialog) {
  const video = dialog.querySelector('[data-expert-video]');
  const button = dialog.querySelector('[data-expert-video-toggle]');
  if (!video || !button) return { open() {}, close() {} };
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let visible = false;
  let active = false;
  let userPaused = false;
  video.controls = false;
  button.hidden = false;

  function updateButton() {
    button.dataset.playing = String(!video.paused);
    button.setAttribute('aria-label', video.paused ? 'Воспроизвести видео прототипа' : 'Приостановить видео прототипа');
  }
  function sync() {
    if (active && visible && !document.hidden && video.dataset.mediaViewerActive !== 'true' && !reducedMotion.matches && !userPaused) {
      video.play().catch(updateButton);
    } else video.pause();
  }
  const observer = new IntersectionObserver(entries => {
    visible = entries[0].isIntersecting && entries[0].intersectionRatio >= 0.45;
    sync();
  }, { root: dialog, threshold: [0, 0.45] });
  video.addEventListener('play', updateButton);
  video.addEventListener('pause', updateButton);
  video.addEventListener('case-media-viewer-restore', event => {
    userPaused = event.detail.paused;
    updateButton();
  });
  video.addEventListener('error', () => { video.controls = true; button.hidden = true; });
  button.addEventListener('click', () => {
    userPaused = !video.paused;
    if (video.paused) video.play().catch(updateButton);
    else video.pause();
  });
  reducedMotion.addEventListener('change', sync);
  document.addEventListener('visibilitychange', sync);
  updateButton();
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
