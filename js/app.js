// Acordes Martelli — app principal (SPA, rutas por hash)
import * as C from './chords.js?v=1.6.0';
import * as S from './store.js?v=1.6.0';
import { extractSongs } from './importer.js?v=1.6.0';
import { buildShareFiles, assignSlugs, shareLink, dateLong } from './share.js?v=1.6.0';

export const APP_VERSION = '1.6.0';

const app = document.getElementById('app');
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fold = (s) => String(s || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

const state = {
  db: null,
  user: null,
  prefs: S.getPrefs(S.getSession()),
  live: { id: null, key: null, capo: null },
  drafts: [],
  sheet: null,
  scroll: { on: false, raf: 0, acc: 0, last: 0 },
  wake: null,
  onKey: null,
  onScroll: null,
};
let ACT = {};

// ---------- Íconos ----------
const svg = (d, extra = '') => `<svg viewBox="0 0 24 24" aria-hidden="true" ${extra}>${d}</svg>`;
const I = {
  back: svg('<path d="M15 18l-6-6 6-6"/>'),
  next: svg('<path d="M9 18l6-6-6-6"/>'),
  cal: svg('<rect x="3" y="4.5" width="18" height="16" rx="2.5"/><path d="M16 2.5v4M8 2.5v4M3 10h18"/>'),
  music: svg('<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>'),
  gear: svg('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  edit: svg('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>'),
  trash: svg('<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>'),
  play: svg('<path d="M7 4.5v15l12-7.5z" fill="currentColor" stroke="none"/>'),
  pause: svg('<rect x="6" y="4.5" width="4" height="15" rx="1" fill="currentColor" stroke="none"/><rect x="14" y="4.5" width="4" height="15" rx="1" fill="currentColor" stroke="none"/>'),
  down: svg('<path d="M12 4v15M5 12l7 7 7-7"/>'),
  up: svg('<path d="M12 20V5M5 12l7-7 7 7"/>'),
  x: svg('<path d="M18 6L6 18M6 6l12 12"/>'),
  eye: svg('<path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/>'),
  eyeOff: svg('<path d="M17.9 17.9A10.5 10.5 0 0 1 12 19c-7 0-11-7-11-7a19 19 0 0 1 5.1-5.9M9.9 5.2A10 10 0 0 1 12 5c7 0 11 7 11 7a19 19 0 0 1-2.2 3.2M1 1l22 22"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>'),
  more: svg('<circle cx="12" cy="5" r="1.6" fill="currentColor"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/><circle cx="12" cy="19" r="1.6" fill="currentColor"/>'),
  search: svg('<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>'),
  upload: svg('<path d="M12 16V4M6 10l6-6 6 6"/><path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>'),
  cloud: svg('<path d="M7 18a5 5 0 1 1 .9-9.9A6 6 0 0 1 19 10a4 4 0 0 1-1 8z"/><path d="M12 12v6M9 15l3-3 3 3"/>'),
  share: svg('<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/>'),
  paste: svg('<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/>'),
  pen: svg('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>'),
  layers: svg('<path d="M4 6h16M4 12h16M4 18h16"/><circle cx="8" cy="6" r="1.6" fill="currentColor"/><circle cx="14" cy="12" r="1.6" fill="currentColor"/><circle cx="10" cy="18" r="1.6" fill="currentColor"/>'),
  sparkle: svg('<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>'),
};
const LOGO = `<svg class="logo" viewBox="0 0 64 64" aria-hidden="true"><path d="M32 3C17 3 5 8.5 5 20c0 14.5 14.5 33 27 41 12.5-8 27-26.5 27-41C59 8.5 47 3 32 3z" fill="var(--accent)"/><text x="32" y="34" text-anchor="middle" font-family="Inter,system-ui,sans-serif" font-weight="800" font-size="20" fill="#fff">AM</text></svg>`;

// ---------- Utilidades ----------
const isAdmin = () => !!state.user?.admin;
const ymd = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const fmtDate = (d, o = { weekday: 'long', day: 'numeric', month: 'long' }) => cap(new Date(d + 'T12:00:00').toLocaleDateString('es-AR', o));
const initials = (n) => String(n || '?').trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
const songById = (id) => state.db.songs.find((s) => s.id === id);
const keyLabel = (k) => (k ? (state.prefs.latin ? C.toLatin(k) : k) : '—');
const numKey = (n) => { const m = /^(\d+)\s*([a-z]*)/i.exec(n || ''); return m ? [+m[1], m[2].toLowerCase()] : [1e9, '']; };
const songSort = (mode) => (a, b) => {
  if (mode === 'num') { const x = numKey(a.num), y = numKey(b.num); if (x[0] !== y[0]) return x[0] - y[0]; if (x[1] !== y[1]) return x[1].localeCompare(y[1]); }
  return a.title.localeCompare(b.title, 'es');
};
const songLabel = (s) => (s?.num ? s.num + '. ' : '') + (s?.title || '');
const hasChords = (t) => /\[[A-G][^\]]*\]/.test(t || '');
function matchSong(s, q, deep = true) {
  const f = fold(q).trim();
  if (!f) return true;
  if (/^\d+\s*[a-z]?$/.test(f)) return String(s.num || '').toLowerCase().replace(/\s/g, '').startsWith(f.replace(/\s/g, ''));
  return fold(`${s.num || ''} ${s.title} ${s.artist || ''} ${deep ? s.content.replace(/\[[^\]]*\]/g, '') : ''}`).includes(f);
}
function nextSunday() {
  const d = new Date();
  d.setDate(d.getDate() + ((7 - d.getDay()) % 7 || 7));
  return ymd(d);
}

function toast(msg, kind = '') {
  let t = $('#toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
  t.className = 'toast show ' + kind;
  t.textContent = msg;
  clearTimeout(t._h);
  t._h = setTimeout(() => t.classList.remove('show'), kind === 'err' ? 5000 : 2600);
}

function applyPrefs() {
  const p = state.prefs;
  document.documentElement.dataset.theme = p.theme;
  document.documentElement.style.setProperty('--fs', p.fs + 'px');
  const m = $('meta[name="theme-color"]');
  if (m) m.content = p.theme === 'light' ? '#ffffff' : '#0e0e10';
}
function savePrefs(patch) {
  state.prefs = { ...state.prefs, ...patch };
  S.setPrefs(state.user?.id, state.prefs);
  applyPrefs();
}

// ---------- Guardar / publicar ----------
const touch = (x) => { x.updatedAt = Date.now(); return x; };
const tomb = (id) => { (state.db.deleted ||= {})[id] = Date.now(); };

async function doPublish(force = false) {
  const merged = await S.publish(state.db, state.user?.name, async (db, prev) => {
    assignSlugs(db);
    return buildShareFiles(db, S.getCfg(), prev, force);
  });
  state.db = merged;
  state.user = state.db.users.find((u) => u.id === state.user?.id) || state.user;
}
async function commit(okMsg = 'Guardado') {
  S.saveLocal(state.db, true);
  const cfg = S.getCfg();
  if (!cfg.ghToken) { toast(okMsg + ' en este dispositivo (falta publicar)'); paintDirty(); return; }
  try {
    toast('Publicando…');
    await doPublish();
    toast(okMsg + ' y publicado ✓', 'ok');
  } catch (e) {
    toast(e.message, 'err');
  }
  paintDirty();
}
async function publishNow(force = false) {
  try {
    toast(force ? 'Regenerando links…' : 'Publicando…');
    await doPublish(force);
    toast('Publicado ✓ (los demás lo ven en ~1 min)', 'ok');
  } catch (e) { toast(e.message, 'err'); }
  paintDirty();
}

// ---------- Compartir ----------
async function shareItem(kind, item, title, text) {
  const url = (!state.db._dirty && shareLink(S.getCfg(), kind, item))
    || `${location.origin}${location.pathname}#/${kind === 'service' ? 's' : 'song'}/${item.id}`;
  if (navigator.share) {
    try { await navigator.share({ title, text, url }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  try { await navigator.clipboard.writeText(`${text}\n${url}`); toast('Link copiado ✓', 'ok'); }
  catch { prompt('Copiá el link:', url); }
}
function dirtyBanner() {
  if (!isAdmin() || !state.db._dirty) return '';
  return `<div class="banner" id="dirty"><span>Hay cambios sin publicar</span><button class="btn sm primary" data-act="publish">${I.cloud}Publicar</button></div>`;
}
function paintDirty() {
  const b = $('#dirty');
  if (b && !state.db._dirty) b.remove();
}

// ---------- Hoja inferior (bottom sheet) ----------
function openSheet(title, render, after, opts = {}) {
  closeSheet(true);
  const w = document.createElement('div');
  w.className = 'sheet-wrap';
  w.innerHTML = `<div class="sheet-bg" data-act="sheet-close"></div><div class="sheet${opts.tall ? ' tall' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="grab"></div><div class="sheet-h"><h2>${esc(title)}</h2><button class="ibtn" data-act="sheet-close" aria-label="Cerrar">${I.x}</button></div><div class="sheet-b"></div></div>`;
  document.body.appendChild(w);
  state.sheet = { w, render, after };
  refreshSheet();
  requestAnimationFrame(() => w.classList.add('open'));
}
function refreshSheet() {
  if (!state.sheet) return;
  $('.sheet-b', state.sheet.w).innerHTML = state.sheet.render();
  state.sheet.after?.($('.sheet-b', state.sheet.w));
}
function closeSheet(now) {
  const s = state.sheet;
  if (!s) return;
  state.sheet = null;
  if (now) return s.w.remove();
  s.w.classList.remove('open');
  setTimeout(() => s.w.remove(), 220);
}

// ---------- Acciones globales ----------
const GLOBAL = {
  'sheet-close': () => closeSheet(),
  publish: () => publishNow(),
  regen: () => publishNow(true),
  logout: () => { S.clearSession(); state.user = null; location.hash = '#/login'; },
};
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const fn = ACT[el.dataset.act] || GLOBAL[el.dataset.act];
  if (fn) { e.preventDefault(); fn(el, e); }
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && state.sheet) return closeSheet();
  if (state.onKey && !e.target.closest('input,textarea,select')) state.onKey(e);
});

// ---------- Layout ----------
function shell({ title = '', back = '', actions = '', body = '', tab = '', bar = '', cls = '' }) {
  const tabs = tab
    ? `<nav class="tabs" aria-label="Secciones">
        <a href="#/" class="${tab === 'svc' ? 'on' : ''}">${I.cal}<span>Servicios</span></a>
        <a href="#/songs" class="${tab === 'songs' ? 'on' : ''}">${I.music}<span>Canciones</span></a>
        <a href="#/settings" class="${tab === 'set' ? 'on' : ''}">${I.gear}<span>Ajustes</span></a>
      </nav>`
    : '';
  app.innerHTML = `
    <header class="top">
      ${back ? `<a class="ibtn" href="${back}" aria-label="Volver">${I.back}</a>` : `<a class="brand" href="#/">${LOGO}</a>`}
      <h1 class="ttl">${title}</h1>
      <div class="acts">${actions}</div>
    </header>
    <main class="view ${tab ? 'has-tabs' : ''} ${bar ? 'has-bar' : ''} ${cls}">${dirtyBanner()}${body}</main>
    ${tabs}${bar}`;
}

// ---------- Router ----------
function parseHash() {
  const h = location.hash.replace(/^#/, '') || '/';
  const [path, qs] = h.split('?');
  return { parts: path.split('/').filter(Boolean), q: Object.fromEntries(new URLSearchParams(qs || '')) };
}

function leaveView() {
  stopScroll();
  releaseWake();
  closeSheet(true);
  $('#notebar')?.remove();
  ACT = {};
  state.onKey = null;
  if (state.onScroll) { window.removeEventListener('scroll', state.onScroll); state.onScroll = null; }
}

function route() {
  leaveView();
  const { parts, q } = parseHash();
  if (!state.user && parts[0] !== 'login') {
    if (location.hash && location.hash !== '#/') sessionStorage.setItem('am_after', location.hash);
    location.replace('#/login');
    return;
  }
  const [a, b, c] = parts;
  window.scrollTo(0, 0);
  try {
    if (a === 'login') { if (state.user) { location.replace('#/'); return; } return viewLogin(); }
    if (!a) return viewServices();
    if (a === 's' && b === 'new') return isAdmin() ? viewServiceEdit(null) : viewServices();
    if (a === 's' && c === 'edit') return isAdmin() ? viewServiceEdit(b) : viewService(b);
    if (a === 's') return viewService(b);
    if (a === 'songs') return viewSongs();
    if (a === 'import') return isAdmin() ? viewImport() : viewSongs();
    if (a === 'song' && b === 'new') return isAdmin() ? viewSongEdit(null, q) : viewSongs();
    if (a === 'song' && c === 'edit') return isAdmin() ? viewSongEdit(b, q) : viewSong(b, q);
    if (a === 'song' && c === 'mine') return viewMine(b, q);
    if (a === 'song' && c === 'arr') return isAdmin() ? viewArr(b, q) : viewSong(b, q);
    if (a === 'song') return viewSong(b, q);
    if (a === 'settings') return viewSettings();
    viewServices();
  } catch (e) {
    console.error(e);
    shell({ title: 'Error', back: '#/', body: `<div class="empty"><p>Algo salió mal: ${esc(e.message)}</p></div>` });
  }
}

// =====================================================================
// LOGIN
// =====================================================================
function viewLogin() {
  const users = state.db.users || [];
  if (!users.length) return viewSetup();
  app.innerHTML = `
  <main class="login">
    <div class="login-hero">${LOGO}<h1>Acordes <span>Martelli</span></h1><p>¿Quién toca hoy?</p></div>
    <div class="user-grid">
      ${users.map((u) => `<button class="user-pill" data-act="pick" data-id="${u.id}"><span class="av">${esc(initials(u.name))}</span><span class="un"><b>${esc(u.name)}</b><small>${esc(u.role || '')}</small></span></button>`).join('')}
    </div>
    <form class="login-pass" id="lp" hidden>
      <label for="pw">Contraseña de <b id="lpn"></b></label>
      <input type="password" id="pw" autocomplete="current-password" autocapitalize="off" required>
      <button class="btn primary big block">Entrar</button>
    </form>
  </main>`;
  let picked = null;
  ACT.pick = (el) => {
    picked = users.find((u) => u.id === el.dataset.id);
    $$('.user-pill').forEach((b) => b.classList.toggle('on', b === el));
    $('#lp').hidden = false;
    $('#lpn').textContent = picked.name;
    $('#pw').value = '';
    $('#pw').focus();
  };
  $('#lp').onsubmit = async (e) => {
    e.preventDefault();
    if (!picked) return;
    if ((await S.hashPass($('#pw').value)) !== picked.pass) { toast('Contraseña incorrecta', 'err'); $('#pw').select(); return; }
    login(picked);
  };
}

function login(u) {
  state.user = u;
  S.setSession(u.id);
  state.prefs = S.getPrefs(u.id);
  applyPrefs();
  const after = sessionStorage.getItem('am_after');
  sessionStorage.removeItem('am_after');
  location.hash = after || '#/';
}

function viewSetup() {
  app.innerHTML = `
  <main class="login">
    <div class="login-hero">${LOGO}<h1>Acordes <span>Martelli</span></h1><p>Primer uso: creá el usuario administrador</p></div>
    <form class="login-pass" id="su">
      <label>Nombre<input id="sn" required></label>
      <label>Instrumento / rol<input id="sr" placeholder="Guitarra"></label>
      <label>Contraseña<input id="sp" type="password" required></label>
      <button class="btn primary big block">Crear y entrar</button>
    </form>
  </main>`;
  $('#su').onsubmit = async (e) => {
    e.preventDefault();
    const u = touch({ id: S.uid(), name: $('#sn').value.trim(), role: $('#sr').value.trim(), admin: true, pass: await S.hashPass($('#sp').value) });
    state.db.users.push(u);
    S.saveLocal(state.db);
    login(u);
  };
}

// =====================================================================
// SERVICIOS
// =====================================================================
function serviceCard(s, hero = false) {
  const songs = (s.songs || []).map((x) => ({ ...x, song: songById(x.songId) })).filter((x) => x.song);
  return `<a class="card svc ${hero ? 'hero' : ''}" href="#/s/${s.id}">
    ${hero ? '<span class="eyebrow">Próximo servicio</span>' : ''}
    <div class="svc-date"><b>${esc(fmtDate(s.date))}</b>${s.title ? `<small>${esc(s.title)}</small>` : ''}</div>
    ${hero
      ? `<ol class="mini">${songs.map((x) => `<li><span>${esc(songLabel(x.song))}</span><em>${esc(keyLabel(x.key || x.song.key))}</em></li>`).join('')}</ol>`
      : `<small class="muted">${songs.length} canción${songs.length === 1 ? '' : 'es'}</small>`}
  </a>`;
}

function viewServices() {
  const today = ymd();
  const all = [...(state.db.services || [])];
  const up = all.filter((s) => s.date >= today).sort((a, b) => a.date.localeCompare(b.date));
  const past = all.filter((s) => s.date < today).sort((a, b) => b.date.localeCompare(a.date));
  const body = `
    <div class="hello">Hola, <b>${esc(state.user.name)}</b></div>
    ${up.length ? serviceCard(up[0], true) : `<div class="empty">${I.cal}<p>No hay servicios planificados.</p>${isAdmin() ? '<a class="btn primary" href="#/s/new">Planificar servicio</a>' : ''}</div>`}
    ${up.length > 1 ? `<h2 class="h2">Próximos</h2><div class="list">${up.slice(1).map((s) => serviceCard(s)).join('')}</div>` : ''}
    ${past.length ? `<details class="past"><summary>Anteriores (${past.length})</summary><div class="list">${past.slice(0, 30).map((s) => serviceCard(s)).join('')}</div></details>` : ''}
    ${isAdmin() ? `<a class="fab" href="#/s/new" aria-label="Nuevo servicio">${I.plus}</a>` : ''}`;
  shell({ title: 'Servicios', body, tab: 'svc' });
}

function viewService(id) {
  const s = state.db.services.find((x) => x.id === id);
  if (!s) return shell({ title: 'Servicio', back: '#/', body: '<div class="empty"><p>Servicio no encontrado.</p></div>' });
  const items = (s.songs || []).map((x, i) => ({ ...x, i, song: songById(x.songId) }));
  const body = `
    <div class="svc-head">
      <h2>${esc(fmtDate(s.date))}</h2>
      ${s.title ? `<p class="muted">${esc(s.title)}</p>` : ''}
      ${s.notes ? `<p class="note">${esc(s.notes)}</p>` : ''}
    </div>
    <ol class="setlist">
      ${items.map((x) => x.song
        ? `<li><a class="song-row" href="#/song/${x.song.id}?svc=${s.id}&i=${x.i}">
            <span class="num">${x.i + 1}</span>
            <span class="meta"><b>${esc(songLabel(x.song))}</b><small>${esc([x.song.artist, x.notes].filter(Boolean).join(' · '))}</small></span>
            <span class="keyb">${esc(keyLabel(x.key || x.song.key))}</span></a></li>`
        : `<li class="song-row missing"><span class="num">${x.i + 1}</span><span class="meta"><b>Canción eliminada</b></span></li>`).join('')}
    </ol>
    ${items.some((x) => x.song) ? `<a class="btn primary big block start" href="#/song/${items.find((x) => x.song).song.id}?svc=${s.id}&i=${items.find((x) => x.song).i}">${I.play}Empezar</a>` : ''}`;
  shell({
    title: esc(fmtDate(s.date, { day: 'numeric', month: 'short' })),
    back: '#/',
    actions: `<button class="ibtn" data-act="shareSvc" aria-label="Compartir servicio">${I.share}</button>` + (isAdmin() ? `<a class="ibtn" href="#/s/${s.id}/edit" aria-label="Editar servicio">${I.edit}</a>` : ''),
    body,
  });
  ACT.shareSvc = () => {
    const names = items.filter((x) => x.song).map((x, n) => `${n + 1}. ${songLabel(x.song)}${(x.key || x.song.key) ? ` (${x.key || x.song.key})` : ''}`);
    shareItem('service', s, dateLong(s.date), `${dateLong(s.date)}${s.title ? ' — ' + s.title : ''}\n${names.join('\n')}`);
  };
}

function keyOptions(sel, minor, withOrig = '') {
  const keys = minor ? C.MINOR_KEYS : C.MAJOR_KEYS;
  return (withOrig ? `<option value="">${esc(withOrig)}</option>` : '') +
    keys.map((k) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${esc(keyLabel(k))}</option>`).join('');
}

function viewServiceEdit(id) {
  const orig = id ? state.db.services.find((x) => x.id === id) : null;
  if (id && !orig) return viewServices();
  const ed = orig ? structuredClone(orig) : { id: S.uid(), date: nextSunday(), title: 'Servicio dominical', notes: '', songs: [] };

  const listHTML = () => ed.songs.length
    ? ed.songs.map((x, i) => {
      const song = songById(x.songId);
      const minor = C.parseKey(song?.key)?.minor;
      return `<li class="ed-row">
        <div class="ed-main"><span class="num">${i + 1}</span><b>${esc(song ? songLabel(song) : 'Canción eliminada')}</b></div>
        <div class="ed-ctrl">
          <select data-i="${i}" class="ed-key" aria-label="Tono">${keyOptions(x.key, minor, 'Tono orig. (' + keyLabel(song?.key) + ')')}</select>
          <button type="button" class="ibtn sm" data-act="mv" data-i="${i}" data-d="-1" aria-label="Subir" ${i === 0 ? 'disabled' : ''}>${I.up}</button>
          <button type="button" class="ibtn sm" data-act="mv" data-i="${i}" data-d="1" aria-label="Bajar" ${i === ed.songs.length - 1 ? 'disabled' : ''}>${I.down}</button>
          <button type="button" class="ibtn sm danger" data-act="rm" data-i="${i}" aria-label="Quitar">${I.x}</button>
        </div>
        <input class="ed-note" data-i="${i}" placeholder="Nota (ej.: solo coro al final)" value="${esc(x.notes || '')}">
      </li>`;
    }).join('')
    : '<li class="muted pad">Todavía no agregaste canciones.</li>';

  const body = `
    <form class="form" id="sf">
      <label>Fecha<input type="date" name="date" value="${esc(ed.date)}" required></label>
      <label>Nombre<input name="title" value="${esc(ed.title)}" placeholder="Servicio dominical"></label>
      <label>Notas para el equipo<textarea name="notes" rows="2" placeholder="Ensayo 9:00 · Cumpleaños de…">${esc(ed.notes)}</textarea></label>
      <div class="lbl">Canciones</div>
      <ol class="ed-list" id="edl">${listHTML()}</ol>
      <button type="button" class="btn ghost block" data-act="add">${I.plus}Agregar canciones</button>
      <div class="form-actions">
        ${orig ? `<button type="button" class="btn danger" data-act="del">${I.trash}Eliminar</button>` : ''}
        <button class="btn primary grow">Guardar servicio</button>
      </div>
    </form>`;
  shell({ title: orig ? 'Editar servicio' : 'Nuevo servicio', back: orig ? `#/s/${orig.id}` : '#/', body });

  const form = $('#sf');
  const repaint = () => { $('#edl').innerHTML = listHTML(); };
  form.addEventListener('change', (e) => {
    if (e.target.classList.contains('ed-key')) ed.songs[+e.target.dataset.i].key = e.target.value;
  });
  form.addEventListener('input', (e) => {
    if (e.target.classList.contains('ed-note')) ed.songs[+e.target.dataset.i].notes = e.target.value;
  });
  ACT.mv = (el) => {
    const i = +el.dataset.i, j = i + +el.dataset.d;
    if (j < 0 || j >= ed.songs.length) return;
    [ed.songs[i], ed.songs[j]] = [ed.songs[j], ed.songs[i]];
    repaint();
  };
  ACT.rm = (el) => { ed.songs.splice(+el.dataset.i, 1); repaint(); };
  ACT.add = () => {
    let qy = '';
    const picked = [];
    const paintList = () => {
      const list = [...state.db.songs].sort(songSort(/^\d/.test(qy.trim()) ? 'num' : (state.prefs.sort || 'num')))
        .filter((s) => matchSong(s, qy, false));
      $('#plist').innerHTML = list.map((s) => {
        const k = picked.indexOf(s.id);
        return `<button class="pick${k >= 0 ? ' sel' : ''}" data-act="pickSong" data-id="${s.id}"><b>${esc(songLabel(s))}</b><small>${esc(s.artist || '')}${ed.songs.some((x) => x.songId === s.id) ? ' · ya está en la lista' : ''}</small><em>${k >= 0 ? `<span class="pk">${k + 1}</span>` : esc(keyLabel(s.key))}</em></button>`;
      }).join('') || '<p class="muted pad">Sin resultados</p>';
      $('#pchips').innerHTML = picked.map((id) => `<span class="lg">${esc(songLabel(songById(id)).slice(0, 26))}</span>`).join('');
      const btn = $('#pdone');
      btn.disabled = !picked.length;
      btn.textContent = picked.length ? `Agregar ${picked.length} canción${picked.length === 1 ? '' : 'es'}` : 'Elegí una o varias canciones';
    };
    openSheet('Agregar canciones', () => `
      <div class="search"><span>${I.search}</span><input id="aq" type="text" inputmode="search" placeholder="Número o nombre" autocomplete="off" enterkeyhint="search"><button class="ibtn sm" data-act="pclear" aria-label="Borrar búsqueda">${I.x}</button></div>
      <div class="legend pchips" id="pchips"></div>
      <div class="pick-list" id="plist"></div>
      <div class="pick-foot"><button class="btn primary big block" id="pdone" data-act="pickDone" disabled></button></div>`, (root) => {
      const inp = $('#aq', root);
      inp.oninput = () => { qy = inp.value; paintList(); $('#plist').scrollTop = 0; };
      paintList();
      setTimeout(() => inp.focus(), 250);
    }, { tall: true });
    ACT.pclear = () => { const inp = $('#aq'); inp.value = ''; qy = ''; paintList(); inp.focus(); };
    ACT.pickSong = (el) => {
      const id = el.dataset.id, k = picked.indexOf(id);
      if (k >= 0) picked.splice(k, 1); else picked.push(id);
      // Si buscaste por número, limpia para tipear el próximo
      if (k < 0 && /^\d/.test(qy.trim())) { const inp = $('#aq'); inp.value = ''; qy = ''; inp.focus(); }
      paintList();
    };
    ACT.pickDone = () => {
      picked.forEach((id) => ed.songs.push({ songId: id, key: '', notes: '' }));
      repaint(); closeSheet();
      toast(`${picked.length} canción${picked.length === 1 ? '' : 'es'} agregada${picked.length === 1 ? '' : 's'} ✓`, 'ok');
    };
  };
  ACT.del = async () => {
    if (!confirm('¿Eliminar este servicio?')) return;
    state.db.services = state.db.services.filter((x) => x.id !== orig.id);
    tomb(orig.id);
    location.hash = '#/';
    await commit('Servicio eliminado');
  };
  form.onsubmit = async (e) => {
    e.preventDefault();
    const f = new FormData(form);
    ed.date = f.get('date');
    ed.title = f.get('title').trim();
    ed.notes = f.get('notes').trim();
    touch(ed);
    const i = state.db.services.findIndex((x) => x.id === ed.id);
    if (i >= 0) state.db.services[i] = ed; else state.db.services.push(ed);
    location.hash = `#/s/${ed.id}`;
    await commit('Servicio guardado');
  };
}

// =====================================================================
// CANCIONES
// =====================================================================
function viewSongs() {
  let qy = sessionStorage.getItem('am_q') || '';
  const body = `
    <div class="search sticky"><span>${I.search}</span><input id="q" type="search" placeholder="Número, título o letra" value="${esc(qy)}" autocomplete="off"></div>
    <div class="chips" id="chips"></div>
    <div class="list songs" id="sl"></div>
    ${isAdmin() ? `<button class="fab" data-act="newMenu" aria-label="Agregar canción">${I.plus}</button>` : ''}`;
  shell({ title: 'Canciones', body, tab: 'songs' });
  const mine = S.getMineAll(state.user.id);
  let filt = sessionStorage.getItem('am_f') || 'all';
  const paint = () => {
    const sort = state.prefs.sort || 'num';
    const cnt = { all: state.db.songs.length, trad: state.db.songs.filter((s) => s.cat === 'tradicional').length };
    $('#chips').innerHTML = `
      <button class="chip ${filt === 'all' ? 'on' : ''}" data-act="filt" data-v="all">Todas <small>${cnt.all}</small></button>
      ${cnt.trad ? `<button class="chip ${filt === 'trad' ? 'on' : ''}" data-act="filt" data-v="trad">Tradicionales <small>${cnt.trad}</small></button>
      <button class="chip ${filt === 'new' ? 'on' : ''}" data-act="filt" data-v="new">Otras <small>${cnt.all - cnt.trad}</small></button>` : ''}
      <button class="chip sort" data-act="sort" aria-label="Cambiar orden">${sort === 'num' ? '↕ Nº' : '↕ A–Z'}</button>`;
    const all = [...state.db.songs]
      .filter((s) => filt === 'all' || (filt === 'trad' ? s.cat === 'tradicional' : s.cat !== 'tradicional'))
      .sort(songSort(/^\d/.test(qy.trim()) ? 'num' : sort));
    const list = all.filter((s) => matchSong(s, qy));
    $('#sl').innerHTML = list.length
      ? list.map((s) => `<a class="song-row" href="#/song/${s.id}">
          <span class="av sq${s.num ? ' n' : ''}">${esc(s.num || s.title.charAt(0).toUpperCase())}</span>
          <span class="meta"><b>${esc(s.title)}</b><small>${esc(s.artist || ' ')}${mine[s.id] ? ' · <i class="acc">mi versión</i>' : ''}</small></span>
          ${(mine[s.id]?.key || s.key) ? `<span class="keyb">${esc(keyLabel(mine[s.id]?.key || s.key))}</span>` : ''}</a>`).join('')
      : `<div class="empty">${I.music}<p>${state.db.songs.length ? 'Sin resultados' : 'Todavía no hay canciones.'}</p>${isAdmin() && !state.db.songs.length ? '<a class="btn primary" href="#/import">Importar canciones</a>' : ''}</div>`;
  };
  paint();
  $('#q').oninput = (e) => { qy = e.target.value; sessionStorage.setItem('am_q', qy); paint(); };
  ACT.filt = (el) => { filt = el.dataset.v; sessionStorage.setItem('am_f', filt); paint(); };
  ACT.sort = () => { savePrefs({ sort: (state.prefs.sort || 'num') === 'num' ? 'az' : 'num' }); paint(); };
  ACT.newMenu = () => openSheet('Agregar canción', () => `
    <a class="menu-item" href="#/song/new">${I.paste}<span><b>Pegar o escribir</b><small>Pegá la canción con los acordes arriba: se ubican solos</small></span></a>
    <a class="menu-item" href="#/import">${I.upload}<span><b>Desde un archivo</b><small>${S.getCfg().claudeKey ? 'Foto, PDF, Word o texto' : 'Word (.docx) o texto (.txt)'}</small></span></a>`);
}

// ---------- Contexto de una canción (tono, capo, versión) ----------
function songCtx(id, q) {
  const song = songById(id);
  if (!song) return null;
  const svc = q.svc ? state.db.services.find((s) => s.id === q.svc) : null;
  const idx = svc ? Math.max(0, +q.i || 0) : -1;
  const mine = S.getMine(state.user.id, id);
  const hasMineContent = !!mine?.content;
  const content = hasMineContent ? mine.content : song.content;
  const songKey = song.key || C.guessKey(song.content);
  const contentKey = hasMineContent ? (mine.contentKey || songKey) : songKey;
  const liveId = id + '|' + (q.svc || '') + '|' + idx;
  if (state.live.id !== liveId) state.live = { id: liveId, key: null, capo: null };
  const svcKey = svc?.songs[idx]?.key || '';
  const target = state.live.key || svcKey || mine?.key || songKey;
  const capo = state.live.capo ?? mine?.capo ?? 0;
  const k = C.parseKey(target) || { idx: 0, minor: false };
  const ck = C.parseKey(contentKey) || k;
  const semis = (k.idx - ck.idx - capo + 24) % 12;
  const shapeKey = C.keyName(k.idx - capo, k.minor);
  const flat = C.prefersFlat(k.idx - capo, k.minor);
  return { song, svc, idx, mine, content, songKey, contentKey, svcKey, target, capo, semis, flat, shapeKey, minor: k.minor };
}

const isBassist = (u) => /\b(bajo|bajista|bass)\b/i.test(u?.role || '');
const bassView = () => state.prefs.bass ?? isBassist(state.user);
function songHTML(ctx) {
  const p = state.prefs;
  return C.renderSong(ctx.content, { semis: ctx.semis, flat: ctx.flat, latin: p.latin, mode: p.mode, bass: bassView() });
}

// =====================================================================
// ARREGLO (quién toca en cada parte) y NOTAS personales
// =====================================================================
const ARR_COLORS = ['#3B82F6', '#22C55E', '#A855F7', '#EAB308', '#14B8A6', '#F472B6', '#F97316', '#06B6D4', '#84CC16', '#E879F9', '#94A3B8', '#FB7185'];
const INST_CATALOG = ['Guitarra 1', 'Guitarra 2', 'Guitarra eléctrica', 'Bajo', 'Piano', 'Teclado', 'Batería', 'Cajón', 'Percusión', 'Violín', 'Melódica', 'Flauta', 'Voz principal', 'Coros'];
const DEFAULT_TEAM = [
  { id: 'i-garr', name: 'Guitarra arreglos', who: 'ammiel', color: '#3B82F6', main: true },
  { id: 'i-gbase', name: 'Guitarra base', who: 'silvio', color: '#22C55E', main: true },
  { id: 'i-piano', name: 'Piano', who: '', color: '#EAB308', main: true },
  { id: 'i-pad', name: 'Pad', who: '', color: '#06B6D4', main: true },
  { id: 'i-bajo', name: 'Bajo', who: '', color: '#A855F7', main: true },
  { id: 'i-cajon', name: 'Cajón', who: '', color: '#14B8A6', main: true },
  { id: 'i-violin', name: 'Violín', who: '', color: '#F472B6', main: false },
  { id: 'i-melodica', name: 'Melódica', who: '', color: '#84CC16', main: false },
  { id: 'i-guitarra', name: 'Guitarra', who: '', color: '#94A3B8', main: false },
];
const teamInsts = () => state.db.settings?.instruments || DEFAULT_TEAM;
const effArr = (song, svc, idx) => (svc && svc.songs[idx]?.arr) || song.arr || null;
const visibleInst = (arr) => (arr?.inst || []).filter((x) => !x.hidden);
const userName = (uid) => state.db.users.find((u) => u.id === uid)?.name || '';
const instAbbr = (n) => {
  const w = n.trim().split(/\s+/), d = /\d+/.exec(n);
  return (d ? w[0][0] + d[0] : w.length > 1 ? w[0][0] + w[1][0] : w[0].slice(0, 2)).toUpperCase();
};
const instShort = (n) => { const w = n.trim().split(/\s+/); const t = w.length > 1 && !/^\d+$/.test(w[w.length - 1]) ? w[w.length - 1] : n; return t.length > 8 ? t.slice(0, 7) + '…' : t; };
function myInstIds(arr) {
  const list = visibleInst(arr);
  if (!list.length || !state.user) return [];
  const own = list.filter((x) => x.who === state.user.id).map((x) => x.id);
  if (own.length) return own;
  const roles = fold(state.user.role || '').split(/[,;/]|\sy\s/).map((r) => r.trim()).filter(Boolean);
  const out = new Set();
  for (const r of roles) {
    const c = list.filter((x) => !x.who && fold(x.name).split(/\s+/)[0] === r.split(/\s+/)[0]);
    if (c.length === 1) out.add(c[0].id); // si hay dos guitarras sin asignar, no adivina
  }
  return [...out];
}
function decorateArr(arr, secs, songId) {
  const leg = $('#legend'), body = $('#sbody');
  if (!leg) return;
  if (!visibleInst(arr).length) {
    leg.hidden = !isAdmin();
    leg.innerHTML = isAdmin() ? `<a class="lg add" href="#/song/${songId}/arr${location.hash.includes('?') ? '?' + location.hash.split('?')[1] : ''}">${I.layers}Armar arreglo</a>` : '';
    return;
  }
  const mineIds = myInstIds(arr);
  const view = mineIds.length && (state.prefs.arrView || 'mine') === 'mine' ? 'mine' : 'all';
  const shown = view === 'mine' ? visibleInst(arr).filter((x) => mineIds.includes(x.id)) : visibleInst(arr);
  const plays = (x, i) => (arr.parts[x.id] || []).includes(i);
  leg.hidden = false;
  leg.innerHTML = shown.map((x) => `<span class="lg"><b style="background:${x.color}"></b>${esc(x.name)}${x.who ? ` · ${esc(userName(x.who))}` : ''}${view === 'mine' ? ' · vos' : ''}</span>`).join('')
    + (mineIds.length ? `<button class="lg sw" data-act="arrView">${view === 'mine' ? 'Ver todos' : 'Solo lo mío'}</button>` : '');
  const blocks = $$('.blk', body);
  blocks.forEach((b, k) => {
    const i = +b.dataset.i;
    b.classList.add('arr');
    b.style.setProperty('--gw', shown.length * 7 + 9 + 'px');
    b.insertAdjacentHTML('afterbegin', `<div class="bars" aria-hidden="true">${shown.map((x) => `<i style="background:${x.color}"${plays(x, i) ? '' : ' class="off"'}></i>`).join('')}</div>`);
    if (view !== 'mine') return;
    const on = shown.some((x) => plays(x, i));
    b.classList.add(on ? 'mine-on' : 'mine-off');
    if (!on) {
      const tag = '<span class="tacet">No tocás</span>';
      const h = b.querySelector('.sec');
      if (h) h.insertAdjacentHTML('afterend', tag); else b.querySelector('.bars').insertAdjacentHTML('afterend', tag);
      const nb = blocks[k + 1];
      if (nb && shown.some((x) => plays(x, +nb.dataset.i))) b.insertAdjacentHTML('afterend', `<div class="enter">▼ Entrás en ${esc(secs[+nb.dataset.i]?.label || 'la parte siguiente')}</div>`);
    }
  });
}

const NOTE_COLORS = { yellow: 'Amarillo', blue: 'Celeste', green: 'Verde', pink: 'Rosa' };
const stripChords = (t) => String(t || '').replace(/\[[^\]]*\]/g, '').replace(/\s+/g, ' ').trim();
const lineSnip = (content, ln) => stripChords(String(content).split('\n')[ln] || '').slice(0, 60);
function applyNotes(songId, content) {
  const notes = S.getNotes(state.user.id, songId);
  const badge = $('#nbadge');
  if (badge) badge.textContent = notes.length || '';
  if (!notes.length) return;
  const body = $('#sbody');
  const src = String(content).split('\n');
  for (const n of notes) {
    let el = null;
    if (n.sec != null) el = body.querySelector(`.sec[data-sec="${n.sec}"]`);
    else {
      let ln = n.ln;
      // Si la canción cambió, re-ubica la nota buscando el mismo renglón
      if (n.snip && stripChords(src[ln] || '').slice(0, 60) !== n.snip) {
        const j = src.findIndex((l) => stripChords(l).slice(0, 60) === n.snip);
        if (j >= 0) ln = j;
      }
      el = body.querySelector(`[data-ln="${ln}"]`);
    }
    if (!el) continue;
    if (n.hl) el.classList.add('hl', 'hl-' + (n.color || 'yellow'));
    if (n.text) el.insertAdjacentHTML('afterend', `<div class="note n-${n.color || 'yellow'}" data-note="${n.id}">${esc(n.text)}</div>`);
  }
}
function openNote(songId, noteId, anchor, after) {
  const list = S.getNotes(state.user.id, songId);
  const n = noteId ? list.find((x) => x.id === noteId) : { id: S.uid(), ...anchor, text: '', color: 'yellow', hl: false };
  if (!n) return;
  let color = n.color || 'yellow';
  openSheet(noteId ? 'Editar nota' : 'Nueva nota', () => `
    <p class="note-anchor">${n.sec != null ? 'Sección: ' : ''}<b>${esc(n.snip || '')}</b></p>
    <textarea id="ntext" rows="3" placeholder="Ej.: entrar suave · rasgueo abajo · repetir 2 veces">${esc(n.text || '')}</textarea>
    <div class="ctl col"><span>Color</span><div class="seg">${Object.entries(NOTE_COLORS).map(([k, v]) => `<button class="${k === color ? 'on' : ''}" data-act="ncolor" data-c="${k}"><i class="sw-dot n-${k}"></i>${v}</button>`).join('')}</div></div>
    ${n.sec == null ? `<label class="check"><input type="checkbox" id="nhl" ${n.hl ? 'checked' : ''}> Resaltar este renglón</label>` : ''}
    <div class="form-actions">
      ${noteId ? '<button class="btn danger" data-act="ndel">Borrar</button>' : ''}
      <button class="btn primary grow" data-act="nsave">Guardar nota</button>
    </div>`, (root) => { const t = $('#ntext', root); if (!noteId) setTimeout(() => t.focus(), 250); });
  ACT.ncolor = (el) => {
    const txt = $('#ntext').value, hl = $('#nhl')?.checked;
    color = el.dataset.c; n.text = txt; n.hl = hl; refreshSheet();
  };
  ACT.nsave = () => {
    n.text = $('#ntext').value.trim();
    n.hl = !!$('#nhl')?.checked;
    n.color = color;
    const rest = list.filter((x) => x.id !== n.id);
    if (n.text || n.hl) rest.push(n);
    S.setNotes(state.user.id, songId, rest);
    closeSheet(); after(); toast('Nota guardada ✓', 'ok');
  };
  ACT.ndel = () => { S.setNotes(state.user.id, songId, list.filter((x) => x.id !== n.id)); closeSheet(); after(); toast('Nota borrada'); };
}

function viewArr(id, q) {
  const song = songById(id);
  if (!song) return viewSongs();
  const svc = q.svc ? state.db.services.find((s) => s.id === q.svc) : null;
  const idx = svc ? +q.i || 0 : -1;
  const item = svc?.songs[idx];
  const secs = C.songSections(song.content);
  const qs = location.hash.includes('?') ? '?' + location.hash.split('?')[1] : '';
  let scope = item && (item.arr || !song.arr) ? 'svc' : 'song';
  const withTeam = (arr) => {
    const e = structuredClone(arr || { inst: [], parts: {} });
    e.parts ||= {};
    // Siempre están los instrumentos del equipo: los principales visibles, los demás ocultos
    for (const t of teamInsts()) {
      if (e.inst.some((x) => x.id === t.id || fold(x.name) === fold(t.name))) continue;
      e.inst.push({ id: t.id, name: t.name, who: t.who || '', color: t.color, hidden: arr ? true : !t.main });
      e.parts[t.id] = secs.map((s) => s.i);
    }
    return e;
  };
  let ed = withTeam((scope === 'svc' ? item?.arr || song.arr : song.arr) || null);
  const has = (x, i) => (ed.parts[x.id] || []).includes(i);
  const set = (x, i, v) => { const a = new Set(ed.parts[x.id] || []); v ? a.add(i) : a.delete(i); ed.parts[x.id] = [...a].sort((p, r) => p - r); };

  const draw = () => {
    $('#scope') && ($('#scope').innerHTML = `<button class="${scope === 'svc' ? 'on' : ''}" data-act="scope" data-v="svc">Solo este servicio</button><button class="${scope === 'song' ? 'on' : ''}" data-act="scope" data-v="song">Siempre en esta canción</button>`);
    $('#instrow').innerHTML = ed.inst.map((x) => `<span class="chip inst${x.hidden ? ' off' : ''}"><button data-act="instEye" data-k="${x.id}" aria-label="${x.hidden ? 'Mostrar' : 'Ocultar'} ${esc(x.name)}">${x.hidden ? I.eyeOff : I.eye}</button><button data-act="instEdit" data-k="${x.id}"><b style="background:${x.color}"></b>${esc(x.name)}${x.who ? ` <small>${esc(userName(x.who))}</small>` : ''}</button></span>`).join('')
      + `<button class="chip add" data-act="instAdd">${I.plus}Otro</button>`;
    const vis = ed.inst.filter((x) => !x.hidden);
    $('#grid').innerHTML = !vis.length
      ? '<p class="muted pad center">Todos los instrumentos están ocultos. Tocá el ojito de los que tocan.</p>'
      : `<div class="mx-wrap"><table class="mx"><tr><th></th>${vis.map((x) => `<th data-act="colTog" data-k="${x.id}"><b style="background:${x.color}">${esc(instAbbr(x.name))}</b>${esc(instShort(x.name))}</th>`).join('')}</tr>
        ${secs.map((s) => `<tr><td><b>${esc(s.label)}</b><small>${esc(s.preview)}</small></td>${vis.map((x) => `<td><button class="dot${has(x, s.i) ? ' on' : ''}" style="--c:${x.color}" data-act="tog" data-k="${x.id}" data-i="${s.i}" aria-label="${esc(x.name)} en ${esc(s.label)}"></button></td>`).join('')}</tr>`).join('')}
      </table></div>`;
  };
  const body = `
    <h2 class="arr-t">${esc(songLabel(song))}</h2>
    <p class="muted m0">${svc ? esc(fmtDate(svc.date)) + ' · ' : ''}tocá un círculo para marcar quién toca</p>
    ${item ? '<div class="seg scope" id="scope"></div>' : ''}
    <div class="inst-row" id="instrow"></div>
    <p class="hint m0">Tocá el ojito para ocultar los instrumentos que no están en esta canción.</p>
    <div id="grid"></div>
    <p class="hint">Mantené apretado un círculo para marcar o desmarcar desde ahí hasta el final. Tocá el nombre de un instrumento (arriba de la columna) para marcarlo en toda la canción.</p>`;
  shell({
    title: 'Arreglo', back: `#/song/${id}${qs}`, body,
    bar: `<nav class="bar"><button class="bbtn" data-act="arrClear">Quitar</button><button class="bbtn accent wide" data-act="arrSave">Guardar arreglo</button></nav>`,
  });
  draw();

  let longDone = false, timer = 0;
  const grid = $('#grid');
  grid.addEventListener('pointerdown', (e) => {
    const d = e.target.closest('.dot');
    if (!d) return;
    longDone = false;
    timer = setTimeout(() => {
      longDone = true;
      const x = ed.inst.find((y) => y.id === d.dataset.k), i = +d.dataset.i, v = !has(x, i);
      secs.filter((s) => s.i >= i).forEach((s) => set(x, s.i, v));
      navigator.vibrate?.(25);
      draw();
      toast(v ? `${x.name}: desde ${secs[i].label} hasta el final` : `${x.name}: sin tocar desde ${secs[i].label}`);
    }, 450);
  });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => grid.addEventListener(ev, () => clearTimeout(timer)));
  grid.addEventListener('contextmenu', (e) => e.preventDefault());
  ACT.tog = (el) => {
    if (longDone) { longDone = false; return; }
    const x = ed.inst.find((y) => y.id === el.dataset.k);
    set(x, +el.dataset.i, !has(x, +el.dataset.i));
    draw();
  };
  ACT.colTog = (el) => {
    const x = ed.inst.find((y) => y.id === el.dataset.k);
    const all = secs.every((s) => has(x, s.i));
    secs.forEach((s) => set(x, s.i, !all));
    draw();
  };
  ACT.scope = (el) => {
    scope = el.dataset.v;
    const stored = scope === 'svc' ? item?.arr : song.arr;
    if (stored) ed = withTeam(stored);
    draw();
  };
  const instSheet = (x) => {
    const isNew = !x;
    const used = new Set(ed.inst.map((y) => y.name));
    let color = x?.color || ARR_COLORS.find((c) => !ed.inst.some((y) => y.color === c)) || ARR_COLORS[ed.inst.length % ARR_COLORS.length];
    openSheet(isNew ? 'Agregar instrumento' : 'Instrumento', () => `
      ${isNew ? `<div class="pick-chips">${INST_CATALOG.filter((n) => !used.has(n)).map((n) => `<button class="chip" data-act="instPick" data-n="${esc(n)}">${esc(n)}</button>`).join('')}</div><div class="or"><span>u otro nombre</span></div>` : ''}
      <label>Nombre<input id="iname" value="${esc(x?.name || '')}" placeholder="Ej.: Guitarra acústica"></label>
      <label>Quién lo toca <small class="muted">(opcional: así le aparece resaltado)</small><select id="iwho"><option value="">—</option>${state.db.users.map((u) => `<option value="${u.id}" ${x?.who === u.id ? 'selected' : ''}>${esc(u.name)}${u.role ? ' · ' + esc(u.role) : ''}</option>`).join('')}</select></label>
      <div class="ctl col"><span>Color</span><div class="swatches">${ARR_COLORS.map((c) => `<button class="swatch${c === color ? ' on' : ''}" style="background:${c}" data-act="icolor" data-c="${c}" aria-label="Color"></button>`).join('')}</div></div>
      <div class="form-actions">${isNew ? '' : '<button class="btn danger" data-act="instDel">Quitar</button>'}<button class="btn primary grow" data-act="instOk">${isNew ? 'Agregar' : 'Listo'}</button></div>`);
    const val = () => ({ name: $('#iname').value.trim(), who: $('#iwho').value });
    ACT.icolor = (el) => { const v = val(); color = el.dataset.c; refreshSheet(); $('#iname').value = v.name; $('#iwho').value = v.who; };
    const commitInst = (name, who) => {
      if (!name) return toast('Poné un nombre', 'err');
      if (isNew) {
        const nx = { id: S.uid(), name, color, who };
        ed.inst.push(nx);
        ed.parts[nx.id] = secs.map((s) => s.i);
      } else Object.assign(x, { name, color, who });
      closeSheet(); draw();
    };
    ACT.instPick = (el) => commitInst(el.dataset.n, $('#iwho').value);
    ACT.instOk = () => { const v = val(); commitInst(v.name, v.who); };
    ACT.instDel = () => { ed.inst = ed.inst.filter((y) => y.id !== x.id); delete ed.parts[x.id]; closeSheet(); draw(); };
  };
  ACT.instAdd = () => instSheet(null);
  ACT.instEye = (el) => { const x = ed.inst.find((y) => y.id === el.dataset.k); x.hidden = !x.hidden; draw(); };
  ACT.instEdit = (el) => instSheet(ed.inst.find((y) => y.id === el.dataset.k));
  ACT.arrSave = async () => {
    const data = ed.inst.some((x) => !x.hidden) ? { ...ed, sig: secs.map((s) => s.label).join('|') } : null;
    const ref = state.db.songs.find((x) => x.id === id);
    if (scope === 'svc' && item) {
      if (data) item.arr = data; else delete item.arr;
      touch(svc);
    } else {
      if (data) ref.arr = data; else delete ref.arr;
      touch(ref);
      if (item?.arr) { delete item.arr; touch(svc); }
    }
    location.hash = `#/song/${id}${qs}`;
    await commit('Arreglo guardado');
  };
  ACT.arrClear = async () => {
    if (!confirm(scope === 'svc' ? '¿Quitar el arreglo de este servicio?' : '¿Quitar el arreglo de esta canción?')) return;
    ed = { inst: [], parts: {} };
    await ACT.arrSave();
  };
}

function viewSong(id, q) {
  const ctx0 = songCtx(id, q);
  if (!ctx0) return shell({ title: 'Canción', back: '#/songs', body: '<div class="empty"><p>Canción no encontrada.</p></div>' });
  const { song, svc, idx } = ctx0;
  const total = svc ? svc.songs.length : 0;
  const link = (j) => {
    const x = svc?.songs[j];
    return x && songById(x.songId) ? `#/song/${x.songId}?svc=${svc.id}&i=${j}` : '';
  };
  const prev = svc ? link(idx - 1) : '';
  const next = svc ? link(idx + 1) : '';
  const nextSong = next ? songById(svc.songs[idx + 1].songId) : null;
  const back = svc ? `#/s/${svc.id}` : '#/songs';

  const bar = `
    <nav class="bar" aria-label="Controles">
      ${svc ? `<a class="bbtn ${prev ? '' : 'off'}" href="${prev || '#'}" ${prev ? '' : 'aria-disabled="true" data-act="noop"'} aria-label="Canción anterior">${I.back}</a>` : ''}
      <button class="bbtn key" data-act="keySheet" aria-label="Tono"><small>Tono</small><b id="kbtn"></b></button>
      <button class="bbtn" data-act="viewSheet" aria-label="Tamaño y vista"><span class="aa">Aa</span></button>
      <button class="bbtn" data-act="auto" id="autobtn" aria-label="Desplazamiento automático">${I.play}</button>
      <button class="bbtn accent" data-act="pgdown" id="pgbtn" aria-label="Bajar">${I.down}</button>
      ${svc ? `<a class="bbtn ${next ? '' : 'off'}" href="${next || '#'}" ${next ? '' : 'aria-disabled="true" data-act="noop"'} aria-label="Canción siguiente">${I.next}</a>` : ''}
    </nav>`;

  const body = `
    <article class="song" id="song">
      <header class="song-head">
        <h2>${song.num ? `<span class="snum">${esc(song.num)}</span>` : ''}${esc(song.title)}</h2>
        <p class="song-meta" id="smeta"></p>
      </header>
      <div class="legend" id="legend" hidden></div>
      <div class="song-body" id="sbody"></div>
      <footer class="song-end">
        ${nextSong ? `<a class="btn primary big block" href="${next}">Siguiente: ${esc(nextSong.title)} ${I.next}</a>` : svc ? '<p class="muted center">Fin del servicio 🙌</p>' : ''}
      </footer>
    </article>`;

  shell({
    title: svc ? `<span class="pos">${idx + 1}/${total}</span>` : '',
    back,
    actions: `<button class="ibtn" data-act="shareSong" aria-label="Compartir canción">${I.share}</button><button class="ibtn" data-act="songMenu" aria-label="Más opciones">${I.more}</button>`,
    body: body + `<button class="penfab" data-act="noteMode" aria-label="Notas" id="penfab">${I.pen}<span class="nb" id="nbadge"></span></button>`,
    bar,
    cls: 'song-view',
  });

  let noteMode = false;
  const paint = () => {
    const ctx = songCtx(id, q);
    const p = state.prefs;
    const el = $('#song');
    el.className = `song mode-${p.mode} ${p.box ? 'box' : 'nobox'} cols-${p.cols}${p.dense ? ' dense' : ''}${noteMode ? ' notemode' : ''}`;
    $('#sbody').innerHTML = songHTML(ctx);
    decorateArr(effArr(song, svc, idx), C.songSections(ctx.content), id);
    applyNotes(id, ctx.content);
    $('#kbtn').textContent = keyLabel(ctx.target) + (ctx.capo ? ` · c${ctx.capo}` : '');
    const meta = [
      song.artist ? esc(song.artist) : '',
      hasChords(ctx.content) ? `<span class="pill">Tono ${esc(keyLabel(ctx.target))}</span>` : '<span class="pill">Sin acordes</span>',
      ctx.capo ? `<span class="pill">Capo ${ctx.capo} · formas de ${esc(keyLabel(ctx.shapeKey))}</span>` : '',
      ctx.mine ? '<span class="pill acc">Mi versión</span>' : '',
      song.bpm ? `${song.bpm} BPM` : '',
      svc?.songs[idx]?.notes ? `<span class="pill note">${esc(svc.songs[idx].notes)}</span>` : '',
    ].filter(Boolean);
    $('#smeta').innerHTML = meta.join(' ');
    return ctx;
  };
  paint();
  requestWake();

  // ---- Notas ----
  ACT.noteMode = () => {
    noteMode = !noteMode;
    $('#penfab').classList.toggle('on', noteMode);
    $('#notebar')?.remove();
    if (noteMode) document.body.insertAdjacentHTML('beforeend', `<div class="notebar" id="notebar"><span>Tocá un renglón o una sección para anotar</span><button class="btn sm" data-act="noteMode">Listo</button></div>`);
    paint();
  };
  $('#sbody').addEventListener('click', (e) => {
    const n = e.target.closest('[data-note]');
    if (n) return openNote(id, n.dataset.note, null, paint);
    if (!noteMode) return;
    const sec = e.target.closest('.sec');
    const ln = e.target.closest('[data-ln]');
    if (sec) openNote(id, null, { sec: +sec.dataset.sec, snip: sec.textContent }, paint);
    else if (ln) openNote(id, null, { ln: +ln.dataset.ln, snip: lineSnip(songCtx(id, q).content, +ln.dataset.ln) }, paint);
  });
  ACT.arrView = () => { savePrefs({ arrView: (state.prefs.arrView || 'mine') === 'mine' ? 'all' : 'mine' }); paint(); };

  // Página / auto-scroll
  const pgIcon = () => { const b = $('#pgbtn'); if (b) b.innerHTML = atBottom() ? I.up : I.down; };
  state.onScroll = () => pgIcon();
  window.addEventListener('scroll', state.onScroll, { passive: true });
  ACT.noop = () => {};
  ACT.pgdown = () => pageMove(atBottom() ? -Infinity : 1);
  ACT.auto = () => toggleScroll();

  state.onKey = (e) => {
    if (['PageDown', 'ArrowDown', ' ', 'Enter'].includes(e.key)) { e.preventDefault(); pageMove(1); }
    else if (['PageUp', 'ArrowUp'].includes(e.key)) { e.preventDefault(); pageMove(-1); }
    else if (e.key === 'ArrowRight' && next) location.hash = next;
    else if (e.key === 'ArrowLeft' && prev) location.hash = prev;
  };

  // Hoja de tono
  ACT.keySheet = () => openSheet('Tono', () => {
    const ctx = songCtx(id, q);
    if (!hasChords(ctx.content)) return '<p class="muted pad center">Esta canción todavía no tiene acordes cargados.</p>';
    const keys = ctx.minor ? C.MINOR_KEYS : C.MAJOR_KEYS;
    return `
      <div class="keynow"><b>${esc(keyLabel(ctx.target))}</b>
        <small>Original ${esc(keyLabel(ctx.songKey))}${ctx.svcKey ? ` · Servicio ${esc(keyLabel(ctx.svcKey))}` : ''}${ctx.mine?.key ? ` · Mío ${esc(keyLabel(ctx.mine.key))}` : ''}</small></div>
      <div class="row3">
        <button class="btn big" data-act="semi" data-d="-1" aria-label="Bajar medio tono">−½</button>
        <button class="btn big" data-act="setkey" data-k="${ctx.songKey}">Original</button>
        <button class="btn big" data-act="semi" data-d="1" aria-label="Subir medio tono">+½</button>
      </div>
      ${ctx.svcKey ? `<button class="btn ghost block" data-act="setkey" data-k="${ctx.svcKey}">Usar tono del servicio (${esc(keyLabel(ctx.svcKey))})</button>` : ''}
      <div class="keygrid">${keys.map((k) => `<button class="${k === ctx.target ? 'on' : ''}" data-act="setkey" data-k="${k}">${esc(keyLabel(k))}</button>`).join('')}</div>
      <div class="capo">
        <span>Capo</span>
        <button class="btn" data-act="capo" data-d="-1" aria-label="Bajar capo">−</button>
        <b>${ctx.capo || '0'}</b>
        <button class="btn" data-act="capo" data-d="1" aria-label="Subir capo">+</button>
        <small>${ctx.capo ? `Formas de ${esc(keyLabel(ctx.shapeKey))}` : 'Sin capo'}</small>
      </div>
      <button class="btn primary block" data-act="saveKey">Guardar como mi tono</button>
      ${isAdmin() && ctx.target !== ctx.songKey ? `<button class="btn block admin-all" data-act="saveKeyAll">${I.cloud}Cambiar el tono original a ${esc(keyLabel(ctx.target))} para todos</button>` : ''}
      ${ctx.mine?.key || ctx.mine?.capo ? '<button class="btn ghost block" data-act="clearKey">Quitar mi tono guardado</button>' : ''}
      <p class="hint">Los cambios se ven al instante. “Guardar como mi tono” lo deja fijo solo para vos.</p>`;
  });
  const upd = () => { paint(); refreshSheet(); };
  ACT.semi = (el) => { const c = songCtx(id, q); state.live.key = C.shiftKey(c.target, +el.dataset.d); upd(); };
  ACT.setkey = (el) => { state.live.key = el.dataset.k; upd(); };
  ACT.capo = (el) => { const c = songCtx(id, q); state.live.capo = Math.min(11, Math.max(0, c.capo + +el.dataset.d)); upd(); };
  ACT.saveKey = () => { const c = songCtx(id, q); S.setMine(state.user.id, id, { key: c.target, capo: c.capo }); upd(); toast('Tono guardado en tu versión', 'ok'); };
  ACT.saveKeyAll = async () => {
    const c = songCtx(id, q);
    const from = C.parseKey(song.key || C.guessKey(song.content)), to = C.parseKey(c.target);
    if (!from || !to) return;
    if (!confirm(`¿Cambiar el tono original de “${song.title}” de ${keyLabel(song.key)} a ${keyLabel(c.target)} para todos los músicos?`)) return;
    const semis = (to.idx - from.idx + 12) % 12;
    const ref = state.db.songs.find((x) => x.id === id);
    ref.content = C.transposeText(ref.content, semis, C.prefersFlat(to.idx, to.minor));
    ref.key = C.keyName(to.idx, to.minor);
    touch(ref);
    Object.assign(song, ref);
    state.live.key = null;
    upd();
    await commit(`Tono original: ${keyLabel(ref.key)}`);
  };
  ACT.clearKey = () => {
    const m = S.getMine(state.user.id, id);
    if (m?.content) S.setMine(state.user.id, id, { key: null, capo: 0 }); else S.setMine(state.user.id, id, null);
    state.live.key = null; state.live.capo = null; upd(); toast('Listo');
  };

  // Hoja de vista
  ACT.viewSheet = () => openSheet('Vista', () => prefsControls(true));
  bindPrefActs(() => { paint(); refreshSheet(); });

  ACT.shareSong = () => shareItem('song', song, songLabel(song), `${songLabel(song)}${song.artist ? ' — ' + song.artist : ''}${song.key ? ` (Tono ${song.key})` : ''}`);

  // Menú
  ACT.songMenu = () => openSheet(song.title, () => `
    <a class="menu-item" href="#/song/${id}/mine${location.hash.includes('?') ? '?' + location.hash.split('?')[1] : ''}">${I.edit}<span><b>Editar mi versión</b><small>Cambiá acordes o letra solo para vos</small></span></a>
    ${S.getMine(state.user.id, id) ? `<button class="menu-item" data-act="resetMine">${I.trash}<span><b>Volver a la versión original</b><small>Borra tu tono y tus cambios</small></span></button>` : ''}
    <button class="menu-item" data-act="noteMenu">${I.pen}<span><b>Mis notas</b><small>Notas y resaltados solo para vos, sin tocar la canción</small></span></button>
    ${isAdmin() ? `<a class="menu-item" href="#/song/${id}/arr${location.hash.includes('?') ? '?' + location.hash.split('?')[1] : ''}">${I.layers}<span><b>Arreglo: quién toca</b><small>Marcá en qué partes entra cada instrumento</small></span></a>
    <a class="menu-item" href="#/song/${id}/edit">${I.gear}<span><b>Editar canción (para todos)</b><small>Solo administradores</small></span></a>` : ''}`);
  ACT.noteMenu = () => { closeSheet(); ACT.noteMode(); };
  ACT.resetMine = () => {
    if (!confirm('¿Borrar tu versión de esta canción?')) return;
    S.setMine(state.user.id, id, null);
    state.live.key = null; state.live.capo = null;
    closeSheet(); paint(); toast('Volviste a la original');
  };
}

// ---------- Controles de preferencias (reutilizados) ----------
function seg(name, val, opts) {
  return `<div class="seg" role="group">${opts.map(([v, l]) => `<button class="${String(val) === String(v) ? 'on' : ''}" data-act="pref" data-k="${name}" data-v="${v}">${l}</button>`).join('')}</div>`;
}
function prefsControls() {
  const p = state.prefs;
  return `
    <div class="ctl"><span>Tamaño de letra</span>
      <div class="stepper"><button class="btn" data-act="fs" data-d="-1" aria-label="Achicar">A−</button><b>${p.fs}</b><button class="btn" data-act="fs" data-d="1" aria-label="Agrandar">A+</button></div></div>
    <div class="ctl col"><span>Mostrar</span>${seg('mode', p.mode, [['full', 'Letra y acordes'], ['chords', 'Solo acordes'], ['lyrics', 'Solo letra']])}</div>
    <div class="ctl col"><span>Cifrado</span>${seg('latin', p.latin, [[false, 'Americano (C D E)'], [true, 'Latino (Do Re Mi)']])}</div>
    <div class="ctl col"><span>Acordes con recuadro</span>${seg('box', p.box, [[true, 'Sí'], [false, 'No']])}</div>
    <div class="ctl col"><span>Tema</span>${seg('theme', p.theme, [['dark', 'Oscuro'], ['light', 'Claro']])}</div>
    <div class="ctl col"><span>Vista de bajo <small>(en C/E muestra solo E)</small></span>${seg('bass', bassView(), [[true, 'Sí'], [false, 'No']])}</div>
    <div class="ctl col"><span>Columnas</span>${seg('cols', p.cols, [[1, '1 columna'], [2, '2 columnas']])}</div>
    <div class="ctl col"><span>Interlineado</span>${seg('dense', !!p.dense, [[false, 'Normal'], [true, 'Compacto']])}</div>
    <div class="ctl"><span>Velocidad de auto-scroll</span>
      <div class="stepper"><button class="btn" data-act="spd" data-d="-1" aria-label="Más lento">−</button><b>${p.speed}</b><button class="btn" data-act="spd" data-d="1" aria-label="Más rápido">+</button></div></div>`;
}
function bindPrefActs(after) {
  ACT.pref = (el) => {
    let v = el.dataset.v;
    if (v === 'true') v = true; else if (v === 'false') v = false; else if (/^\d+$/.test(v)) v = +v;
    savePrefs({ [el.dataset.k]: v });
    after();
  };
  ACT.fs = (el) => { savePrefs({ fs: Math.min(40, Math.max(12, state.prefs.fs + +el.dataset.d)) }); after(); };
  ACT.spd = (el) => { savePrefs({ speed: Math.min(10, Math.max(1, state.prefs.speed + +el.dataset.d)) }); after(); };
}

// ---------- Scroll, auto-scroll y pantalla encendida ----------
const atBottom = () => window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
function pageMove(dir) {
  if (dir === -Infinity) return window.scrollTo({ top: 0, behavior: 'smooth' });
  const h = window.innerHeight - 150; // descuenta barras
  window.scrollBy({ top: dir * Math.max(120, h * 0.85), behavior: 'smooth' });
}
const SPEEDS = [8, 12, 16, 21, 27, 34, 42, 52, 64, 80]; // px/s
function toggleScroll(force) {
  const sc = state.scroll;
  const on = force ?? !sc.on;
  sc.on = on;
  cancelAnimationFrame(sc.raf);
  const b = $('#autobtn');
  if (b) { b.innerHTML = on ? I.pause : I.play; b.classList.toggle('on', on); }
  if (!on) return;
  sc.last = 0; sc.acc = 0;
  const step = (t) => {
    if (!sc.on) return;
    if (sc.last) {
      sc.acc += SPEEDS[state.prefs.speed - 1] * Math.min(0.1, (t - sc.last) / 1000);
      const px = Math.floor(sc.acc);
      if (px >= 1) { window.scrollBy(0, px); sc.acc -= px; }
      if (atBottom()) return toggleScroll(false);
    }
    sc.last = t;
    sc.raf = requestAnimationFrame(step);
  };
  sc.raf = requestAnimationFrame(step);
}
function stopScroll() { if (state.scroll.on) toggleScroll(false); }

async function requestWake() {
  try { if ('wakeLock' in navigator) state.wake = await navigator.wakeLock.request('screen'); } catch { /* */ }
}
function releaseWake() { try { state.wake?.release(); } catch { /* */ } state.wake = null; }
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && $('#song')) requestWake();
});

