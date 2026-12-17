/** Text entrances, scroll reveals, and continuous flower rotation. */
export function mountPageMotion() {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const symbols = [...document.querySelectorAll('.symbol')];
  const hero = document.querySelector('.hero__copy');
  const entrances = [];
  const activeBatches = new Set();
  const letterDuration = 850;
  const letterStagger = 24;
  let fontsReady = false;

  // Original text owns layout and accessibility; decorative letters only paint the intro.
  function letterRun(word, glyphClass) {
    const source = word.firstChild;
    if (source?.nodeType !== Node.TEXT_NODE) return null;
    let offset = 0;
    const glyphs = [...source.textContent].map(character => {
      const element = document.createElement('span');
      element.className = glyphClass;
      element.textContent = character;
      element.setAttribute('aria-hidden', 'true');
      const range = document.createRange();
      range.setStart(source, offset);
      offset += character.length;
      range.setEnd(source, offset);
      word.append(element);
      return { element, range };
    });
    return { word, glyphs };
  }
  function prepare(target, kind, runs) {
    if (!target || !runs.length) return;
    const entry = {
      target, kind, runs,
      glyphs: runs.flatMap(run => run.glyphs),
      preparingClass: kind === 'hero' ? 'is-entering' : 'is-text-entering',
      playingClass: kind === 'hero' ? 'is-animating' : 'is-text-animating',
      requested: kind !== 'heading', started: false, finished: reduced.matches,
    };
    target.classList.toggle(entry.preparingClass, !reduced.matches);
    entrances.push(entry);
  }
  if (hero) {
    hero.classList.toggle('is-entering', !reduced.matches);
    const runs = [...hero.querySelectorAll('.hero__word')].map(word => {
      const run = letterRun(word, 'hero__glyph');
      if (run) word.classList.add('is-lettered');
      return run;
    }).filter(Boolean);
    prepare(hero, 'hero', runs);
    hero.style.setProperty('--hero-intro-duration', `${letterDuration + Math.max(0, runs.flatMap(run => run.glyphs).length - 1) * letterStagger}ms`);
  }
  // Keep the original headings painted during touch scrolling.
  const headingTargets = matchMedia('(hover: hover) and (pointer: fine)').matches
    ? document.querySelectorAll('.about__heading h2, .footer__title')
    : [];
  for (const target of headingTargets) {
    target.classList.toggle('is-text-entering', !reduced.matches);
    const runs = [];
    // Individual words can wrap naturally. Keep spaces, explicit breaks, and images intact.
    for (const source of [...target.childNodes]) {
      if (source.nodeType !== Node.TEXT_NODE || !source.textContent.trim()) continue;
      const fragment = document.createDocumentFragment();
      const words = [];
      for (const text of source.textContent.split(/(\s+)/)) {
        if (!text) continue;
        if (!text.trim()) {
          fragment.append(document.createTextNode(text));
          continue;
        }
        const word = document.createElement('span');
        word.className = 'motion__text';
        word.textContent = text;
        fragment.append(word);
        words.push(word);
      }
      source.replaceWith(fragment);
      // Reparenting a fragment resets live Range boundaries. Measure only after
      // each word belongs to its final DOM parent.
      words.forEach(word => runs.push(letterRun(word, 'motion__glyph')));
    }
    prepare(target, 'heading', runs.filter(Boolean));
  }

  function alignText() {
    const heroRect = hero?.getBoundingClientRect();
    if (hero) hero.style.setProperty('--hero-gradient-width', `${hero.clientWidth}px`);
    for (const entry of entrances) {
      for (const { word, glyphs } of entry.runs) {
        const wordRect = word.getBoundingClientRect();
        const bleed = entry.kind === 'hero' ? parseFloat(getComputedStyle(word).paddingLeft) || 0 : 0;
        if (entry.kind === 'hero') word.style.setProperty('--hero-word-x', `${wordRect.left - heroRect.left}px`);
        for (const { element, range } of glyphs) {
          const rect = range.getBoundingClientRect();
          element.style.setProperty(entry.kind === 'hero' ? '--glyph-left' : '--motion-glyph-left', `${rect.left - wordRect.left}px`);
          if (entry.kind === 'hero') element.style.setProperty('--hero-word-x', `${rect.left - heroRect.left - bleed}px`);
        }
      }
    }
  }
  const textSize = new ResizeObserver(alignText);
  for (const entry of entrances) {
    textSize.observe(entry.target);
    entry.runs.forEach(({ word }) => textSize.observe(word));
  }
  alignText();

  function restoreText(entry) {
    entry.finished = true;
    entry.target.classList.remove(entry.preparingClass, entry.playingClass);
  }
  function finishBatch(batch) {
    if (!activeBatches.delete(batch)) return;
    batch.entries.forEach(restoreText);
    batch.animations.forEach(animation => animation.cancel());
  }
  function finishAllEntrances() {
    [...activeBatches].forEach(finishBatch);
    entrances.forEach(restoreText);
  }
  function playBatch(candidates) {
    if (!fontsReady || reduced.matches || document.hidden) return;
    const entries = candidates.filter(entry => entry.requested && !entry.started && !entry.finished);
    if (!entries.length) return;
    const batch = { entries, animations: [] };
    activeBatches.add(batch);
    for (const entry of entries) {
      entry.started = true;
      entry.target.classList.add(entry.playingClass);
      entry.glyphs.forEach(({ element }, index) => {
        const delay = index * letterStagger;
        batch.animations.push(element.animate([
          {
            offset: 0, opacity: 0,
            transform: 'translateY(16px) rotate(6deg) scaleY(.9)',
            filter: 'blur(2px)',
            easing: 'cubic-bezier(.16, 1, .3, 1)',
          },
          {
            offset: .6, opacity: 1,
            transform: 'translateY(-3.5px) rotate(-1.2deg) scaleY(1.025)',
            filter: 'blur(0px)',
            easing: 'cubic-bezier(.4, 0, .2, 1)',
          },
          { offset: 1, opacity: 1, transform: 'translateY(0px) rotate(0deg) scaleY(1)', filter: 'blur(0px)' },
        ], { duration: letterDuration, delay, fill: 'both' }));
      });
    }
    // Keep decorative letters painted until the whole heading settles.
    Promise.allSettled(batch.animations.map(animation => animation.finished)).then(() => finishBatch(batch));
  }
  function playPendingEntrances() {
    playBatch(entrances.filter(entry => entry.kind !== 'heading'));
    entrances.filter(entry => entry.kind === 'heading' && entry.requested).forEach(entry => playBatch([entry]));
  }
  document.fonts.ready.then(() => {
    alignText();
    fontsReady = true;
    playPendingEntrances();
  });
  let angle = 0;
  let speed = 0;
  let frame = 0;
  let previous = 0;

  function tick(now) {
    frame = 0;
    const dt = previous ? Math.min((now - previous) / 1000, .05) : 1 / 60;
    previous = now;
    speed += (60 - speed) * (1 - Math.exp(-dt / .55));
    angle = (angle + speed * dt) % 360;
    for (const symbol of symbols) symbol.style.setProperty('--symbol-angle', `${angle}deg`);

    if (!reduced.matches && !document.hidden) frame = requestAnimationFrame(tick);
    else previous = 0;
  }

  function start() {
    if (!frame && !reduced.matches && !document.hidden) frame = requestAnimationFrame(tick);
  }

  const liftTargets = [...document.querySelectorAll(
    '.site-header, .hero__portrait-row, .hero__contact, .case-card, .about__heading > .symbol, .about__tarot-copy, .tarot, .about__personal-copy, .photos, .footer__dog, .footer__links'
  )];
  const liftAnimations = new Map();
  let pageLiftStarted = reduced.matches;
  let pageLiftReady = false;
  function finishLift(element) {
    element.classList.remove('is-lifting');
    const animation = liftAnimations.get(element);
    liftAnimations.delete(element);
    animation?.cancel();
  }
  function startPageLift() {
    if (pageLiftStarted || !pageLiftReady || document.hidden) return;
    pageLiftStarted = true;
    if (reduced.matches) return;
    liftAnimations.forEach(animation => animation.play());
  }
  if (!reduced.matches) {
    // The old portfolio's photo starts hidden and rises into view. Use its
    // actual transform + opacity frames, rather than moving an already visible image.
    const distance = matchMedia('(max-width: 900px)').matches ? 20 : 28;
    for (const element of liftTargets) {
      element.classList.add('is-lifting');
      const base = element.matches('.site-header') ? 'translateX(-50%) ' : '';
      const animation = element.animate([
        { opacity: 0, transform: `${base}translateY(${distance}px)` },
        { opacity: 1, transform: `${base}translateY(0px)` },
      ], { duration: 650, easing: 'cubic-bezier(.22, 1, .36, 1)', fill: 'both' });
      animation.pause();
      liftAnimations.set(element, animation);
      animation.finished.then(() => finishLift(element), () => {});
      element.addEventListener('focusin', () => finishLift(element), { once: true });
    }
    const firstScreenImages = [...document.querySelectorAll('.site-header img, .hero__portrait-row img')];
    const assetsReady = Promise.allSettled([document.fonts.ready, ...firstScreenImages.map(image => image.decode())]);
    // A stalled decode must not leave the whole page hidden indefinitely.
    const startupLimit = new Promise(resolve => setTimeout(resolve, 600));
    Promise.race([assetsReady, startupLimit]).then(() => {
      requestAnimationFrame(() => requestAnimationFrame(() => {
        pageLiftReady = true;
        startPageLift();
      }));
    });
  }

  const headingEntries = entrances.filter(entry => entry.kind === 'heading');
  let headingObserver;
  function showHeading(entry) {
    entry.requested = true;
    headingObserver?.unobserve(entry.target);
    playBatch([entry]);
  }
  if (!reduced.matches && 'IntersectionObserver' in window) {
    headingObserver = new IntersectionObserver(entries => {
      for (const visible of entries) {
        if (visible.isIntersecting) showHeading(headingEntries.find(entry => entry.target === visible.target));
      }
    }, { threshold: .12, rootMargin: '0px 0px -40px 0px' });
    headingEntries.forEach(entry => headingObserver.observe(entry.target));
  } else if (!reduced.matches) headingEntries.forEach(showHeading);
  function stopMotion() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    previous = 0;
    speed = 0;
  }
  reduced.addEventListener('change', () => {
    if (reduced.matches) {
      stopMotion();
      finishAllEntrances();
      pageLiftStarted = true;
      liftTargets.forEach(finishLift);
      headingObserver?.disconnect();
    } else start();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      stopMotion();
      [...activeBatches].forEach(finishBatch);
      if (pageLiftStarted) liftAnimations.forEach(animation => animation.pause());
    } else {
      start();
      playPendingEntrances();
      if (pageLiftStarted) liftAnimations.forEach(animation => animation.play());
      else startPageLift();
    }
  });
  startPageLift();
  start();
}
