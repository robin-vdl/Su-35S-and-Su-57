import './model-viewer.min.js';
const Viewer = customElements.get('model-viewer');
Viewer.meshoptDecoderLocation = new URL('meshopt_decoder.js', import.meta.url).href;

const main = document.getElementById('main'), index = document.getElementById('index');

function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) k in n ? (n[k] = v) : n.setAttribute(k, v);
  n.append(...kids.filter(k => k != null));
  return n;
}
const url = p => p.split('/').map(encodeURIComponent).join('/');
const size = b => b >= 104858 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB';
const date = d => new Date(d + 'T12:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

// On <owner>.github.io/<repo>/ the repository address follows from the page address.
const gh = location.hostname.match(/^([^.]+)\.github\.io$/);
const seg = location.pathname.split('/').filter(s => s && !s.endsWith('.html'));
const repo = gh && `https://github.com/${gh[1]}/${seg[0] || location.hostname}`;
// Files in Git LFS aren't served by GitHub Pages, so those come from the repository itself.
const fileUrl = f => f.lfs && repo ? `${repo}/raw/HEAD/${url(f.path)}` : url(f.path);

function stage(m) {
  const box = el('div', { className: 'stage' });
  const v = el('model-viewer', {});
  const set = { src: url(m.preview.path), alt: `3D model of ${m.name}`, 'camera-controls': '', 'touch-action': 'pan-y',
    'shadow-intensity': '0.9', 'shadow-softness': '0.8', 'tone-mapping': 'neutral', 'environment-image': 'neutral', 'interaction-prompt': 'none' };
  for (const [k, x] of Object.entries(set)) v.setAttribute(k, x);
  if (m.view) v.setAttribute('camera-orbit', m.view);
  if (m.images[0]) v.setAttribute('poster', url(m.images[0].path));
  v.addEventListener('error', () => {
    if (!box.querySelector('.failed')) box.append(el('p', { className: 'failed' }, 'The 3D preview didn\u2019t load. Reload the page, or download the file below.'));
  });
  const view = el('div', { className: 'view' }, v);
  box.append(view);
  if (m.controls) box.append(controls(m, v));
  if (box.requestFullscreen) {
    const b = el('button', { type: 'button' }, 'Full screen');
    b.onclick = () => document.fullscreenElement ? document.exitFullscreen() : box.requestFullscreen();
    box.addEventListener('fullscreenchange', () => { b.textContent = document.fullscreenElement ? 'Exit full screen' : 'Full screen'; });
    view.append(b);
  }
  return box;
}

// Sliders that turn named parts of the model. model-viewer has no public way to move a part,
// so this uses its internal scene. The library is kept in assets/, so that can't change by itself.
function controls(m, v) {
  const sceneOf = () => v[Object.getOwnPropertySymbols(v).find(s => s.description === 'scene')];
  const parts = m.controls.map(c => ({ ...c, value: 0 }));
  let frame = 0;
  const apply = p => {
    p.input.value = p.value;
    const text = `${Math.round(p.value)}\u00b0`;
    p.out.textContent = text;
    p.input.setAttribute('aria-valuetext', text);
    if (!p.obj) return;
    p.obj.quaternion.copy(p.rest);
    p.obj['rotate' + p.axis.toUpperCase()](p.value * Math.PI / 180);
  };
  const draw = () => { const s = sceneOf(); if (s) { s.updateMatrixWorld(true); s.queueRender(); } };
  const moveTo = target => {
    cancelAnimationFrame(frame);
    const from = parts.map(p => p.value), to = parts.map(p => target[p.id] ?? 0);
    const ms = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 900, t0 = performance.now();
    const step = now => {
      const t = ms ? Math.min(1, Math.max(0, (now - t0) / ms)) : 1, k = t * t * (3 - 2 * t);
      parts.forEach((p, i) => { p.value = from[i] + (to[i] - from[i]) * k; apply(p); });
      draw();
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  };
  const rows = parts.map(p => {
    p.input = el('input', { type: 'range', min: p.min, max: p.max, step: 1, disabled: true });
    p.out = el('output', {});
    p.input.addEventListener('input', () => { cancelAnimationFrame(frame); p.value = +p.input.value; apply(p); draw(); });
    apply(p);
    return el('label', {}, el('span', {}, p.label), p.input, p.out);
  });
  const buttons = [{ label: 'Forward', at: {} }, ...(m.poses || [])].map(q => {
    const b = el('button', { type: 'button', disabled: true }, q.label);
    b.onclick = () => moveTo(q.at);
    return b;
  });
  v.addEventListener('load', () => {
    const scene = sceneOf();
    for (const p of parts) {
      p.obj = scene?.getObjectByName(p.node);
      if (!p.obj) { console.error('No part called', p.node); continue; }
      p.rest = p.obj.quaternion.clone();
      p.input.disabled = false;
      apply(p);
    }
    buttons.forEach(b => { b.disabled = !parts.every(p => p.obj); });
    draw();
  });
  return el('div', { className: 'controls', role: 'group', 'aria-label': 'Move the model' },
    el('div', { className: 'sliders' }, ...rows), el('div', { className: 'poses' }, ...buttons));
}
const source = s => /^https?:\/\/\S+$/.test(s) ? el('a', { href: s }, s) : s;
const list = (title, items, fn = x => x) => items?.length
  ? el('section', {}, el('h3', {}, title), el('ul', {}, ...items.map(i => el('li', {}, fn(i))))) : null;

function show(m, focus) {
  document.title = `${m.name}, 3D model`;
  const files = [...m.files, { ...m.preview, name: 'Light preview (.glb)' }];
  main.replaceChildren(...[
    stage(m),
    el('div', { className: 'about' },
      el('div', {}, el('h2', {}, m.name), el('p', {}, m.summary),
        el('p', { className: 'quiet' }, `Updated ${date(m.updated)}` + (m.made_with ? `, made with ${m.made_with}` : ''))),
      el('div', {}, el('h3', {}, 'Download'),
        el('ul', { className: 'files' }, ...files.map(f => el('li', {},
          el('a', { href: fileUrl(f), download: f.path.split('/').pop() }, el('span', {}, f.name), el('span', {}, size(f.bytes)))))),
        repo ? el('a', { href: `${repo}/commits/HEAD/${url(m.folder)}` }, 'Earlier versions on GitHub') : null)),
    m.images.length ? el('section', {}, el('h3', {}, 'Images'), el('div', { className: 'shots' },
      ...m.images.map((i, n) => el('a', { href: url(i.path) }, el('img', { src: url(i.path), alt: `${m.name}, image ${n + 1}`, loading: 'lazy' }))))) : null,
    m.videos.length ? el('section', {}, el('h3', {}, 'Videos'),
      ...m.videos.map(x => el('video', { src: url(x.path), controls: true, preload: 'metadata', playsInline: true, 'aria-label': x.name }))) : null,
    m.dimensions ? el('section', {}, el('h3', {}, 'Dimensions'),
      el('dl', {}, ...Object.entries(m.dimensions).flatMap(([k, x]) => [el('dt', {}, k), el('dd', {}, String(x))]))) : null,
    list('Estimated, not confirmed', m.estimates),
    list('Sources', m.sources, source),
  ].filter(Boolean));
  index.querySelectorAll('a').forEach(a => a.hash === '#' + m.id ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  if (focus) { scrollTo(0, matchMedia('(max-width:56rem)').matches ? main.offsetTop : 0); main.focus({ preventScroll: true }); }
}

try {
  const r = await fetch('catalog.json', { cache: 'no-cache' });
  if (!r.ok) throw new Error(r.status);
  const { aircraft, types, models } = await r.json();
  for (const [id, label] of Object.entries(aircraft)) {
    const own = models.filter(m => m.aircraft === id);
    if (own.length) index.append(el('h2', {}, label), el('ul', {}, ...own.map(m => el('li', {}, el('a', { href: '#' + m.id }, m.name, el('span', {}, types[m.type]))))));
  }
  const newest = [...models].sort((a, b) => b.updated.localeCompare(a.updated))[0];
  const route = focus => {
    const m = models.find(m => m.id === location.hash.slice(1)) || newest;
    if (m) show(m, focus);
    else main.replaceChildren(el('p', { className: 'empty' }, 'No models yet. The first one shows up here as soon as it\u2019s added.'));
  };
  addEventListener('hashchange', () => { if (location.hash !== '#main') route(true); });
  route(false);
} catch (e) {
  console.error(e);
  main.replaceChildren(el('p', { className: 'empty' }, 'The list of models didn\u2019t load. Reload the page to try again.'));
}