// =====================================================================
// EDITORES
// =====================================================================
const HELP = `
  <details class="help"><summary>¿Cómo se escribe?</summary>
    <p>Acorde entre corchetes justo antes de la sílaba: <code>[G]Cuan gran[D/F#]de es Él</code></p>
    <p>Secciones con numeral: <code># Coro</code></p>
    <p>Línea solo de acordes: <code>[G] [D] [Em] [C] x2</code></p>
    <p>¿Tenés el texto con los acordes arriba de la letra? Pegalo tal cual y tocá <b>Convertir</b>.</p>
  </details>`;

function editorBlock(content) {
  return `
    <div class="ed-tabs seg" role="tablist">
      <button type="button" class="on" data-act="edTab" data-t="edit">Editar</button>
      <button type="button" data-act="edTab" data-t="prev">Vista previa</button>
    </div>
    <div class="ed-pane" id="pane-edit">
      <p class="hint m0">Pegá la canción con los acordes arriba de la letra (de La Cuerda, Cifra Club, WhatsApp, Word…) y cada acorde se ubica solo en su sílaba.</p>
      <div class="ed-tools">
        <button type="button" class="btn sm primary" data-act="edPaste">${I.paste}Pegar canción</button>
        <button type="button" class="btn sm" data-act="edConv">${I.sparkle}Convertir</button>
        <button type="button" class="btn sm" data-act="edCompact" title="Une renglones cortos de a dos">Unir renglones cortos</button>
        <button type="button" class="btn sm" data-act="edTr" data-d="-1" aria-label="Bajar medio tono">−½</button>
        <button type="button" class="btn sm" data-act="edTr" data-d="1" aria-label="Subir medio tono">+½</button>
      </div>
      <textarea name="content" id="ta" class="code" rows="18" spellcheck="false" autocapitalize="off" autocorrect="off">${esc(content)}</textarea>
      ${HELP}
    </div>
    <div class="ed-pane song ${state.prefs.box ? 'box' : 'nobox'} mode-full" id="pane-prev" hidden><div class="song-body" id="pv"></div></div>`;
}
function bindEditor(getKey, setKey, meta = null) {
  const ta = $('#ta');
  const preview = () => { $('#pv').innerHTML = C.renderSong(ta.value, { latin: state.prefs.latin }); };
  const showTab = (t) => {
    $$('.ed-tabs button').forEach((b) => b.classList.toggle('on', b.dataset.t === t));
    $('#pane-edit').hidden = t !== 'edit';
    $('#pane-prev').hidden = t !== 'prev';
    if (t === 'prev') preview();
  };
  ACT.edTab = (el) => showTab(el.dataset.t);
  const applyPaste = (txt, a = ta.selectionStart, b = ta.selectionEnd) => {
    const n = C.countChordLines(txt);
    let body = txt, m = {};
    const fresh = !ta.value.trim() || (a === 0 && b === ta.value.length);
    if (fresh) { m = C.extractMeta(txt); body = m.body; }
    const conv = C.textToChordPro(body);
    ta.value = ta.value.slice(0, a) + conv + ta.value.slice(b);
    if (meta && m.title && !meta.getTitle()) meta.setTitle(m.title);
    if (meta && m.artist && !meta.getArtist()) meta.setArtist(m.artist);
    const k = m.key || (fresh || !getKey() ? C.guessKey(ta.value) : '');
    if (k) setKey(k);
    toast(n ? `Ubiqué ${n} línea${n === 1 ? '' : 's'} de acordes en su sílaba ✓` : 'Pegado ✓', 'ok');
    if (n) showTab('prev');
  };
  ta.addEventListener('paste', (e) => {
    const txt = C.cleanText(e.clipboardData?.getData('text/plain'));
    if (!txt || !C.countChordLines(txt)) return; // texto normal: pegado común
    e.preventDefault();
    applyPaste(txt);
  });
  ACT.edPaste = async () => {
    let txt = '';
    try { txt = C.cleanText(await navigator.clipboard.readText()); } catch { /* sin permiso */ }
    if (!txt) { ta.focus(); return toast('Mantené apretado el cuadro de texto y elegí “Pegar”'); }
    applyPaste(txt, ta.selectionStart ?? ta.value.length, ta.selectionEnd ?? ta.value.length);
  };
  ACT.edConv = () => {
    const n = C.countChordLines(ta.value);
    if (!n) return toast('No encontré líneas de acordes arriba de la letra');
    applyPaste(ta.value, 0, ta.value.length);
  };
  ACT.edCompact = () => {
    const before = ta.value;
    ta.value = C.compactLines(C.textToChordPro(ta.value));
    const diff = before.split('\n').length - ta.value.split('\n').length;
    toast(diff > 0 ? `Uní ${diff} renglón${diff === 1 ? '' : 'es'} ✓ (tocá de nuevo para unir más)` : 'No hay renglones cortos para unir');
    if (diff > 0) showTab('prev');
  };
  ACT.edTr = (el) => {
    const k = getKey() || C.guessKey(ta.value);
    if (!k) return toast('No hay acordes para transponer');
    const nk = C.shiftKey(k, +el.dataset.d);
    const pk = C.parseKey(nk);
    ta.value = C.transposeText(ta.value, +el.dataset.d, C.prefersFlat(pk.idx, pk.minor));
    setKey(nk);
    toast('Tono: ' + keyLabel(nk));
  };
  return ta;
}

