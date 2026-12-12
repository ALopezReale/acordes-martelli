// Acordes Martelli — datos y persistencia
// Fuente compartida: data/db.json en el repo (servido por GitHub Pages).
// Los admins publican cambios con la API de GitHub (token guardado solo en su dispositivo).
// Preferencias y versiones personales: localStorage, por usuario.

const LS = {
  db: 'am_db',
  cfg: 'am_cfg',
  session: 'am_session',
  prefs: (u) => `am_prefs_${u}`,
  mine: (u) => `am_mine_${u}`,
};

export const DEFAULT_CFG = {
  owner: 'ALopezReale',
  repo: 'acordes-martelli',
  branch: 'main',
  path: 'data/db.json',
  ghToken: '',
  claudeKey: '',
  model: 'claude-sonnet-5-5',
};

export const DEFAULT_PREFS = { fs: 20, mode: 'full', latin: false, box: true, theme: 'dark', cols: 1, speed: 3 };

const read = (k, d) => {
  try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; }
};
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { console.warn(e); } };

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export async function sha256(str) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
export const hashPass = (p) => sha256('am:' + String(p).trim().toLowerCase());

// ---------- Config ----------
export const getCfg = () => ({ ...DEFAULT_CFG, ...read(LS.cfg, {}) });
export const setCfg = (patch) => write(LS.cfg, { ...read(LS.cfg, {}), ...patch });

// ---------- Sesión ----------
export const getSession = () => read(LS.session, null);
export const setSession = (id) => write(LS.session, id);
export const clearSession = () => localStorage.removeItem(LS.session);

// ---------- Preferencias ----------
export const getPrefs = (u) => ({ ...DEFAULT_PREFS, ...read(LS.prefs(u || 'anon'), {}) });
export const setPrefs = (u, p) => write(LS.prefs(u || 'anon'), p);

// ---------- Versiones personales ----------
export const getMineAll = (u) => read(LS.mine(u), {});
export const getMine = (u, songId) => getMineAll(u)[songId] || null;
export function setMine(u, songId, patch) {
  const all = getMineAll(u);
  if (patch === null) delete all[songId];
  else all[songId] = { ...(all[songId] || {}), ...patch, updatedAt: Date.now() };
  write(LS.mine(u), all);
}

// ---------- Notas personales (por usuario y canción, en este dispositivo) ----------
export const getNotes = (u, songId) => read(`am_notes_${u}`, {})[songId] || [];
export function setNotes(u, songId, list) {
  const all = read(`am_notes_${u}`, {});
  if (list && list.length) all[songId] = list; else delete all[songId];
  write(`am_notes_${u}`, all);
}

// ---------- Base de datos ----------
const EMPTY = { version: 1, updatedAt: 0, users: [], songs: [], services: [] };

export async function loadDB() {
  const local = read(LS.db, null);
  let remote = null;
  try {
    const r = await fetch(`data/db.json?t=${Date.now()}`, { cache: 'no-store' });
    if (r.ok) remote = await r.json();
  } catch { /* sin conexión */ }
  if (local && local._dirty) return local;
  if (remote && (!local || (remote.updatedAt || 0) >= (local.updatedAt || 0))) {
    write(LS.db, remote);
    return remote;
  }
  return local || remote || structuredClone(EMPTY);
}

export function saveLocal(db, dirty = true) {
  db.updatedAt = Date.now();
  if (dirty) db._dirty = true;
  write(LS.db, db);
}

