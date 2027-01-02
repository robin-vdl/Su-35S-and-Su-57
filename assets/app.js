import './model-viewer.min.js';
const Viewer = customElements.get('model-viewer');
// Keep only the model on screen in memory. The default of five is too much for phones.
Viewer.modelCacheSize = 0;
Viewer.meshoptDecoderLocation = new URL('meshopt_decoder.js', import.meta.url).href;

// Where suggestions are stored: the address of a Firebase Realtime Database that uses the rules in
// database.rules.json. The tab stays hidden while this is empty.
const STORE = 'https://suggestions-6b007-default-rtdb.europe-west1.firebasedatabase.app';

const main = document.getElementById('main'), index = document.getElementById('index'), flag = document.getElementById('flag');

// Languages. Text is written in English and looked up in ru.json. A text that depends on the language is a
// function, kept on its node as "say", so switching rewrites the text without reloading the model.
let lang = 'en', words = null;
const look = en => lang === 'ru' ? words[en] ?? en : en;
const tr = en => () => look(en);
const say = (node, write) => { node.say = write; write(); return node; };
const text = f => { const n = new Text(); return say(n, () => { n.data = f(); }); };
const SPOKEN = ['alt', 'aria-label', 'title'];

function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (SPOKEN.includes(k) && typeof v === 'function') say(n, () => n.setAttribute(k, v()));
    else k in n ? (n[k] = v) : n.setAttribute(k, v);
  }
  n.append(...kids.filter(k => k != null).map(k => typeof k === 'function' ? text(k) : k));
  return n;
}
async function speak(to) {
  if (to === 'ru' && !words) {
    const r = await fetch(new URL('ru.json', import.meta.url), { cache: 'no-cache' });
    if (!r.ok) throw new Error(r.status);
    words = await r.json();
  }
  lang = document.documentElement.lang = to;
  try { localStorage.setItem('lang', to); } catch {}
  const all = document.createTreeWalker(document, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  while (all.nextNode()) all.currentNode.say?.();
}
// The flag shows the language you switch to.
const FLAGS = {
  ru: '<svg viewBox="0 0 45 30" aria-hidden="true"><path fill="#fff" d="M0 0h45v10H0z"/><path fill="#0039a6" d="M0 10h45v10H0z"/><path fill="#d52b1e" d="M0 20h45v10H0z"/></svg>',
  en: '<svg viewBox="7.5 0 45 30" aria-hidden="true"><clipPath id="saltire"><path d="M30 15h30v15zv15H0zH0V0zV0h30z"/></clipPath><path fill="#012169" d="M0 0h60v30H0z"/><path stroke="#fff" stroke-width="6" d="m0 0 60 30m0-30L0 30"/><path clip-path="url(#saltire)" stroke="#c8102e" stroke-width="4" d="m0 0 60 30m0-30L0 30"/><path stroke="#fff" stroke-width="10" d="M30 0v30M0 15h60"/><path stroke="#c8102e" stroke-width="6" d="M30 0v30M0 15h60"/></svg>',
};
say(flag, () => {
  const to = lang === 'ru' ? 'en' : 'ru', label = to === 'ru' ? '\u0420\u0443\u0441\u0441\u043a\u0438\u0439' : 'English';
  flag.innerHTML = FLAGS[to];
  flag.title = label;
  flag.lang = to;
  flag.setAttribute('aria-label', label);
});
flag.onclick = () => speak(lang === 'ru' ? 'en' : 'ru').catch(console.error);
const skip = document.querySelector('.skip');
skip.replaceChildren(text(tr('Skip to the model')));
say(index, () => index.setAttribute('aria-label', look('Models')));

const url = p => p.split('/').map(encodeURIComponent).join('/');
// The version is a fingerprint of the file, so a changed file is never taken from an old cache.
const live = f => url(f.path) + (f.v ? `?v=${f.v}` : '');
const size = b => b >= 104858 ? (b / 1048576).toLocaleString(lang, { minimumFractionDigits: 1, maximumFractionDigits: 1, useGrouping: false }) + ' ' + look('MB')
  : Math.max(1, Math.round(b / 1024)) + ' ' + look('KB');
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
  const set = { src: live(m.preview), 'camera-controls': '', 'touch-action': 'pan-y',
    'shadow-intensity': '0.9', 'shadow-softness': '0.8', 'tone-mapping': 'neutral', 'environment-image': 'neutral', 'interaction-prompt': 'none' };
  for (const [k, x] of Object.entries(set)) v.setAttribute(k, x);
  say(v, () => v.setAttribute('alt', `${look('3D model of')} ${look(m.name)}`));
  if (m.view) v.setAttribute('camera-orbit', m.view);
  if (m.images[0]) v.setAttribute('poster', live(m.images[0]));
  v.addEventListener('error', () => {
    if (!box.querySelector('.failed')) box.append(el('p', { className: 'failed' }, tr('Didn\u2019t load. Reload the page.')));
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
    const b = el('button', { type: 'button', disabled: true, onclick }, tr(label));
    all.push(b);
    return b;
  };
  const row = (label, ...buttons) => el('div', { className: 'row', role: 'group', 'aria-label': tr(label) }, ...buttons);
  const resets = [];

  const sliders = parts.map(p => {
    if (p.button) return null;
    p.input = el('input', { type: 'range', min: p.min, max: p.max, step: 1, disabled: true });
    p.out = el('output', {});
    p.input.addEventListener('input', () => { cancelAnimationFrame(frame); p.value = +p.input.value; apply(p); draw(); });
    apply(p);
    return el('label', {}, el('span', {}, tr(p.label)), p.input, p.out);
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
  const aim = q => {
    // A close-up looks at one spot and may come nearer than the whole model would allow.
    v.minCameraOrbit = q.target ? 'auto auto 0.2m' : 'auto auto auto';
    v.cameraTarget = q.target || 'auto auto auto';
    v.fieldOfView = 'auto';
    v.cameraOrbit = q.orbit;
  };
  resets.push(() => aim({ orbit: m.view || 'auto auto auto' }));
  if (m.views) rows.push(row('View', ...m.views.map(q => button(q.label, () => aim(q)))));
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
    const b = el('button', { type: 'button' }, () => look(document.fullscreenElement ? 'Exit' : 'Full screen'));
    b.onclick = () => document.fullscreenElement ? document.exitFullscreen() : box.requestFullscreen();
    box.addEventListener('fullscreenchange', () => b.firstChild.say());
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
const source = s => /^https?:\/\/\S+$/.test(s) ? el('a', { href: s }, s) : tr(s);
const part = (title, body) => [el('h3', {}, tr(title)), body];
const list = (items, fn = tr) => el('ul', {}, ...items.map(i => el('li', {}, fn(i))));

function open(hash, title, focus, ...content) {
  say(document.querySelector('title'), () => { document.title = title(); });
  main.querySelector('model-viewer')?.removeAttribute('src'); // frees the previous model right away
  main.replaceChildren(...content.filter(Boolean));
  index.querySelectorAll('a').forEach(a => a.hash === hash ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  if (focus) { scrollTo(0, 0); main.focus({ preventScroll: true }); }
}

function show(m, focus) {
  // Two files of the same kind need their names to tell them apart.
  const files = [...m.files, m.preview], name = f => files.filter(x => kind(x) === kind(f)).length > 1 ? f.name : kind(f);
  open('#' + m.id, () => `${look(m.name)}, ${look('3D model')}`, focus,
    stage(m),
    el('h2', {}, tr(m.name)),
    el('p', {}, tr(m.summary)),
    el('p', { className: 'row' }, ...files.map(f => el('a', { className: 'button', href: fileUrl(f), download: f.path.split('/').pop() },
      () => `${look('Download')} ${name(f)} (${size(f.bytes)})`))),
    m.images.length ? el('div', { className: 'shots' },
      ...m.images.map((i, n) => el('a', { href: live(i) }, el('img', { src: live(i), alt: () => `${look(m.name)}, ${look('image')} ${n + 1}`, loading: 'lazy' })))) : null,
    ...m.videos.map(x => el('video', { src: live(x), controls: true, preload: 'metadata', playsInline: true, 'aria-label': x.name })),
    m.dimensions || m.estimates || m.sources ? el('details', {}, el('summary', {}, tr('Details')),
      ...(m.dimensions ? part('Dimensions', el('dl', {}, ...Object.entries(m.dimensions).flatMap(([k, x]) => [el('dt', {}, tr(k)), el('dd', {}, tr(String(x)))]))) : []),
      ...(m.estimates ? part('Notes', list(m.estimates)) : []),
      ...(m.sources ? part('Sources', list(m.sources, source)) : [])) : null);
}

// Anyone can add a suggestion, and change or delete their own. The browser keeps a secret key for that, which
// the database stores with each new one and never shows. The owner's code, set under "admin" in the database,
// deletes any of them. The rules in database.rules.json check all this, not the page.
const NOW = { '.sv': 'timestamp' };
const kept = {
  get: k => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} },
};
const pick = (n, from) => Array.from(crypto.getRandomValues(new Uint8Array(n)), x => from[x & 63]).join('');
const SIGNS = '-0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ_abcdefghijklmnopqrstuvwxyz';
// The time comes first, so the database keeps suggestions in order.
const newId = () => {
  let t = Date.now(), id = '';
  for (let i = 0; i < 8; i++) { id = SIGNS[t % 64] + id; t = Math.floor(t / 64); }
  return id + pick(12, SIGNS);
};
const key = kept.get('key') || pick(32, SIGNS);
const mine = new Set(JSON.parse(kept.get('mine') || '[]'));
const own = (id, yes) => { yes ? mine.add(id) : mine.delete(id); kept.set('key', key); kept.set('mine', JSON.stringify([...mine])); };
// All parts of a change are accepted together or not at all.
async function change(parts) {
  const r = await fetch(`${STORE}/.json`, { method: 'PATCH', body: JSON.stringify(parts) });
  if (!r.ok) throw Object.assign(new Error(r.status), { refused: r.status === 401 });
}

function suggestions(focus) {
  const shelf = `${STORE}/suggestions.json`, code = kept.get('code');
  const name = el('input', { type: 'text', maxLength: 40, autocomplete: 'nickname' });
  const body = el('textarea', { rows: 4, maxLength: 1000, required: true });
  const send = el('button', { type: 'submit' }, tr('Send'));
  const note = el('p', { role: 'status' }), posts = el('div', { className: 'posts' });
  const tell = (en, where = note) => where.replaceChildren(...(en ? [text(tr(en))] : []));

  const post = ([id, s]) => {
    const said = el('p', {}, s.text), status = el('p', { role: 'status' }), tools = el('div', { className: 'row' });
    const act = async (parts, failed) => {
      const all = tools.querySelectorAll('button');
      all.forEach(b => { b.disabled = true; });
      tell('', status);
      try { await change(parts); } catch (e) {
        console.error(e);
        tell(failed, status);
        all.forEach(b => { b.disabled = false; });
        return false;
      }
      await load();
      return true;
    };
    const remove = async () => {
      if (!confirm(look('Delete this suggestion?'))) return;
      const proof = mine.has(id) ? key : code;
      if (await act({ [`suggestions/${id}`]: null, [`keys/${id}`]: null, [`proof/${proof}`]: NOW }, 'Not deleted. Try again.')) own(id, false);
    };
    const edit = () => {
      const box = el('textarea', { rows: 4, maxLength: 1000, value: s.text, 'aria-label': tr('Suggestion') });
      const save = () => {
        const now = box.value.trim();
        if (!now) return box.focus();
        act({ [`suggestions/${id}`]: { ...s, text: now, edited: NOW }, [`proof/${key}`]: NOW }, 'Not saved. Try again.');
      };
      said.replaceWith(box);
      tools.replaceChildren(el('button', { type: 'button', onclick: save }, tr('Save')),
        el('button', { type: 'button', onclick: () => { box.replaceWith(said); tell('', status); idle(); } }, tr('Cancel')), status);
      box.focus();
    };
    const idle = () => tools.replaceChildren(...[
      mine.has(id) && el('button', { type: 'button', onclick: edit }, tr('Edit')),
      (mine.has(id) || code) && el('button', { type: 'button', onclick: remove }, tr('Delete')), status].filter(Boolean));
    idle();
    return el('article', {},
      el('p', {}, el('b', {}, s.name || tr('Anonymous')), ' ', el('time', { dateTime: new Date(s.at).toISOString() },
        () => new Date(s.at).toLocaleDateString(lang === 'ru' ? 'ru' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
          + (s.edited ? `, ${look('edited')}` : ''))),
      said, mine.has(id) || code ? tools : null);
  };
  const load = async () => {
    try {
      const r = await fetch(`${shelf}?orderBy=%22%24key%22&limitToLast=200`, { cache: 'no-store' });
      if (!r.ok) throw new Error(r.status);
      const all = Object.entries(await r.json() || {}).sort(([, a], [, b]) => b.at - a.at);
      posts.replaceChildren(...(all.length ? all.map(post) : [el('p', {}, tr('No suggestions yet.'))]));
    } catch (e) {
      console.error(e);
      posts.replaceChildren(el('p', {}, tr('Didn\u2019t load. Reload the page.')));
    }
  };
  const form = el('form', { className: 'suggest', onsubmit: async e => {
    e.preventDefault();
    const said = body.value.trim(), who = name.value.trim(), id = newId();
    if (!said) { body.value = ''; body.reportValidity(); return; }
    send.disabled = true;
    tell('');
    const entry = { text: said, ...(who && { name: who }), at: NOW };
    try {
      try {
        await change({ [`suggestions/${id}`]: entry, [`keys/${id}`]: key });
        own(id, true);
      } catch (x) {
        // Until the newest rules are published, a suggestion can only be stored without a key.
        if (!x.refused) throw x;
        const r = await fetch(shelf, { method: 'POST', body: JSON.stringify(entry) });
        if (!r.ok) throw new Error(r.status);
      }
      body.value = '';
      tell('Sent.');
      await load();
    } catch (x) {
      console.error(x);
      tell('Not sent. Try again.');
    }
    send.disabled = false;
  } }, el('label', {}, tr('Suggestion'), body), el('label', {}, tr('Name (optional)'), name), el('div', { className: 'row' }, send, note));
  open('#suggestions', tr('Suggestions'), focus, el('h2', {}, tr('Suggestions')), form, posts);
  load();
}

// Opened by adding #admin to the page address. The code stays in this browser until Sign out.
function admin(focus) {
  const code = el('input', { type: 'password', maxLength: 64, required: true, autocomplete: 'current-password' });
  const note = el('p', { role: 'status' });
  const tell = en => note.replaceChildren(...(en ? [text(tr(en))] : []));
  const enter = el('button', { type: 'submit' }, tr('Sign in'));
  const form = el('form', { className: 'suggest', onsubmit: async e => {
    e.preventDefault();
    const c = code.value.trim();
    tell('');
    if (!/^[\w-]{12,64}$/.test(c)) return tell('Wrong code.');
    enter.disabled = true;
    try {
      await change({ [`check/${c}`]: NOW });
      kept.set('code', c);
      location.hash = '#suggestions';
    } catch (x) {
      console.error(x);
      tell(x.refused ? 'Wrong code.' : 'Not sent. Try again.');
    }
    enter.disabled = false;
  } }, el('label', {}, tr('Code'), code), el('div', { className: 'row' }, enter,
    kept.get('code') ? el('button', { type: 'button', onclick: () => { kept.set('code', null); location.hash = '#suggestions'; } }, tr('Sign out')) : null, note));
  open('#admin', tr('Admin'), focus, el('h2', {}, tr('Admin')), form);
}

try {
  let saved = null;
  try { saved = localStorage.getItem('lang'); } catch {}
  if (saved === 'ru') await speak('ru').catch(console.error);
  const r = await fetch('catalog.json', { cache: 'no-cache' });
  if (!r.ok) throw new Error(r.status);
  const { aircraft, models } = await r.json();
  for (const [id, label] of Object.entries(aircraft)) {
    const own = models.filter(m => m.aircraft === id);
    if (own.length) index.append(el('p', {}, () => look(label) + ':', ...own.map(m => el('a', { href: '#' + m.id }, tr(m.name)))));
  }
  if (STORE) index.append(el('p', {}, el('a', { href: '#suggestions' }, tr('Suggestions'))));
  const newest = [...models].sort((a, b) => b.updated.localeCompare(a.updated))[0];
  const route = focus => {
    if (STORE && location.hash === '#suggestions') return suggestions(focus);
    if (STORE && location.hash === '#admin') return admin(focus);
    const m = models.find(m => m.id === location.hash.slice(1)) || newest;
    if (m) show(m, focus);
    else main.replaceChildren(el('p', { className: 'empty' }, tr('No models yet.')));
  };
  addEventListener('hashchange', () => { if (location.hash !== '#main') route(true); });
  route(false);
} catch (e) {
  console.error(e);
  main.replaceChildren(el('p', { className: 'empty' }, tr('Didn\u2019t load. Reload the page.')));
}