function viewSongEdit(id, q) {
  const orig = id ? songById(id) : null;
  const draft = q.draft != null ? state.drafts[+q.draft] : null;
  const s = orig ? { ...orig } : { id: S.uid(), title: '', artist: '', key: '', bpm: null, content: '', ...(draft || {}) };
  const minor = C.parseKey(s.key)?.minor;
  const body = `
    <form class="form" id="ef">
      <label>Título<input name="title" value="${esc(s.title)}" required></label>
      <label>Autor / referencia<input name="artist" value="${esc(s.artist)}" placeholder="Autor o cita (ej.: Salmo 100)"></label>
      <div class="row3">
        <label>Nº<input name="num" value="${esc(s.num || '')}" inputmode="numeric" placeholder="—"></label>
        <label>Tono <small class="muted">(transpone)</small><select name="key" id="ekey">${keyOptions(s.key, minor, 'Automático')}${keyOptions(s.key, !minor)}</select></label>
        <label>BPM<input name="bpm" type="number" inputmode="numeric" min="30" max="260" value="${esc(s.bpm || '')}"></label>
      </div>
      <label class="check"><input type="checkbox" name="trad" ${s.cat === 'tradicional' ? 'checked' : ''}> Canción tradicional (del cancionero)</label>
      ${editorBlock(s.content)}
      <div class="form-actions">
        ${orig ? `<button type="button" class="btn danger" data-act="delSong">${I.trash}Eliminar</button>` : ''}
        <button class="btn primary grow">Guardar canción</button>
      </div>
    </form>`;
  shell({ title: orig ? 'Editar canción' : 'Nueva canción', back: orig ? `#/song/${orig.id}` : '#/songs', body });
  const sel = $('#ekey');
  const fT = $('#ef [name=title]'), fA = $('#ef [name=artist]');
  bindEditor(() => sel.value, (k) => {
    if (![...sel.options].some((o) => o.value === k)) sel.insertAdjacentHTML('beforeend', `<option value="${k}">${k}</option>`);
    sel.value = k;
  }, { getTitle: () => fT.value.trim(), setTitle: (v) => { fT.value = v; }, getArtist: () => fA.value.trim(), setArtist: (v) => { fA.value = v; } });
  // Cambiar el tono en el selector transpone los acordes
  let prevKey = sel.value || C.guessKey($('#ta').value);
  sel.addEventListener('focus', () => { prevKey = sel.value || C.guessKey($('#ta').value); });
  sel.addEventListener('change', () => {
    const ta = $('#ta');
    const a = C.parseKey(prevKey), b = C.parseKey(sel.value);
    if (a && b && C.countChordLines(ta.value) === 0 && /\[[A-G]/.test(ta.value) && a.idx !== b.idx) {
      ta.value = C.transposeText(ta.value, (b.idx - a.idx + 12) % 12, C.prefersFlat(b.idx, b.minor));
      toast(`Acordes transpuestos de ${keyLabel(prevKey)} a ${keyLabel(sel.value)}`, 'ok');
      if (!$('#pane-prev').hidden) $('#pv').innerHTML = C.renderSong(ta.value, { latin: state.prefs.latin });
    }
    prevKey = sel.value || prevKey;
  });
  ACT.delSong = async () => {
    const used = state.db.services.filter((x) => x.songs.some((y) => y.songId === orig.id)).length;
    if (!confirm(`¿Eliminar “${orig.title}”?${used ? ` Está en ${used} servicio(s).` : ''}`)) return;
    state.db.songs = state.db.songs.filter((x) => x.id !== orig.id);
    tomb(orig.id);
    location.hash = '#/songs';
    await commit('Canción eliminada');
  };
  $('#ef').onsubmit = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const content = String(f.get('content')).replace(/\r/g, '').trim();
    const out = {
      ...s,
      title: String(f.get('title')).trim(),
      artist: String(f.get('artist')).trim(),
      num: String(f.get('num') || '').trim().toLowerCase().replace(/\s+/g, ''),
      cat: f.get('trad') ? 'tradicional' : '',
      key: f.get('key') || C.guessKey(content),
      bpm: Number(f.get('bpm')) || null,
      content: C.textToChordPro(content),
      updatedAt: Date.now(),
    };
    const i = state.db.songs.findIndex((x) => x.id === out.id);
    if (i >= 0) state.db.songs[i] = out; else state.db.songs.push(out);
    if (draft) state.drafts[+q.draft] = { ...draft, saved: out.id };
    location.hash = draft ? '#/import' : `#/song/${out.id}`;
    await commit('Canción guardada');
  };
}

