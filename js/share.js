// Acordes Martelli — links para compartir con miniatura (Open Graph)
// Genera páginas estáticas /servicio/<slug>/ y /cancion/<slug>/ con su imagen og-*.png,
// que WhatsApp, Telegram o el mail muestran como tarjeta. La página redirige a la app.
import { uniqueChords } from './chords.js?v=1.2.2';

export const SHARE_V = 4;
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

export const siteUrl = (cfg) => `https://${cfg.owner.toLowerCase()}.github.io/${cfg.repo}/`;

export function slugify(s) {
  return String(s || '')
    .normalize('NFD').replace(/\p{Diacritic}/gu, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
    .slice(0, 60).replace(/-+$/, '') || 'item';
}

export function dateLong(ymd, withYear = false) {
  const d = new Date(ymd + 'T12:00:00');
  const s = `${DIAS[d.getDay()]} ${d.getDate()} de ${MESES[d.getMonth()]}${withYear ? ' de ' + d.getFullYear() : ''}`;
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Asigna slugs estables y únicos. El de un servicio cambia si cambia la fecha. */
export function assignSlugs(db) {
  const taken = new Set();
  const uniq = (base) => { let s = base, n = 2; while (taken.has(s)) s = `${base}-${n++}`; taken.add(s); return s; };
  for (const x of db.services) {
    const base = slugify(dateLong(x.date) + ' ' + x.date.slice(0, 4));
    if (x.slug && x.slugDate === x.date && !taken.has(x.slug)) taken.add(x.slug);
    else { x.slug = uniq(base); x.slugDate = x.date; }
  }
  const takenSongs = new Set();
  for (const x of db.songs) {
    if (x.slug && !takenSongs.has(x.slug)) { takenSongs.add(x.slug); continue; }
    let base = slugify((x.num ? x.num + ' ' : '') + x.title), s = base, n = 2;
    while (takenSongs.has(s)) s = `${base}-${n++}`;
    x.slug = s; takenSongs.add(s);
  }
}

export function shareLink(cfg, kind, item) {
  return item?.slug ? `${siteUrl(cfg)}${kind === 'service' ? 'servicio' : 'cancion'}/${item.slug}/` : null;
}

async function sig(obj) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(obj)));
  return [...new Uint8Array(buf)].slice(0, 5).map((b) => b.toString(16).padStart(2, '0')).join('');
}

const escH = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function pageHTML({ title, desc, url, img, target, heading, sub, items }) {
  return `<!doctype html>
<html lang="es-AR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escH(title)} · Acordes Martelli</title>
<meta name="description" content="${escH(desc)}">
<meta name="theme-color" content="#0e0e10">
<link rel="icon" href="../../icons/favicon.svg" type="image/svg+xml">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Acordes Martelli">
<meta property="og:locale" content="es_AR">
<meta property="og:title" content="${escH(title)}">
<meta property="og:description" content="${escH(desc)}">
<meta property="og:url" content="${escH(url)}">
<meta property="og:image" content="${escH(img)}">
<meta property="og:image:secure_url" content="${escH(img)}">
<meta property="og:image:type" content="image/jpeg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${escH(title)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${escH(title)}">
<meta name="twitter:description" content="${escH(desc)}">
<meta name="twitter:image" content="${escH(img)}">
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0e0e10;color:#f3f3f4;font:16px/1.5 system-ui,sans-serif;padding:24px;box-sizing:border-box}main{max-width:460px;width:100%}h1{margin:0 0 4px;font-size:26px}p{color:#9b9ba3;margin:0 0 16px}ol{padding-left:22px}li{margin:6px 0}a{display:block;text-align:center;background:#e4572e;color:#fff;text-decoration:none;font-weight:700;padding:14px;border-radius:12px;margin-top:20px}</style>
<script>location.replace(${JSON.stringify(target)});</script>
</head>
<body><main><h1>${escH(heading)}</h1><p>${escH(sub)}</p>${items ? `<ol>${items.map((i) => `<li>${escH(i)}</li>`).join('')}</ol>` : ''}<a href="${escH(target)}">Abrir en Acordes Martelli</a></main></body>
</html>
`;
}

// ---------- Imágenes (canvas 1200×630) ----------
const W = 1200, H = 630, PAD = 72;
const C = { bg: '#0e0e10', surf: '#1a1a1d', surf2: '#26262b', text: '#f3f3f4', muted: '#9b9ba3', acc: '#e4572e', chord: '#ff7a45', chordBg: 'rgba(228,87,46,0.18)' };
const F = (w, s) => `${w} ${s}px Inter, "Segoe UI", system-ui, sans-serif`;
const PICK = new Path2D('M32 3C17 3 5 8.5 5 20c0 14.5 14.5 33 27 41 12.5-8 27-26.5 27-41C59 8.5 47 3 32 3z');