function toB64(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

async function gh(url, opts = {}) {
  const cfg = getCfg();
  const r = await fetch(`https://api.github.com/repos/${cfg.owner}/${cfg.repo}${url}`, {
    ...opts,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${cfg.ghToken}`,
      'X-GitHub-Api-Version': '2022-11-28',
      ...(opts.headers || {}),
    },
  });
  return r;
}

export async function testGitHub() {
  const cfg = getCfg();
  if (!cfg.ghToken) throw new Error('Falta el token de GitHub');
  const r = await gh('');
  if (!r.ok) throw new Error(`GitHub respondió ${r.status}. Revisá el token y sus permisos.`);
  const j = await r.json();
  if (j.permissions && !j.permissions.push) throw new Error('El token no tiene permiso de escritura en el repo');
  return true;
}

/** Une la base local con la publicada: gana la versión más nueva de cada elemento. */
export function mergeDB(local, remote) {
  if (!remote) return local;
  const deleted = { ...(remote.deleted || {}), ...(local.deleted || {}) };
  const out = { ...remote, ...local, deleted };
  for (const k of ['users', 'songs', 'services']) {
    const map = new Map();
    for (const x of remote[k] || []) map.set(x.id, x);
    for (const x of local[k] || []) {
      const r = map.get(x.id);
      if (!r || (x.updatedAt || 0) >= (r.updatedAt || 0)) map.set(x.id, x);
    }
    out[k] = [...map.values()].filter((x) => !deleted[x.id]);
  }
  if (remote.settings && (remote.settings.updatedAt || 0) > (local.settings?.updatedAt || 0)) out.settings = remote.settings;
  return out;
}

async function readRepoJSON(path) {
  const cfg = getCfg();
  const r = await gh(`/contents/${path}?ref=${cfg.branch}&t=${Date.now()}`, { headers: { Accept: 'application/vnd.github.raw+json' }, cache: 'no-store' });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`No pude leer ${path} del repo (${r.status})`);
  return JSON.parse(await r.text());
}

async function ghJSON(url, method, body) {
  const r = await gh(url, { method, body: JSON.stringify(body) });
  if (!r.ok) throw new Error(`GitHub ${method} ${url.split('/').slice(0, 3).join('/')} → ${r.status}: ${(await r.text()).slice(0, 120)}`);
  return r.json();
}

/** Un solo commit con varios archivos (texto o base64) y borrados */
async function commitFiles(files, deletes, message) {
  const cfg = getCfg();
  const ref = await (await gh(`/git/ref/heads/${cfg.branch}`, { cache: 'no-store' })).json();
  const head = ref.object.sha;
  const headCommit = await (await gh(`/git/commits/${head}`)).json();
  const entries = [];
  for (let i = 0; i < files.length; i += 4) {
    const chunk = files.slice(i, i + 4);
    const blobs = await Promise.all(chunk.map((f) => ghJSON('/git/blobs', 'POST', f.base64 != null
      ? { content: f.base64, encoding: 'base64' }
      : { content: toB64(f.content), encoding: 'base64' })));
    chunk.forEach((f, j) => entries.push({ path: f.path, mode: '100644', type: 'blob', sha: blobs[j].sha }));
  }
  for (const p of deletes) entries.push({ path: p, mode: '100644', type: 'blob', sha: null });
  let tree;
  try {
    tree = await ghJSON('/git/trees', 'POST', { base_tree: headCommit.tree.sha, tree: entries });
  } catch (e) {
    // Si algún archivo a borrar ya no existe, reintenta sin borrados
    if (!deletes.length) throw e;
    tree = await ghJSON('/git/trees', 'POST', { base_tree: headCommit.tree.sha, tree: entries.filter((x) => x.sha) });
  }
  const commit = await ghJSON('/git/commits', 'POST', { message, tree: tree.sha, parents: [head] });
  await ghJSON(`/git/refs/heads/${cfg.branch}`, 'PATCH', { sha: commit.sha });
}

/**
 * Publica: baja lo último del repo, une, genera los links para compartir y sube todo en un commit.
 * extras(db, prevShare) → { files, deletes } (archivos adicionales a publicar)
 */
export async function publish(db, who = '', extras = null) {
  const cfg = getCfg();
  if (!cfg.ghToken) throw new Error('Configurá el token de GitHub en Ajustes para publicar');
  const remote = await readRepoJSON(cfg.path);
  const merged = mergeDB(db, remote);
  delete merged._dirty;
  merged.updatedAt = Date.now();
  let files = [], deletes = [];
  if (extras) {
    const prevShare = (await readRepoJSON('data/share.json').catch(() => null)) || {};
    ({ files, deletes } = await extras(merged, prevShare));
  }
  files.unshift({ path: cfg.path, content: JSON.stringify(merged, null, 1) });
  await commitFiles(files, deletes, `Datos actualizados${who ? ' por ' + who : ''}`);
  write(LS.db, merged);
  return merged;
}

export function exportBackup(db, userId) {
  return JSON.stringify({ db, mine: userId ? getMineAll(userId) : {}, exportedAt: new Date().toISOString() }, null, 1);
}