function viewMine(id, q) {
  const ctx = songCtx(id, q);
  if (!ctx) return viewSongs();
  const k = C.parseKey(ctx.target) || { idx: 0, minor: false };
  const ck = C.parseKey(ctx.contentKey) || k;
  // Se edita en el tono que estás viendo (sin capo)
  const shown = C.transposeText(ctx.content, (k.idx - ck.idx + 12) % 12, C.prefersFlat(k.idx, k.minor));
  let key = ctx.target;
  const qs = location.hash.includes('?') ? '?' + location.hash.split('?')[1] : '';
  const body = `
    <form class="form" id="mf">
      <p class="hint">Estos cambios son solo para vos (${esc(state.user.name)}) y quedan guardados en este dispositivo. Estás editando en <b id="mk">${esc(keyLabel(key))}</b>.</p>
      ${editorBlock(shown)}
      <div class="form-actions">
        <a class="btn" href="#/song/${id}${qs}">Cancelar</a>
        <button class="btn primary grow">Guardar mi versión</button>
      </div>
    </form>`;
  shell({ title: 'Mi versión', back: `#/song/${id}${qs}`, body });
  bindEditor(() => key, (nk) => { key = nk; $('#mk').textContent = keyLabel(nk); });
  $('#mf').onsubmit = (e) => {
    e.preventDefault();
    const content = $('#ta').value.replace(/\r/g, '').trim();
    S.setMine(state.user.id, id, { content: C.textToChordPro(content), contentKey: key, key });
    state.live = { id: null };
    toast('Tu versión quedó guardada', 'ok');
    location.hash = `#/song/${id}${qs}`;
  };
}

