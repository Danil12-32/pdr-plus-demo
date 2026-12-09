const intro = document.querySelector('[data-intro]');
if (intro) {
  const movie = intro.querySelector('video');
  const control = intro.querySelector('[data-intro-control]');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let request = 0;

  const finish = (revealBrand = false) => {
    request++;
    movie.pause();
    intro.dataset.introState = 'ready';
    intro.toggleAttribute('data-brand-visible', revealBrand);
    control.textContent = 'Смотреть вступление';
  };
  const play = async () => {
    const currentRequest = ++request;
    intro.dataset.introState = 'starting';
    intro.removeAttribute('data-brand-visible');
    control.textContent = 'Пропустить вступление';
    if (!movie.getAttribute('src')) movie.src = movie.dataset.filmSrc;
    if (movie.readyState > 0) movie.currentTime = 0;
    try {
      await movie.play();
    } catch {
      if (currentRequest === request) finish();
      return;
    }
    if (currentRequest !== request) movie.pause();
  };

  control.hidden = false;
  control.addEventListener('click', () => {
    if (intro.dataset.introState === 'playing' || intro.dataset.introState === 'starting') finish(true);
    else play();
  });
  movie.addEventListener('playing', () => {
    if (intro.dataset.introState === 'starting') intro.dataset.introState = 'playing';
  });
  movie.addEventListener('timeupdate', () => {
    if (intro.dataset.introState === 'playing' && movie.duration - movie.currentTime < 1.65) {
      intro.setAttribute('data-brand-visible', '');
    }
  });
  movie.addEventListener('ended', () => finish(true));
  movie.addEventListener('error', () => finish());
  still.addEventListener('change', () => { if (still.matches) finish(); });
  const visibility = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting && intro.dataset.introState === 'playing') finish();
  });
  visibility.observe(intro);
  if (!still.matches && !navigator.connection?.saveData && intro.getBoundingClientRect().bottom > 0) play();
}

const storyMotion = matchMedia('(min-width: 820px) and (prefers-reduced-motion: no-preference)');
for (const story of document.querySelectorAll('[data-repair]')) {
  const chapters = [...story.querySelectorAll('[data-stage]')];
  const shots = [...story.querySelectorAll('[data-frame]')];
  const label = story.querySelector('[data-film-label]');
  let frame = 0;

  const paint = () => {
    frame = 0;
    if (!storyMotion.matches) {
      story.removeAttribute('data-js-motion');
      return;
    }
    if (!shots.every((image) => image.naturalWidth)) return;
    if (!story.hasAttribute('data-js-motion')) story.dataset.jsMotion = '';
    const center = window.innerHeight * .52;
    const { item: chapter, bounds } = chapters.reduce((closest, item) => {
      const current = item.getBoundingClientRect();
      const distance = Math.abs(current.top + current.height / 2 - center);
      return distance < closest.distance ? { item, distance, bounds: current } : closest;
    }, { item: chapters[0], distance: Infinity, bounds: chapters[0].getBoundingClientRect() });
    if (story.dataset.current !== chapter.dataset.stage) {
      story.dataset.current = chapter.dataset.stage;
      label.textContent = chapter.dataset.label;
    }
    if (chapter.dataset.stage === 'depart') {
      const progress = Math.max(0, Math.min(1, (center - bounds.top) / bounds.height));
      story.style.setProperty('--exit-shift', (progress * -24) + '%');
      story.style.setProperty('--exit-opacity', 1 - progress * .72);
    }
  };

  const update = () => {
    if (!frame) frame = requestAnimationFrame(paint);
  };
  shots.forEach((image) => image.addEventListener('load', update));
  addEventListener('scroll', update, { passive: true });
  addEventListener('resize', update);
  storyMotion.addEventListener('change', update);
  update();
}

const comparison = document.querySelector('[data-comparison-set]');
if (comparison) {
  const input = comparison.querySelector('input');
  const before = comparison.querySelector('[data-before-image]');
  const after = comparison.querySelector('[data-after-image]');
  const caption = comparison.querySelector('[data-compare-caption]');
  const selection = comparison.querySelector('.comparison-switch');
  const buttons = [...selection.querySelectorAll('button')];
  let pending = 0;

  const setSplit = () => {
    input.parentElement.style.setProperty('--split', input.value + '%');
    input.setAttribute('aria-valuetext', input.value + '% изображения до ремонта');
  };
  input.addEventListener('input', setSplit);
  setSplit();
  selection.hidden = false;

  for (const button of buttons) {
    button.addEventListener('click', async () => {
      const version = ++pending;
      if (button.getAttribute('aria-pressed') === 'true') return;
      const sources = [button.dataset.before, button.dataset.after];
      try {
        await Promise.all(sources.map((source) => {
          const image = new Image();
          image.src = source;
          return image.decode();
        }));
      } catch {
        return;
      }
      if (version !== pending) return;
      [before.src, after.src] = sources;
      after.alt = button.dataset.alt;
      caption.textContent = button.dataset.caption;
      for (const option of buttons) option.setAttribute('aria-pressed', String(option === button));
    });
  }
}

const calculator = document.querySelector('[data-calculator]');
if (calculator) {
  const prices = new Map([...document.querySelectorAll('[data-service]')].map((row) => [row.dataset.service, Number(row.dataset.rate)]));
  const service = calculator.elements.service;
  const areas = calculator.elements.areas;
  const total = calculator.querySelector('output');
  const link = calculator.querySelector('[data-calc-link]');
  const destination = new URL(link.href);
  const number = new Intl.NumberFormat('ru-RU');
  const calculate = () => {
    const quantity = Number(areas.value);
    const price = prices.get(service.value) * quantity;
    if (!Number.isFinite(price)) return;
    const display = 'от ' + number.format(price) + ' ₽';
    total.value = display;
    const label = service.selectedOptions[0].textContent;
    destination.searchParams.set('text', 'Здравствуйте! Хочу оценить ремонт по фото.\nУслуга: ' + label + '.\nКоличество участков: ' + quantity + '.\nОриентир из демо-калькулятора: ' + display + '.');
    link.href = destination.href;
  };
  calculator.addEventListener('change', calculate);
  calculator.addEventListener('submit', (event) => event.preventDefault());
  calculate();
}

document.querySelectorAll('[data-contact]').forEach((link) => {
  link.addEventListener('click', (event) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.defaultPrevented) return;
    window.setTimeout(() => location.assign(new URL('thanks.html', document.baseURI)), 0);
  });
});
