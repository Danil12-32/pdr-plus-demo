const story = document.querySelector('[data-repair]');
if (story) {
  const chapters = [...story.querySelectorAll('[data-stage]')];
  const shots = [...story.querySelectorAll('[data-frame]')];
  const label = story.querySelector('[data-film-label]');
  const motion = matchMedia('(min-width: 820px) and (prefers-reduced-motion: no-preference)');
  let frame = 0;

  const paint = () => {
    frame = 0;
    if (!motion.matches) {
      story.removeAttribute('data-js-motion');
      return;
    }
    if (!shots.every((image) => image.naturalWidth)) return;
    if (!story.hasAttribute('data-js-motion')) story.dataset.jsMotion = '';
    const center = window.innerHeight * .52;
    const chapter = chapters.reduce((closest, item) => {
      const current = item.getBoundingClientRect();
      const distance = Math.abs(current.top + current.height / 2 - center);
      return distance < closest.distance ? { item, distance } : closest;
    }, { item: chapters[0], distance: Infinity }).item;
    if (story.dataset.current !== chapter.dataset.stage) {
      story.dataset.current = chapter.dataset.stage;
      label.textContent = chapter.dataset.label;
    }
  };

  const update = () => {
    if (!frame) frame = requestAnimationFrame(paint);
  };
  shots.forEach((image) => image.addEventListener('load', update));
  addEventListener('scroll', update, { passive: true });
  addEventListener('resize', update);
  motion.addEventListener('change', update);
  update();
}

const comparison = document.querySelector('[data-compare]');
if (comparison) {
  const input = comparison.querySelector('input');
  const setSplit = () => {
    comparison.style.setProperty('--split', input.value + '%');
    input.setAttribute('aria-valuetext', input.value + '% изображения до ремонта');
  };
  input.addEventListener('input', setSplit);
  setSplit();
}

document.querySelectorAll('[data-contact]').forEach((link) => {
  link.addEventListener('click', (event) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.defaultPrevented) return;
    window.setTimeout(() => location.assign(new URL('thanks.html', document.baseURI)), 0);
  });
});