// =====================================================================
// IMPORTAR
// =====================================================================
function viewImport() {
  const cfg = S.getCfg();
  const body = `
    <div class="card">
      <h2 class="h2 m0">${I.upload} Importar canciones</h2>
      <p class="muted">${cfg.claudeKey ? 'Subí una foto, captura, PDF o Word con los acordes arriba de la letra. Claude ubica cada acorde en su sílaba.' : 'Subí un Word o texto con los acordes arriba de la letra, o pegalo abajo. Cada acorde se ubica solo en su sílaba.'}</p>
      <label class="drop" for="imf">${I.upload}<span><b>${cfg.claudeKey ? 'Elegir archivo o sacar foto' : 'Elegir archivo'}</b><small id="fname">${cfg.claudeKey ? 'Foto, PDF, Word (.docx) o .txt' : 'Word (.docx) o texto (.txt)'}</small></span></label>
      <input type="file" id="imf" accept="${cfg.claudeKey ? 'image/*,.pdf,' : ''}.docx,.txt,.cho,.chordpro" hidden>
      <div class="or"><span>o pegá el texto</span></div>
      <textarea id="imt" class="code" rows="8" spellcheck="false" placeholder="G            D/F#&#10;Cuan grande es Él…"></textarea>
      <button class="btn primary big block" data-act="imGo" id="imgo">${I.sparkle}Extraer acordes</button>
      <div id="imst" class="status" aria-live="polite"></div>
    </div>
    <div id="imres" class="list"></div>`;
  shell({ title: 'Importar', back: '#/songs', body });
  let file = null;
  $('#imf').onchange = (e) => { file = e.target.files[0] || null; if (file) $('#fname').textContent = file.name; };

  const paintDrafts = () => {
    $('#imres').innerHTML = state.drafts.map((d, i) => `
      <div class="card draft">
        <div class="draft-h"><b>${esc(d.title)}</b><span class="keyb">${esc(keyLabel(d.key))}</span></div>
        <div class="song box mode-full mini-prev"><div class="song-body">${C.renderSong(d.content.split('\n').slice(0, 9).join('\n'), { latin: state.prefs.latin })}</div></div>
        ${d.saved
          ? `<a class="btn block" href="#/song/${d.saved}">Guardada ✓ · Ver</a>`
          : `<div class="row2"><a class="btn" href="#/song/new?draft=${i}">${I.edit}Revisar</a><button class="btn primary" data-act="imSave" data-i="${i}">Guardar</button></div>`}
      </div>`).join('');
  };
  paintDrafts();

  ACT.imGo = async () => {
    const text = $('#imt').value;
    if (!file && !text.trim()) return toast('Elegí un archivo o pegá el texto', 'err');
    const btn = $('#imgo'), st = $('#imst');
    btn.disabled = true;
    st.innerHTML = '<span class="spin"></span> Procesando…';
    try {
      const songs = await extractSongs({ file, text: file ? '' : text }, S.getCfg(), (m) => { st.innerHTML = `<span class="spin"></span> ${esc(m)}`; });
      if (!songs.length) throw new Error('No encontré canciones en el documento');
      state.drafts = [...songs, ...state.drafts.filter((d) => !d.saved)];
      st.textContent = `Encontré ${songs.length} canción${songs.length === 1 ? '' : 'es'}. Revisalas y guardalas.`;
      paintDrafts();
      $('#imres').scrollIntoView({ behavior: 'smooth' });
    } catch (e) {
      st.innerHTML = `<span class="err">${esc(e.message)}</span>`;
    } finally {
      btn.disabled = false;
    }
  };
  ACT.imSave = async (el) => {
    const d = state.drafts[+el.dataset.i];
    const out = { id: S.uid(), title: d.title, artist: d.artist || '', key: d.key, bpm: d.bpm || null, content: d.content, updatedAt: Date.now() };
    state.db.songs.push(out);
    d.saved = out.id;
    paintDrafts();
    await commit('Canción guardada');
  };
}

