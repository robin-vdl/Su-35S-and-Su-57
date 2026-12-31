import './model-viewer.min.js';
const Viewer = customElements.get('model-viewer');
// Keep only the model on screen in memory. The default of five is too much for phones.
Viewer.modelCacheSize = 0;
Viewer.meshoptDecoderLocation = new URL('meshopt_decoder.js', import.meta.url).href;

const main = document.getElementById('main'), index = document.getElementById('index');

function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) k in n ? (n[k] = v) : n.setAttribute(k, v);
  n.append(...kids.filter(k => k != null));
  return n;
}
const url = p => p.split('/').map(encodeURIComponent).join('/');
// The version is a fingerprint of the file, so a changed file is never taken from an old cache.
const live = f => url(f.path) + (f.v ? `?v=${f.v}` : '');
const size = b => b >= 104858 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB';
const kind = f => '.' + f.path.split('.').pop().toLowerCase();

// On <owner>.github.io/<repo>/ the repository address follows from the page address.
const gh = location.hostname.match(/^([^.]+)\.github\.io$/);
const seg = location.pathname.split('/').filter(s => s && !s.endsWith('.html'));
const repo = gh && `https://github.com/${gh[1]}/${seg[0] || location.hostname}`;
// Files in Git LFS aren't served by GitHub Pages, so those come from the repository itself.
const fileUrl = f => f.lfs && repo ? `${repo}/raw/HEAD/${url(f.path)}` : live(f);

function stage(m) {
  const box = el('div', { className: 'stage' });
  const v = el('model-viewer', {});
  const set = { src: live(m.preview), alt: `3D model of ${m.name}`, 'camera-controls': '', 'touch-action': 'pan-y',
    'shadow-intensity': '0.9', 'shadow-softness': '0.8', 'tone-mapping': 'neutral', 'environment-image': 'neutral', 'interaction-prompt': 'none' };
  for (const [k, x] of Object.entries(set)) v.setAttribute(k, x);
  if (m.view) v.setAttribute('camera-orbit', m.view);
  if (m.images[0]) v.setAttribute('poster', live(m.images[0]));
  v.addEventListener('error', () => {
    if (!box.querySelector('.failed')) box.append(el('p', { className: 'failed' }, 'Didn\u2019t load. Reload the page.'));
  });
  box.append(v, controls(m, v, box));
  return box;
}

// Sliders and buttons, as listed in the model's model.json.
// model-viewer has no public way to move or hide one part, so this uses its internal scene.
// The library is kept in assets/, so that can't change by itself.
const sceneOf = v => v[Object.getOwnPropertySymbols(v).find(s => s.description === 'scene')];

