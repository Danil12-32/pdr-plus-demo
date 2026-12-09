const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const motionSetting = document.querySelector('.motion-setting');
if (motionSetting) {
  let stopped = reduced.matches;
  const visible = new Set();
  const videos = [...document.querySelectorAll('.reel video')];
  function sync() {
    motionSetting.textContent = stopped ? 'Включить фоновые видео' : 'Остановить фоновые видео';
    for (const video of videos) {
      if (stopped || document.hidden || !visible.has(video)) { video.pause(); continue; }
      if (!video.src) video.src = video.dataset.filmSrc;
      video.muted = true;
      video.play().catch(() => { /* Keep the poster when autoplay is unavailable. */ });
    }
  }
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (entry.isIntersecting) visible.add(entry.target);
      else visible.delete(entry.target);
    }
    sync();
  });
  for (const video of videos) {
    video.autoplay = false;
    video.pause();
    observer.observe(video);
    video.closest('.reel').addEventListener('click', event => {
      if (event.target.closest('a,button,input,select') || getSelection()?.toString()) return;
      stopped = !video.paused;
      sync();
    });
  }
  motionSetting.hidden = false;
  motionSetting.onclick = () => { stopped = !stopped; sync(); };
  document.addEventListener('visibilitychange', sync);
  reduced.addEventListener('change', () => { stopped = reduced.matches; sync(); });
  sync();
}
const menu = document.querySelector('.compact-nav');
if (menu) {
  document.addEventListener('click', e => {
    if (!menu.contains(e.target) || e.target.closest('a')) menu.open = false;
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && menu.open) { menu.open = false; menu.querySelector('summary').focus(); }
  });
  menu.addEventListener('focusout', e => { if (e.relatedTarget && !menu.contains(e.relatedTarget)) menu.open = false; });
}

// A virtual inspection board. Reflected stripes bend only over the depressed metal.
const inspection = document.querySelector('.inspection');
if (inspection) {
  const lamp = inspection.querySelector('.lamp'), range = inspection.querySelector('input');
  const ctx = lamp.querySelector('canvas').getContext('2d');
  ctx.scale(2,2);
  function paint(value) {
    range.value = Math.round(value);
    ctx.clearRect(0,0,768,512);
    const fade = ctx.createLinearGradient(0,192,0,425);
    fade.addColorStop(0,'transparent'); fade.addColorStop(.24,'#fff6db'); fade.addColorStop(.72,'#fff5d9'); fade.addColorStop(1,'transparent');
    ctx.strokeStyle = fade;
    for (let n=-2;n<=2;n++) {
      const x=207+value*3.1+n*14;
      ctx.beginPath();
      for (let y=192;y<=425;y+=2) {
        const u=(x-358)/85, v=(y-302)/64;
        const bend=(u*70+12*v)*Math.exp(-1.5*(u*u+v*v));
        ctx.lineTo(x+(y-300)*.13+bend,y);
      }
      for (const [width,alpha] of [[13,.09],[5,.23],[2,.82]]) {
        ctx.globalAlpha=alpha; ctx.lineWidth=width; ctx.stroke();
      }
    }
  }
  let manual=false, queued=false;
  range.oninput=()=>{ manual=true; paint(+range.value); };
  function point(e) {
    const bounds=lamp.getBoundingClientRect();
    const scale=Math.max(bounds.width/768,bounds.height/512);
    const x=(e.clientX-bounds.left-bounds.width/2)/scale+384;
    manual=true; paint(Math.min(100,Math.max(0,(x-207)/3.1)));
  }
  lamp.onpointermove=point;
  lamp.onpointerdown=e=>{lamp.setPointerCapture(e.pointerId);point(e);};
  function update(){
    queued=false;
    const rect=inspection.getBoundingClientRect();
    if(rect.bottom<0 || rect.top>innerHeight){manual=false;return;}
    if(!manual) paint(reduced.matches?50:Math.min(96,Math.max(4,50-87*(rect.top+(rect.height-innerHeight)/2)/Math.max(innerHeight*.7,rect.height-innerHeight))));
  }
  paint(50); update();
  addEventListener('resize',update);
  addEventListener('scroll',()=>{if(!queued){queued=true;requestAnimationFrame(update);}},{passive:true});
}

// Simulate fine clear-coat scratches visible around the reflected inspection light.
// Both sides share the same photograph and optical centre.
function clearCoat(canvas) {
  const c=canvas.getContext('2d'); c.scale(2,2);
  let seed=73;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  c.save();
  c.beginPath(); c.ellipse(409,209,152,96,-.13,0,Math.PI*2); c.clip();
  const haze=c.createRadialGradient(409,198,5,409,198,105);
  haze.addColorStop(0,'rgba(255,251,240,.38)'); haze.addColorStop(.45,'rgba(238,237,230,.12)'); haze.addColorStop(1,'transparent');
  c.fillStyle=haze;c.fillRect(240,110,330,215);
  for(let i=0;i<4400;i++){
    const a=rand()*Math.PI*2,r=Math.sqrt(rand())*105, angle=a+Math.PI/2+(rand()-.5)*1.24;
    const x=409+Math.cos(a)*r+(rand()-.5)*22,y=198+Math.sin(a)*r*.82+(rand()-.5)*12;
    const len=2+rand()*20,dx=Math.cos(angle)*len,dy=Math.sin(angle)*len;
    c.lineWidth=.18+rand()*.45;
    c.strokeStyle='rgba(255,249,230,'+((1-r/108)**1.5*(.09+rand()*.68))+')';
    c.beginPath();c.moveTo(x-dx/2,y-dy/2);c.quadraticCurveTo(x+rand()-.5,y+rand()-.5,x+dx/2,y+dy/2);c.stroke();
  }
  c.restore();
}
const comparison = document.querySelector('[data-comparison-set]');
if (comparison) {
  const input = comparison.querySelector('input');
  const before = comparison.querySelector('[data-before-image]');
  const after = comparison.querySelector('[data-after-image]');
  const caption = comparison.querySelector('[data-compare-caption]');
  const selection = comparison.querySelector('.comparison-switch');
  const buttons = [...selection.querySelectorAll('button')];
  clearCoat(comparison.querySelector('.swirls'));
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
      comparison.classList.toggle('polishing', sources[0] === sources[1]);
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
  document.querySelectorAll('[data-pick]').forEach(link => link.onclick = () => {
    service.value = link.dataset.pick;
    calculate();
  });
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