async function fontsReady() {
  try { await Promise.all(['800', '700', '600', '500'].map((w) => document.fonts.load(F(w, 40)))); } catch { /* */ }
}

function base(ctx, label) {
  ctx.fillStyle = C.bg;
  ctx.fillRect(0, 0, W, H);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 900);
  g.addColorStop(0, 'rgba(228,87,46,0.28)');
  g.addColorStop(1, 'rgba(228,87,46,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = C.acc;
  ctx.fillRect(0, 0, 12, H);
  ctx.save();
  ctx.translate(PAD, 44);
  ctx.scale(0.9, 0.9);
  ctx.fill(PICK);
  ctx.fillStyle = '#fff';
  ctx.font = F(800, 19);
  ctx.textAlign = 'center';
  ctx.fillText('AM', 32, 34);
  ctx.restore();
  ctx.textAlign = 'left';
  ctx.fillStyle = C.muted;
  ctx.font = F(700, 22);
  if ('letterSpacing' in ctx) ctx.letterSpacing = '3px';
  ctx.fillText('ACORDES MARTELLI' + (label ? '  ·  ' + label : ''), PAD + 74, 82);
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
}

function fit(ctx, text, maxW) {
  if (ctx.measureText(text).width <= maxW) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(t + '…').width > maxW) t = t.slice(0, -1);
  return t.trimEnd() + '…';
}

function wrap(ctx, text, maxW, maxLines) {
  const words = text.split(/\s+/);
  const lines = [];
  let cur = '';
  for (const w of words) {
    const t = cur ? cur + ' ' + w : w;
    if (ctx.measureText(t).width <= maxW || !cur) cur = t;
    else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) {
    const keep = lines.slice(0, maxLines);
    keep[maxLines - 1] = fit(ctx, lines.slice(maxLines - 1).join(' '), maxW);
    return keep;
  }
  return lines;
}

function pill(ctx, x, y, text, { font = F(800, 30), fg = C.chord, bg = C.chordBg, padX = 16, h = 48, align = 'left' } = {}) {
  ctx.font = font;
  const w = ctx.measureText(text).width + padX * 2;
  const x0 = align === 'right' ? x - w : x;
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(x0, y, w, h, 10);
  ctx.fill();
  ctx.fillStyle = fg;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x0 + padX, y + h / 2 + 1);
  ctx.textBaseline = 'alphabetic';
  return w;
}

function toBase64(canvas) {
  return canvas.toDataURL('image/jpeg', 0.88).split(',')[1];
}

