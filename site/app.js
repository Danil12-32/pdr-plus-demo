const hero = document.querySelector('.hero');
const motion = matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');

if (hero) {
  let frame = 0;
  const resetLight = () => {
    cancelAnimationFrame(frame);
    for (const property of ['--light-x', '--light-y', '--tilt-x', '--tilt-y', '--light-opacity', '--light-mix']) {
      hero.style.removeProperty(property);
    }
  };

  hero.addEventListener('pointermove', (event) => {
    if (!motion.matches) return;
    cancelAnimationFrame(frame);
    const bounds = hero.getBoundingClientRect();
    const x = (event.clientX - bounds.left) / bounds.width;
    const y = (event.clientY - bounds.top) / bounds.height;
    frame = requestAnimationFrame(() => {
      hero.style.setProperty('--light-x', (22 + x * 68) + '%');
      hero.style.setProperty('--light-y', (12 + y * 74) + '%');
      hero.style.setProperty('--light-mix', Math.round(8 + x * 68) + '%');
      hero.style.setProperty('--tilt-x', ((0.5 - y) * 5) + 'deg');
      hero.style.setProperty('--tilt-y', ((x - 0.5) * 7) + 'deg');
      hero.style.setProperty('--light-opacity', '.62');
    });
  });
  hero.addEventListener('pointerleave', resetLight);
  motion.addEventListener('change', resetLight);
}

const comparison = document.querySelector('[data-compare]');
if (comparison) {
  const input = comparison.querySelector('input');
  const panel = comparison.querySelector('img');
  const canvas = comparison.querySelector('canvas');
  const context = canvas.getContext('2d', { willReadFrequently: true });

  const setSplit = () => {
    comparison.style.setProperty('--split', input.value + '%');
    input.setAttribute('aria-valuetext', input.value + '% изображения до ремонта');
  };
  input.addEventListener('input', setSplit);
  setSplit();

  // Distort the reflection locally to illustrate what a shallow dent does to light.
  const drawDent = () => {
    if (!context || !panel.naturalWidth) return;
    const width = Math.min(1150, comparison.clientWidth);
    const height = Math.round(width * comparison.clientHeight / comparison.clientWidth);
    if (!width || !height || (canvas.width === width && canvas.height === height && canvas.dataset.drawn)) return;
    canvas.width = width;
    canvas.height = height;
    const scale = Math.max(width / panel.naturalWidth, height / panel.naturalHeight);
    const imageWidth = panel.naturalWidth * scale;
    const imageHeight = panel.naturalHeight * scale;
    context.drawImage(panel, (width - imageWidth) / 2, (height - imageHeight) / 2, imageWidth, imageHeight);
    const image = context.getImageData(0, 0, width, height);
    const source = image.data.slice();
    const centerX = width * .42;
    const centerY = height * .53;
    const radius = Math.max(12, Math.min(width * .15, height * .38));

    for (let y = Math.max(0, Math.floor(centerY - radius)); y < Math.min(height, centerY + radius); y++) {
      for (let x = Math.max(0, Math.floor(centerX - radius)); x < Math.min(width, centerX + radius); x++) {
        const dx = (x - centerX) / radius;
        const dy = (y - centerY) / radius;
        const distance = dx * dx + dy * dy;
        if (distance >= 1) continue;
        const falloff = (1 - distance) ** 2;
        const fromX = Math.max(0, Math.min(width - 1, Math.round(x + radius * dx * falloff * .43)));
        const fromY = Math.max(0, Math.min(height - 1, Math.round(y - radius * falloff * (.28 + dx * .17))));
        const from = (fromY * width + fromX) * 4;
        const to = (y * width + x) * 4;
        const shade = 1 - falloff * (.12 + dy * .29);
        for (let channel = 0; channel < 3; channel++) {
          image.data[to + channel] = Math.round(source[from + channel] * shade);
        }
      }
    }
    context.putImageData(image, 0, 0);
    canvas.dataset.drawn = 'true';
  };

  if (panel.complete) drawDent();
  else panel.addEventListener('load', drawDent, { once: true });
  const resize = new ResizeObserver(drawDent);
  resize.observe(comparison);
}

document.querySelectorAll('[data-contact]').forEach((link) => {
  link.addEventListener('click', (event) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.defaultPrevented) return;
    window.setTimeout(() => location.assign(new URL('thanks.html', document.baseURI)), 0);
  });
});