// =====================================================================
// AJUSTES
// =====================================================================
function viewSettings() {
  const cfg = S.getCfg();
  const u = state.user;
  const adminHTML = !isAdmin() ? '' : `
    <h2 class="h2">Músicos</h2>
    <div class="card">
      <div class="list tight">${state.db.users.map((x) => `
        <button class="user-row" data-act="editUser" data-id="${x.id}">
          <span class="av">${esc(initials(x.name))}</span>
          <span class="meta"><b>${esc(x.name)}</b><small>${esc(x.role || '')}${x.admin ? ' · admin' : ''}</small></span>${I.edit}
        </button>`).join('')}</div>
      <button class="btn ghost block" data-act="editUser" data-id="">${I.plus}Agregar músico</button>
    </div>

    <h2 class="h2">Instrumentos del equipo</h2>
    <div class="card">
      <p class="muted m0">Son los que aparecen al armar un arreglo. Los principales salen visibles y los demás, ocultos.</p>
      <div class="list tight">${teamInsts().map((x) => `
        <button class="user-row" data-act="teamEdit" data-id="${x.id}">
          <span class="av" style="background:${x.color}">${esc(instAbbr(x.name))}</span>
          <span class="meta"><b>${esc(x.name)}</b><small>${esc([userName(x.who), x.main ? 'principal' : 'oculto por defecto'].filter(Boolean).join(' · '))}</small></span>${I.edit}
        </button>`).join('')}</div>
      <button class="btn ghost block" data-act="teamEdit" data-id="">${I.plus}Agregar instrumento</button>
    </div>

    <h2 class="h2">Publicación en GitHub</h2>
    <div class="card">
      <p class="muted">Para que todos vean las canciones y servicios, se guardan en el repo <b>${esc(cfg.owner)}/${esc(cfg.repo)}</b>. El token queda solo en este dispositivo.</p>
      <label>Token de GitHub<input id="ght" type="password" value="${esc(cfg.ghToken)}" placeholder="github_pat_…" autocomplete="off"></label>
      <details class="help"><summary>¿Cómo creo el token?</summary>
        <ol><li>Entrá a <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">github.com → Fine-grained token</a>.</li>
        <li>Repository access: <b>Only select repositories → ${esc(cfg.repo)}</b>.</li>
        <li>Permissions → Repository → <b>Contents: Read and write</b>.</li>
        <li>Generate token, copialo y pegalo acá.</li></ol>
      </details>
      <div class="row2"><button class="btn" data-act="ghSave">Guardar y probar</button><button class="btn primary" data-act="publish">${I.cloud}Publicar ahora</button></div>
      <button class="btn ghost block" data-act="regen">${I.share}Regenerar todas las miniaturas para compartir</button>
      <p class="hint">${state.db._dirty ? '⚠️ Hay cambios sin publicar.' : 'Todo publicado.'}</p>
    </div>

    <h2 class="h2">Claude (importar acordes)</h2>
    <div class="card">
      <p class="muted">Se usa para leer fotos, PDF y Word. Conseguí una clave en <a href="https://console.anthropic.com/settings/keys" target="_blank" rel="noopener">console.anthropic.com</a>. Queda solo en este dispositivo.</p>
      <label>Clave de API<input id="ck" type="password" value="${esc(cfg.claudeKey)}" placeholder="sk-ant-…" autocomplete="off"></label>
      <label>Modelo<input id="cm" value="${esc(cfg.model)}"></label>
      <button class="btn block" data-act="clSave">Guardar</button>
    </div>`;

  const body = `
    <div class="card user-card">
      <span class="av lg">${esc(initials(u.name))}</span>
      <span class="meta"><b>${esc(u.name)}</b><small>${esc(u.role || '')}${u.admin ? ' · administrador' : ''}</small></span>
      <button class="btn sm" data-act="logout">Salir</button>
    </div>
    <h2 class="h2">Pantalla</h2>
    <div class="card" id="prefs">${prefsControls()}</div>
    ${adminHTML}
    <h2 class="h2">Datos</h2>
    <div class="card">
      <button class="btn block" data-act="reload">Actualizar canciones y servicios</button>
      <button class="btn ghost block" data-act="backup">Descargar copia de seguridad</button>
    </div>
    <p class="muted center small">Acordes Martelli v${APP_VERSION}</p>`;
  shell({ title: 'Ajustes', body, tab: 'set' });

  bindPrefActs(() => { $('#prefs').innerHTML = prefsControls(); });
  ACT.ghSave = async () => {
    S.setCfg({ ghToken: $('#ght').value.trim() });
    try { await S.testGitHub(); toast('Conexión con GitHub OK ✓', 'ok'); } catch (e) { toast(e.message, 'err'); }
  };
  ACT.clSave = () => { S.setCfg({ claudeKey: $('#ck').value.trim(), model: $('#cm').value.trim() || S.DEFAULT_CFG.model }); toast('Guardado', 'ok'); };
  ACT.reload = async () => {
    if (state.db._dirty && !confirm('Tenés cambios sin publicar en este dispositivo. ¿Descartarlos y bajar lo publicado?')) return;
    if (state.db._dirty) { delete state.db._dirty; state.db.updatedAt = 0; S.saveLocal(state.db, false); localStorage.removeItem('am_db'); }
    state.db = await S.loadDB();
    toast('Actualizado ✓', 'ok');
    route();
  };
  ACT.backup = () => {
    const blob = new Blob([S.exportBackup(state.db, u.id)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `acordes-martelli-${ymd()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  ACT.editUser = (el) => {
    const x = state.db.users.find((y) => y.id === el.dataset.id) || { id: '', name: '', role: '', admin: false };
    openSheet(x.id ? 'Editar músico' : 'Nuevo músico', () => `
      <form class="form" id="uf">
        <label>Nombre<input name="name" value="${esc(x.name)}" required></label>
        <label>Instrumento / rol<input name="role" value="${esc(x.role || '')}" placeholder="Bajo, guitarra, piano, voz…"></label>
        <label>${x.id ? 'Nueva contraseña (dejala vacía para no cambiarla)' : 'Contraseña'}<input name="pass" type="text" autocomplete="off" ${x.id ? '' : 'required'}></label>
        <label class="check"><input type="checkbox" name="admin" ${x.admin ? 'checked' : ''}> Administrador (puede cargar canciones y servicios)</label>
        <div class="form-actions">
          ${x.id && x.id !== u.id ? `<button type="button" class="btn danger" data-act="delUser" data-id="${x.id}">${I.trash}Eliminar</button>` : ''}
          <button class="btn primary grow">Guardar</button>
        </div>
      </form>`, (root) => {
      $('#uf', root).onsubmit = async (e) => {
        e.preventDefault();
        const f = new FormData(e.target);
        const rec = x.id ? x : { id: S.uid() };
        rec.name = String(f.get('name')).trim();
        rec.role = String(f.get('role')).trim();
        rec.admin = rec.id === u.id ? true : !!f.get('admin');
        if (f.get('pass')) rec.pass = await S.hashPass(f.get('pass'));
        touch(rec);
        if (!x.id) state.db.users.push(rec);
        closeSheet();
        await commit('Músico guardado');
        viewSettings();
      };
    });
  };
  ACT.teamEdit = (el) => {
    const team = structuredClone(teamInsts());
    const x = team.find((y) => y.id === el.dataset.id) || null;
    let color = x?.color || ARR_COLORS.find((c) => !team.some((y) => y.color === c)) || ARR_COLORS[0];
    openSheet(x ? 'Instrumento' : 'Nuevo instrumento', () => `
      <form class="form" id="tf">
        <label>Nombre<input id="tname" value="${esc(x?.name || '')}" required></label>
        <label>Quién lo toca normalmente<select id="twho"><option value="">—</option>${state.db.users.map((u) => `<option value="${u.id}" ${x?.who === u.id ? 'selected' : ''}>${esc(u.name)}</option>`).join('')}</select></label>
        <label class="check"><input type="checkbox" id="tmain" ${!x || x.main ? 'checked' : ''}> Principal (visible siempre al armar el arreglo)</label>
        <div class="ctl col"><span>Color</span><div class="swatches">${ARR_COLORS.map((c) => `<button type="button" class="swatch${c === color ? ' on' : ''}" style="background:${c}" data-act="tcolor" data-c="${c}"></button>`).join('')}</div></div>
        <div class="form-actions">${x ? '<button type="button" class="btn danger" data-act="tdel">Quitar</button>' : ''}<button class="btn primary grow">Guardar</button></div>
      </form>`, (root) => {
      $('#tf', root).onsubmit = async (e) => {
        e.preventDefault();
        const rec = x || { id: 'i-' + S.uid() };
        Object.assign(rec, { name: $('#tname').value.trim(), who: $('#twho').value, main: $('#tmain').checked, color });
        if (!x) team.push(rec);
        (state.db.settings ||= {}).instruments = team;
        state.db.settings.updatedAt = Date.now();
        closeSheet();
        await commit('Instrumentos guardados');
        viewSettings();
      };
    });
    ACT.tcolor = (b) => { const n = $('#tname').value, w = $('#twho').value, m = $('#tmain').checked; color = b.dataset.c; refreshSheet(); $('#tname').value = n; $('#twho').value = w; $('#tmain').checked = m; };
    ACT.tdel = async () => {
      (state.db.settings ||= {}).instruments = team.filter((y) => y.id !== x.id);
      closeSheet();
      await commit('Instrumento quitado');
      viewSettings();
    };
  };
  ACT.delUser = async (el) => {
    if (!confirm('¿Eliminar este músico?')) return;
    state.db.users = state.db.users.filter((y) => y.id !== el.dataset.id);
    tomb(el.dataset.id);
    closeSheet();
    await commit('Músico eliminado');
    viewSettings();
  };
}

// =====================================================================
// INICIO
// =====================================================================
async function init() {
  applyPrefs();
  state.db = await S.loadDB();
  state.db.users ||= []; state.db.songs ||= []; state.db.services ||= [];
  const sid = S.getSession();
  state.user = state.db.users.find((u) => u.id === sid) || null;
  if (state.user) { state.prefs = S.getPrefs(state.user.id); applyPrefs(); }
  window.addEventListener('hashchange', route);
  route();
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}
init();