function controls(m, v, box) {
  const spinners = (m.controls || []).filter(c => c.speeds).map(c => ({ ...c, value: 0, rate: 0, goal: 0 }));
  const parts = (m.controls || []).filter(c => !c.speeds).map(c => c.animation
    ? { ...c, min: 0, max: 100, unit: '%', rest: c.rest ?? 0, value: c.rest ?? 0 }
    : { ...c, unit: '\u00b0', rest: 0, value: 0 });
  let frame = 0;
  let shade = 0;
  const draw = () => {
    const s = sceneOf(v);
    if (!s) return;
    s.updateMatrixWorld(true);
    s.queueRender();
    // Redraw the shadow once the part has stopped, which is lighter on phones than every frame.
    clearTimeout(shade);
    shade = setTimeout(() => { s.queueShadowRender(); s.queueRender(); }, 120);
  };
  const apply = p => {
    if (p.button) { p.set?.(p.value); return; }
    p.input.value = p.value;
    const text = Math.round(p.value) + p.unit;
    p.out.textContent = text;
    p.input.setAttribute('aria-valuetext', text);
    p.set?.(p.value);
  };
  // Turn one named part around its own axis.
  const turner = (scene, p) => {
    const o = scene.getObjectByName(p.node);
    if (!o) return null;
    const start = o.quaternion.clone(), turn = 'rotate' + p.axis.toUpperCase();
    return x => { o.quaternion.copy(start); o[turn](x * Math.PI / 180); };
  };
  // Hold an animation from the file at a chosen point, so several can be set independently.
  const holder = (scene, p) => {
    const clip = scene.animations.find(c => c.name === p.animation);
    if (!clip) return null;
    const tracks = clip.tracks.map(t => {
      const dot = t.name.lastIndexOf('.');
      const id = t.name.slice(0, dot);
      return { o: scene.getObjectByName(id) || scene.getObjectByProperty('uuid', id), prop: t.name.slice(dot + 1), at: t.createInterpolant() };
    }).filter(t => t.o);
    const [a, b] = p.span || [0, 100];
    return x => {
      const time = clip.duration * (a + (b - a) * (p.reverse ? 100 - x : x) / 100) / 100;
      for (const t of tracks) {
        const value = t.at.evaluate(time), into = t.o[t.prop];
        if (into?.fromArray) into.fromArray(value);
        else if (into) for (let i = 0; i < value.length; i++) into[i] = value[i]; // shape keys
      }
    };
  };
  const moveTo = target => {
    cancelAnimationFrame(frame);
    const from = parts.map(p => p.value), to = parts.map(p => target[p.id] ?? p.rest);
    const ms = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1100, t0 = performance.now();
    const step = now => {
      const t = ms ? Math.min(1, Math.max(0, (now - t0) / ms)) : 1, k = t * t * (3 - 2 * t);
      parts.forEach((p, i) => { p.value = from[i] + (to[i] - from[i]) * k; apply(p); });
      draw();
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  };

  // Keep a part turning at a chosen speed, in turns per second. "ramp" is the time from standstill to
  // the highest speed, in seconds. The angle follows the clock, so the speed is right at any frame rate.
  let spinning = 0, last = 0;
  const spin = now => {
    spinning = 0;
    if (!v.isConnected) return;
    const dt = Math.max(0, (now - last) / 1000);
    last = now;
    for (const p of spinners) {
      const most = Math.max(...p.speeds.map(q => Math.abs(q.rate))), change = p.ramp ? most / p.ramp * dt : Infinity;
      const before = p.rate;
      p.rate += Math.max(-change, Math.min(change, p.goal - p.rate));
      p.value = (p.value + (before + p.rate) / 2 * 360 * dt) % 360;
      p.set?.(p.value);
    }
    draw();
    if (spinners.some(p => p.rate || p.goal)) spinning = requestAnimationFrame(spin);
  };

  const all = [];
  const button = (label, onclick) => {
    const b = el('button', { type: 'button', disabled: true, onclick }, label);
    all.push(b);
    return b;
  };
  const row = (label, ...buttons) => el('div', { className: 'row', role: 'group', 'aria-label': label }, ...buttons);
  const resets = [];

  const sliders = parts.map(p => {
    if (p.button) return null;
    p.input = el('input', { type: 'range', min: p.min, max: p.max, step: 1, disabled: true });
    p.out = el('output', {});
    p.input.addEventListener('input', () => { cancelAnimationFrame(frame); p.value = +p.input.value; apply(p); draw(); });
    apply(p);
    return el('label', {}, el('span', {}, p.label), p.input, p.out);
  });
  const rows = [];
  // A control with "button" swings between its two ends with one press instead of a slider.
  const swings = parts.filter(p => p.button);
  for (const p of swings) {
    const away = Math.abs(p.max) > Math.abs(p.min) ? p.max : p.min;
    const b = button(p.button, () => {
      const on = b.getAttribute('aria-pressed') !== 'true';
      b.setAttribute('aria-pressed', on);
      moveTo({ ...Object.fromEntries(parts.map(x => [x.id, x.value])), [p.id]: on ? away : p.rest });
    });
    b.setAttribute('aria-pressed', 'false');
    resets.push(() => b.setAttribute('aria-pressed', 'false'));
    rows.push(row(p.label, b));
  }
  for (const p of spinners) {
    const bs = [{ label: 'Stop', rate: 0 }, ...p.speeds].map(q => {
      const b = button(q.label, () => {
        p.goal = q.rate;
        bs.forEach(x => x.setAttribute('aria-pressed', x === b));
        if (!spinning) { last = performance.now(); spinning = requestAnimationFrame(spin); }
      });
      b.setAttribute('aria-pressed', q.rate === 0);
      return b;
    });
    resets.push(() => { bs[0].click(); p.rate = p.value = 0; p.set?.(0); });
    rows.push(row(p.label, ...bs));
  }
  if (m.paints) {
    const bs = m.paints.map((q, i) => {
      const b = button(q.label, () => {
        v.variantName = q.variant;
        bs.forEach(x => x.setAttribute('aria-pressed', x === b));
      });
      b.setAttribute('aria-pressed', i === 0);
      return b;
    });
    resets.push(() => bs[0].click());
    rows.push(row('Paint', ...bs));
  }
  const look = q => {
    // A close-up looks at one spot and may come nearer than the whole model would allow.
    v.minCameraOrbit = q.target ? 'auto auto 0.2m' : 'auto auto auto';
    v.cameraTarget = q.target || 'auto auto auto';
    v.fieldOfView = 'auto';
    v.cameraOrbit = q.orbit;
  };
  resets.push(() => look({ orbit: m.view || 'auto auto auto' }));
  if (m.views) rows.push(row('View', ...m.views.map(q => button(q.label, () => look(q)))));
  const general = (m.switches || []).map(q => {
    const b = button(q.label, () => {
      const on = b.getAttribute('aria-pressed') !== 'true', o = sceneOf(v).getObjectByName(q.node);
      if (!o) return;
      o.visible = on;
      b.setAttribute('aria-pressed', on);
      draw();
    });
    b.setAttribute('aria-pressed', 'true');
    resets.push(() => { if (b.getAttribute('aria-pressed') !== 'true') b.click(); });
    return b;
  });
  general.push(button('Reset', () => { resets.forEach(f => f()); moveTo({}); }));
  if (box.requestFullscreen) {
    const b = el('button', { type: 'button' }, 'Full screen');
    b.onclick = () => document.fullscreenElement ? document.exitFullscreen() : box.requestFullscreen();
    box.addEventListener('fullscreenchange', () => { b.textContent = document.fullscreenElement ? 'Exit' : 'Full screen'; });
    general.push(b);
  }
  rows.push(row('Viewer', ...general));

  v.addEventListener('load', () => {
    const scene = sceneOf(v);
    for (const p of parts) {
      p.set = p.animation ? holder(scene, p) : turner(scene, p);
      if (!p.set) { console.error('Not in this model:', p.node || p.animation); continue; }
      if (p.input) p.input.disabled = false;
      apply(p);
    }
    for (const p of spinners) {
      p.set = turner(scene, p);
      if (!p.set) console.error('Not in this model:', p.node);
    }
    all.forEach(b => { b.disabled = false; });
    draw();
  }, { once: true });
  return el('div', { className: 'controls' }, ...sliders.filter(Boolean), ...rows);
}
const source = s => /^https?:\/\/\S+$/.test(s) ? el('a', { href: s }, s) : s;
const part = (title, body) => [el('h3', {}, title), body];
const list = (items, fn = x => x) => el('ul', {}, ...items.map(i => el('li', {}, fn(i))));

function show(m, focus) {
  document.title = `${m.name}, 3D model`;
  main.querySelector('model-viewer')?.removeAttribute('src'); // frees the previous model right away
  // Two files of the same kind need their names to tell them apart.
  const files = [...m.files, m.preview], name = f => files.filter(x => kind(x) === kind(f)).length > 1 ? f.name : kind(f);
  main.replaceChildren(...[
    stage(m),
    el('h2', {}, m.name),
    el('p', {}, m.summary),
    el('p', { className: 'row' }, ...files.map(f => el('a', { className: 'button', href: fileUrl(f), download: f.path.split('/').pop() },
      `Download ${name(f)} (${size(f.bytes)})`))),
    m.images.length ? el('div', { className: 'shots' },
      ...m.images.map((i, n) => el('a', { href: live(i) }, el('img', { src: live(i), alt: `${m.name}, image ${n + 1}`, loading: 'lazy' })))) : null,
    ...m.videos.map(x => el('video', { src: live(x), controls: true, preload: 'metadata', playsInline: true, 'aria-label': x.name })),
    m.dimensions || m.estimates || m.sources ? el('details', {}, el('summary', {}, 'Details'),
      ...(m.dimensions ? part('Dimensions', el('dl', {}, ...Object.entries(m.dimensions).flatMap(([k, x]) => [el('dt', {}, k), el('dd', {}, String(x))]))) : []),
      ...(m.estimates ? part('Notes', list(m.estimates)) : []),
      ...(m.sources ? part('Sources', list(m.sources, source)) : [])) : null,
  ].filter(Boolean));
  index.querySelectorAll('a').forEach(a => a.hash === '#' + m.id ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  if (focus) { scrollTo(0, 0); main.focus({ preventScroll: true }); }
}

try {
  const r = await fetch('catalog.json', { cache: 'no-cache' });
  if (!r.ok) throw new Error(r.status);
  const { aircraft, models } = await r.json();
  for (const [id, label] of Object.entries(aircraft)) {
    const own = models.filter(m => m.aircraft === id);
    if (own.length) index.append(el('p', {}, label + ':', ...own.map(m => el('a', { href: '#' + m.id }, m.name))));
  }
  const newest = [...models].sort((a, b) => b.updated.localeCompare(a.updated))[0];
  const route = focus => {
    const m = models.find(m => m.id === location.hash.slice(1)) || newest;
    if (m) show(m, focus);
    else main.replaceChildren(el('p', { className: 'empty' }, 'No models yet.'));
  };
  addEventListener('hashchange', () => { if (location.hash !== '#main') route(true); });
  route(false);
} catch (e) {
  console.error(e);
  main.replaceChildren(el('p', { className: 'empty' }, 'Didn\u2019t load. Reload the page.'));
}