async function serviceImage(d) {
  await fontsReady();
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  base(ctx, 'SERVICIO');
  ctx.fillStyle = C.text;
  ctx.font = F(800, 62);
  ctx.fillText(fit(ctx, d.date, W - PAD * 2), PAD, 186);
  ctx.fillStyle = C.muted;
  ctx.font = F(500, 30);
  ctx.fillText(fit(ctx, d.title || `${d.songs.length} canciones`, W - PAD * 2), PAD, 232);
  const rows = d.songs.length > 5 ? d.songs.slice(0, 4) : d.songs;
  const top = 270, rh = 64;
  rows.forEach((s, i) => {
    const y = top + i * rh;
    ctx.fillStyle = C.surf2;
    ctx.fillRect(PAD, y + rh - 1, W - PAD * 2, 1);
    ctx.beginPath();
    ctx.arc(PAD + 20, y + rh / 2, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = C.muted;
    ctx.font = F(700, 20);
    ctx.textAlign = 'center';
    ctx.fillText(String(i + 1), PAD + 20, y + rh / 2 + 7);
    ctx.textAlign = 'left';
    const kw = s.key ? pill(ctx, W - PAD, y + 10, s.key, { align: 'right', h: 44, font: F(800, 26), padX: 14 }) : 0;
    ctx.fillStyle = C.text;
    ctx.font = F(600, 32);
    ctx.fillText(fit(ctx, s.title, W - PAD * 2 - 64 - kw - 20), PAD + 60, y + rh / 2 + 11);
  });
  if (d.songs.length > rows.length) {
    ctx.fillStyle = C.chord;
    ctx.font = F(700, 28);
    ctx.fillText(`+${d.songs.length - rows.length} canciones más`, PAD + 60, top + rows.length * rh + 42);
  }
  if (!d.songs.length) {
    ctx.fillStyle = C.muted;
    ctx.font = F(500, 30);
    ctx.fillText('Lista de canciones a confirmar', PAD, top + 40);
  }
  return toBase64(cv);
}

async function songImage(d) {
  await fontsReady();
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  base(ctx, d.num ? `CANCIÓN Nº ${d.num.toUpperCase()}` : 'CANCIÓN');
  let size = 80, lines;
  do {
    ctx.font = F(800, size);
    lines = wrap(ctx, d.title, W - PAD * 2, 2);
    size -= 6;
  } while (lines.length > 1 && size > 54 && lines.some((l) => ctx.measureText(l).width > W - PAD * 2 - 1));
  ctx.fillStyle = C.text;
  let y = 178;
  for (const l of lines) { ctx.fillText(l, PAD, y); y += size + 8; }
  if (d.artist) {
    ctx.fillStyle = C.muted;
    ctx.font = F(500, 32);
    ctx.fillText(fit(ctx, d.artist, W - PAD * 2), PAD, y + 4);
    y += 44;
  }
  y += 22;
  let x = PAD;
  if (d.key) x += pill(ctx, x, y, 'Tono ' + d.key, { font: F(800, 34), h: 58, padX: 20 }) + 12;
  else x += pill(ctx, x, y, 'Letra', { font: F(700, 30), h: 58, padX: 20, fg: C.text, bg: C.surf2 }) + 12;
  if (d.bpm) pill(ctx, x, y, d.bpm + ' BPM', { font: F(700, 28), h: 58, fg: C.text, bg: C.surf2 });
  // Acordes de la canción
  y = Math.max(y + 96, 430);
  x = PAD;
  let row = 0;
  for (const ch of d.chords) {
    ctx.font = F(800, 32);
    const w = ctx.measureText(ch).width + 28;
    if (x + w > W - PAD) { row++; x = PAD; if (row > 1 || y + 62 > H - 30) break; y += 62; }
    pill(ctx, x, y, ch, { font: F(800, 32), h: 50, padX: 14 });
    x += w + 10;
  }
  return toBase64(cv);
}

/**
 * Arma los archivos para compartir que cambiaron respecto al manifiesto anterior.
 * Devuelve { files: [{path, content}|{path, base64}], deletes: [path], changed }
 */
export async function buildShareFiles(db, cfg, prev = {}, force = false) {
  const site = siteUrl(cfg);
  const manifest = {};
  const files = [];
  const deletes = [];
  let changed = 0;
  const songsById = Object.fromEntries(db.songs.map((s) => [s.id, s]));

  const handle = async (id, kind, data, page, img) => {
    const s = await sig({ ...data, v: SHARE_V });
    const dir = `${kind}/${data.slug}/`;
    const png = `${dir}og-${s}.jpg`;
    manifest[id] = { sig: s, files: [dir + 'index.html', png] };
    const old = prev[id];
    if (!force && old && old.sig === s) return;
    changed++;
    files.push({ path: dir + 'index.html', content: page(site + png, site + dir) });
    files.push({ path: png, base64: await img() });
    if (old) deletes.push(...old.files.filter((f) => !manifest[id].files.includes(f)));
  };

  for (const sv of db.services) {
    const list = (sv.songs || []).map((x) => ({ s: songsById[x.songId], k: x.key })).filter((x) => x.s)
      .map((x) => ({ title: (x.s.num ? x.s.num + '. ' : '') + x.s.title, key: x.k || x.s.key || '' }));
    const data = { slug: sv.slug, date: dateLong(sv.date), title: sv.title || '', songs: list };
    const desc = list.length ? list.map((x, i) => `${i + 1}. ${x.title}${x.key ? ` (${x.key})` : ''}`).join(' · ') : 'Lista de canciones a confirmar';
    await handle(sv.id, 'servicio', data, (img, url) => pageHTML({
      title: `${data.date}${data.title ? ' — ' + data.title : ''}`,
      desc: desc.slice(0, 280),
      url, img, target: `../../#/s/${sv.id}`,
      heading: data.date, sub: data.title, items: list.map((x) => `${x.title}${x.key ? ` (${x.key})` : ''}`),
    }), () => serviceImage(data));
  }
  for (const so of db.songs) {
    const data = { slug: so.slug, num: so.num || '', title: so.title, artist: so.artist || '', key: so.key || '', bpm: so.bpm || null, chords: uniqueChords(so.content).slice(0, 14) };
    const full = (data.num ? data.num + '. ' : '') + so.title;
    await handle(so.id, 'cancion', data, (img, url) => pageHTML({
      title: `${full}${so.artist ? ' — ' + so.artist : ''}`,
      desc: (data.chords.length ? `Tono ${data.key}${data.bpm ? ` · ${data.bpm} BPM` : ''} · Acordes: ${data.chords.join(', ')}` : 'Letra de la canción').slice(0, 280),
      url, img, target: `../../#/song/${so.id}`,
      heading: full, sub: [so.artist, data.key ? 'Tono ' + data.key : ''].filter(Boolean).join(' · '),
    }), () => songImage(data));
  }
  for (const [id, old] of Object.entries(prev)) if (!manifest[id]) deletes.push(...old.files);
  files.push({ path: 'data/share.json', content: JSON.stringify(manifest, null, 1) });
  return { files, deletes: [...new Set(deletes)], changed };
}
