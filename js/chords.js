// Acordes Martelli — motor de acordes
// Formato interno: ChordPro en línea. Acordes entre [ ] justo antes de la sílaba.
// Secciones: líneas "# Nombre" (también {c: Nombre}, {soc}, etc.)

export const SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
export const MAJOR_KEYS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
export const MINOR_KEYS = ['Cm', 'C#m', 'Dm', 'Ebm', 'Em', 'Fm', 'F#m', 'Gm', 'G#m', 'Am', 'Bbm', 'Bm'];
const FLAT_MAJOR = new Set([1, 3, 5, 8, 10]); // Db Eb F Ab Bb
const FLAT_MINOR = new Set([0, 2, 3, 5, 7, 10]); // Cm Dm Ebm Fm Gm Bbm

const BASE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const LATIN_OUT = { C: 'Do', D: 'Re', E: 'Mi', F: 'Fa', G: 'Sol', A: 'La', B: 'Si' };
const LATIN_IN = { do: 'C', re: 'D', mi: 'E', fa: 'F', sol: 'G', la: 'A', si: 'B' };

const SUFFIX_RE = /^(?:maj|min|m|M|dim|aug|sus|add|no|omit|alt|º|°|ø|Δ|\+|-|[0-9]|\(|\)|#|b|,|\.)*$/;
const ROOT_RE = /^(Sol|Do|Re|Mi|Fa|La|Si|[A-G])([#b]?)/;

function norm(s) {
  return String(s).trim().replace(/♯/g, '#').replace(/♭/g, 'b');
}

function noteIdx(letter, acc) {
  let i = BASE[letter];
  if (acc === '#') i += 1;
  if (acc === 'b') i -= 1;
  return (i + 12) % 12;
}

function readRoot(str) {
  const m = ROOT_RE.exec(str);
  if (!m) return null;
  let letter = m[1];
  if (letter.length > 1) letter = LATIN_IN[letter.toLowerCase()];
  return { letter, acc: m[2] || '', len: m[0].length };
}

/** Parsea un acorde (americano o latino). Devuelve null si no es acorde. */
export function parseChord(raw) {
  const s = norm(raw);
  if (!s || s.length > 16) return null;
  const r = readRoot(s);
  if (!r) return null;
  let rest = s.slice(r.len);
  let bass = null;
  const slash = rest.lastIndexOf('/');
  if (slash >= 0) {
    const b = readRoot(rest.slice(slash + 1));
    if (b && b.len === rest.length - slash - 1) {
      bass = b;
      rest = rest.slice(0, slash);
    }
  }
  // Sufijo latino "m" para menor ya funciona. Validamos el resto.
  if (!SUFFIX_RE.test(rest)) return null;
  return { root: noteIdx(r.letter, r.acc), suffix: rest, bass: bass ? noteIdx(bass.letter, bass.acc) : null };
}

export const isChord = (s) => parseChord(s) !== null;

const MIX = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
export function spell(i, flat) {
  return (flat === 'mix' ? MIX : flat ? FLAT : SHARP)[((i % 12) + 12) % 12];
}

/** Convierte a string (americano) transpuesto. Si no es acorde, devuelve el original. */
export function transposeChord(raw, semis = 0, flat = false) {
  const c = parseChord(raw);
  if (!c) return raw;
  let out = spell(c.root + semis, flat) + c.suffix;
  if (c.bass !== null) out += '/' + spell(c.bass + semis, flat);
  return out;
}

export function toLatin(ch) {
  return ch.replace(/(^|\/)([A-G])/g, (_, p, l) => p + LATIN_OUT[l]);
}

// ---------- Tonalidades ----------
export function parseKey(key) {
  if (!key) return null;
  const c = parseChord(key);
  if (!c) return null;
  return { idx: c.root, minor: /^m(?!aj)/.test(c.suffix) };
}

export function keyName(idx, minor) {
  idx = ((idx % 12) + 12) % 12;
  return minor ? MINOR_KEYS[idx] : MAJOR_KEYS[idx];
}

/** true = bemoles, false = sostenidos, 'mix' = C mayor / A menor (Bb, Eb, Ab pero F#, C#) */
export function prefersFlat(idx, minor) {
  idx = ((idx % 12) + 12) % 12;
  if ((!minor && idx === 0) || (minor && idx === 9)) return 'mix';
  return minor ? FLAT_MINOR.has(idx) : FLAT_MAJOR.has(idx);
}

/** Intervalo en semitonos (‑5..+6) entre dos tonos */
export function interval(fromKey, toKey) {
  const a = parseKey(fromKey), b = parseKey(toKey);
  if (!a || !b) return 0;
  let d = (b.idx - a.idx + 12) % 12;
  if (d > 6) d -= 12;
  return d;
}

export function shiftKey(key, semis) {
  const k = parseKey(key);
  if (!k) return key;
  return keyName(k.idx + semis, k.minor);
}

export function normalizeKey(key) {
  const k = parseKey(key);
  return k ? keyName(k.idx, k.minor) : '';
}

/** Adivina el tono por el primer acorde del contenido */
export function guessKey(content) {
  const re = /\[([^\]]+)\]/g;
  let m;
  while ((m = re.exec(content || ''))) {
    const c = parseChord(m[1]);
    if (c) return keyName(c.root, /^m(?!aj)/.test(c.suffix));
  }
  return '';
}

/** Transpone todo un texto ChordPro */
export function transposeText(text, semis, flat) {
  return text.replace(/\[([^\]]+)\]/g, (m, ch) => '[' + transposeChord(ch, semis, flat) + ']');
}

// ---------- Parseo ChordPro ----------
const SECTION_DIRECTIVE = /^\{\s*(c|comment|ci|comment_italic|cb|comment_box|soc|start_of_chorus|sov|start_of_verse|sob|start_of_bridge|eoc|end_of_chorus|eov|end_of_verse|eob|end_of_bridge|t|title|st|subtitle|key|tempo|time|capo|artist)\s*(?::\s*(.*?))?\s*\}$/i;
const NEUTRAL_RE = /^(\||\|\||:\||\|:|x\s?\d+|\d+\s?x|\(x?\s?\d+\s?x?\)|%|-+|\/+|\.+|N\.?C\.?)$/i;

export function parseSong(text) {
  const out = [];
  const src = String(text || '').replace(/\r/g, '').split('\n');
  for (let ln = 0; ln < src.length; ln++) {
    const line = src[ln].replace(/\s+$/, '');
    if (!line.trim()) { out.push({ type: 'empty', ln }); continue; }
    const h = /^#\s*(.+)$/.exec(line.trim());
    if (h) { out.push({ type: 'section', label: h[1].trim(), ln }); continue; }
    const d = SECTION_DIRECTIVE.exec(line.trim());
    if (d) {
      const name = d[1].toLowerCase();
      if (['c', 'comment', 'ci', 'comment_italic', 'cb', 'comment_box'].includes(name) && d[2]) out.push({ type: 'section', label: d[2], ln });
      else if (['soc', 'start_of_chorus'].includes(name)) out.push({ type: 'section', label: d[2] || 'Coro', ln });
      else if (['sov', 'start_of_verse'].includes(name)) out.push({ type: 'section', label: d[2] || 'Estrofa', ln });
      else if (['sob', 'start_of_bridge'].includes(name)) out.push({ type: 'section', label: d[2] || 'Puente', ln });
      continue; // metadatos y fin de sección se ignoran
    }
    const segs = [];
    const re = /\[([^\]]*)\]/g;
    let last = 0, m, pending = null;
    while ((m = re.exec(line))) {
      const txt = line.slice(last, m.index);
      if (pending !== null || txt) segs.push({ chord: pending, text: txt });
      pending = m[1].trim();
      last = re.lastIndex;
    }
    const tail = line.slice(last);
    if (pending !== null || tail) segs.push({ chord: pending, text: tail });
    const hasChords = segs.some((s) => s.chord);
    const chordsOnly = hasChords && segs.every((s) => !s.text.trim() || s.text.trim().split(/\s+/).every((t) => NEUTRAL_RE.test(t)));
    out.push({ type: 'line', segs, hasChords, chordsOnly, ln });
  }
  return out;
}

/**
 * Agrupa en bloques: cada sección (# Coro) es un bloque; en las partes sin título,
 * cada estrofa separada por línea en blanco es un bloque. Es la base del arreglo por instrumento.
 */
export function groupBlocks(lines) {
  const groups = [];
  let cur = null;
  for (const L of lines) {
    if (L.type === 'section') { cur = { label: L.label, ln: L.ln, items: [] }; groups.push(cur); continue; }
    if (L.type === 'empty') {
      const ls = cur ? cur.items.filter((x) => x.type === 'line') : [];
      // Cierra el bloque si no tiene título o si era solo de acordes (Intro, Interludio)
      if (cur && ls.length && (cur.label === null || ls.every((x) => x.chordsOnly))) cur = null;
      else if (cur) cur.items.push(L);
      continue;
    }
    if (!cur) { cur = { label: null, ln: L.ln, items: [] }; groups.push(cur); }
    cur.items.push(L);
  }
  return groups;
}

/** Lista de bloques con un texto corto para reconocerlos */
export function songSections(text) {
  let n = 0;
  return groupBlocks(parseSong(text)).map((g, i) => {
    const lines = g.items.filter((x) => x.type === 'line');
    const lyr = lines.map((x) => x.segs.map((s) => s.text).join('').replace(/\s+/g, ' ').trim()).find((t) => /\p{L}{2,}/u.test(t) && !lines.every((x) => x.chordsOnly)) || '';
    const chords = lines.flatMap((x) => x.segs.filter((s) => s.chord).map((s) => s.chord)).slice(0, 4).join(' ');
    return { i, label: g.label || `Bloque ${++n}`, named: !!g.label, preview: (lyr || chords).slice(0, 34) };
  });
}

// ---------- Conversión "acordes sobre letra" → ChordPro ----------
function tokenIsNeutral(tok) {
  return NEUTRAL_RE.test(tok);
}

function cleanChordToken(tok) {
  return tok.replace(/^[(\[]+/, '').replace(/[)\],.;]+$/, '');
}

export function isChordLine(line) {
  const t = (line || '').trim();
  if (!t) return false;
  let chords = 0, other = 0;
  for (const tok of t.split(/\s+/)) {
    if (tokenIsNeutral(tok)) continue;
    if (parseChord(cleanChordToken(tok))) chords++;
    else other++;
  }
  return chords > 0 && other === 0;
}

const SECTION_WORDS = '(?:primera|primeira|segunda|tercera|terceira|cuarta|quarta|1ra|2da|3ra)\\s+parte|intro(?:ducci[oó]n)?|verso|verse|estrofa|estribillo|coro|chorus|pr[eé]-?\\s?coro|pr[eé]-?\\s?chorus|precoro|pr[eé]-?\\s?refr[aã]o|puente|ponte|bridge|interludio|instrumental|final|outro|ending|tag|solo|vamp|refr[aáã][no]o?|post-?\\s?coro';
const ORD = { primera: 1, primeira: 1, '1ra': 1, segunda: 2, '2da': 2, tercera: 3, terceira: 3, '3ra': 3, cuarta: 4, quarta: 4 };

/** Unifica nombres de secciones: Estrofa N, Coro, Pre-coro, Puente, Intro, Final… */
export function normalizeSection(raw) {
  let t = String(raw || '').trim().replace(/[:\s]+$/, '').replace(/\s+/g, ' ');
  const low = t.toLowerCase();
  const rep = (/(\(?\s*x\s*\d+\s*\)?)$/i.exec(t) || [''])[0].replace(/[()\s]/g, '');
  const num = (/\b(\d+)\b/.exec(low.replace(/x\s*\d+/, '')) || [])[1];
  const ord = /^(\S+)\s+parte/.exec(low);
  let name;
  if (ord) return 'Estrofa ' + (ORD[ord[1]] || 1) + (rep ? ' ' + rep : '');
  if (/^(verso|verse|estrofa)/.test(low)) name = 'Estrofa';
  else if (/^(pr[eé]|precoro)/.test(low)) name = 'Pre-coro';
  else if (/^(coro|chorus|estribillo|refr)/.test(low)) name = 'Coro';
  else if (/^(puente|ponte|bridge)/.test(low)) name = 'Puente';
  else if (/^post/.test(low)) name = 'Post-coro';
  else if (/^intro/.test(low)) name = 'Intro';
  else if (/^(final|outro|ending)/.test(low)) name = 'Final';
  else name = t.charAt(0).toUpperCase() + t.slice(1).toLowerCase();
  return name + (num ? ' ' + num : '') + (rep ? ' ' + rep : '');
}
const SECTION_RE = new RegExp('^\\s*[\\[(]?\\s*((?:' + SECTION_WORDS + ')(?:\\s*\\d+)?(?:\\s*\\(?\\s*x\\s*\\d+\\s*\\)?)?)\\s*[\\])]?\\s*:?\\s*(.*)$', 'i');

function matchSection(line) {
  const m = SECTION_RE.exec(line || '');
  if (!m) return null;
  const rest = m[2].trim();
  if (rest && !isChordLine(rest)) return null;
  return { label: normalizeSection(m[1]), rest };
}

function chordToken(tok) {
  const c = cleanChordToken(tok);
  const p = parseChord(c);
  if (!p) return tok;
  return '[' + transposeChord(c, 0, /^(?:[A-G]|Sol|Do|Re|Mi|Fa|La|Si)b/.test(norm(c))) + ']';
}

function chordsOnlyLine(line) {
  return line.trim().split(/\s+/).map((t) => (tokenIsNeutral(t) ? t : chordToken(t))).join(' ');
}

// ---------- Sílabas (español) para ubicar el acorde al inicio de la sílaba ----------
const VOW = 'aeiouáéíóúü';
const STRONG = 'aeoáéóíú';
const INSEP = new Set(['pl', 'bl', 'fl', 'cl', 'gl', 'pr', 'br', 'fr', 'cr', 'gr', 'tr', 'dr', 'ch', 'll', 'rr']);
export function syllableStarts(word) {
  const w = word.toLowerCase();
  const nuclei = [];
  let i = 0;
  while (i < w.length) {
    if (VOW.includes(w[i])) {
      let j = i + 1;
      while (j < w.length && VOW.includes(w[j]) && !(STRONG.includes(w[j - 1]) && STRONG.includes(w[j]))) j++;
      nuclei.push([i, j]);
      i = j;
    } else i++;
  }
  const starts = [0];
  for (let k = 1; k < nuclei.length; k++) {
    const a = nuclei[k - 1][1], b = nuclei[k][0];
    const cons = w.slice(a, b);
    if (!cons.length) starts.push(b);
    else if (cons.length === 1) starts.push(b - 1);
    else starts.push(INSEP.has(cons.slice(-2)) ? b - 2 : b - 1);
  }
  return starts;
}
function snapToSyllable(lyric, pos) {
  if (!/\p{L}/u.test(lyric[pos] || '')) return pos;
  let a = pos, b = pos;
  while (a > 0 && /\p{L}/u.test(lyric[a - 1])) a--;
  while (b < lyric.length && /\p{L}/u.test(lyric[b])) b++;
  const starts = syllableStarts(lyric.slice(a, b)).map((x) => a + x);
  return starts.reduce((best, x) => (Math.abs(x - pos) < Math.abs(best - pos) ? x : best), starts[0]);
}

/** Limpia caracteres invisibles y espacios raros de texto pegado */
export function cleanText(text) {
  return String(text || '').replace(/\r\n?/g, '\n').replace(/[\u200B-\u200F\u2060\uFEFF\u00AD]/g, '').replace(/[\u00A0\u2000-\u200A\u202F\u205F\u3000]/g, ' ');
}

function mergeLine(chordLine, lyric) {
  const tokens = [];
  const re = /\S+/g;
  let m;
  while ((m = re.exec(chordLine))) tokens.push({ pos: m.index, tok: m[0] });
  let out = '', last = 0;
  for (const t of tokens) {
    const piece = tokenIsNeutral(t.tok) ? null : chordToken(t.tok);
    // Si el acorde cae sobre un espacio justo antes de una palabra, lo corre a la palabra
    if (lyric[t.pos] === ' ') {
      let j = t.pos;
      while (lyric[j] === ' ') j++;
      if (j < lyric.length && j - t.pos <= 2 && !tokens.some((o) => o.pos > t.pos && o.pos <= j)) t.pos = j;
    }
    if (piece && t.pos < lyric.length) t.pos = Math.max(last, snapToSyllable(lyric, t.pos));
    if (t.pos >= lyric.length) {
      out += lyric.slice(last) + (out || lyric ? ' ' : '') + (piece || t.tok);
      last = lyric.length;
      continue;
    }
    out += lyric.slice(last, t.pos) + (piece || '');
    last = t.pos;
  }
  out += lyric.slice(last);
  return out.replace(/\s+$/, '');
}

/** Cuenta líneas de acordes "arriba de la letra" */
export function countChordLines(text) {
  return cleanText(text).split('\n').filter((l) => !HAS_BRACKET.test(l) && isChordLine(l)).length;
}

const META_RE = /^\s*(tom|tono|tonalidad|key|clave)\s*[:=-]\s*(\S+)/i;
const JUNK_RE = /^\s*(cifra|composici[oó]n|composição|capo|afinaci[oó]n|afinação)\b/i;

/**
 * Separa título, artista y tono de un texto pegado (La Cuerda, Cifra Club, WhatsApp, Word…).
 * Las líneas antes de la primera línea de acordes o sección se toman como encabezado.
 */
export function extractMeta(text) {
  const lines = cleanText(text).split('\n');
  const meta = { title: '', artist: '', key: '' };
  const kept = [];
  for (const l of lines) {
    const m = META_RE.exec(l);
    if (m && parseChord(m[2])) { meta.key = normalizeKey(transposeChord(m[2])); continue; }
    kept.push(l);
  }
  const first = kept.findIndex((l) => isChordLine(l) || matchSection(l) || HAS_BRACKET.test(l) || /^\s*#/.test(l));
  if (first > 0) {
    const head = kept.slice(0, first).map((l) => l.trim()).filter(Boolean);
    if (head.length && head.length <= 6 && head.every((l) => l.length <= 70)) {
      const useful = head.filter((l) => !JUNK_RE.test(l));
      meta.title = (useful[0] || '').replace(/^t[ií]tulo\s*:\s*/i, '');
      meta.artist = (useful[1] || '').replace(/^(artista|autor)\s*:\s*/i, '');
      return { ...meta, body: kept.slice(first).join('\n').trim() };
    }
  }
  return { ...meta, body: kept.join('\n').trim() };
}

export function looksLikeChordPro(text) {
  return /\[[A-G][^\]]{0,10}\]/.test(text || '');
}

const HAS_BRACKET = /\[[^\]]+\]/;

export function textToChordPro(text) {
  const src = cleanText(text).replace(/\t/g, '    ');
  const lines = src.split('\n');
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].replace(/\s+$/, '');
    // Tablaturas (E|---3---) se omiten
    if (/^\s*[EADGBe]\s?\|[-\d|hpbrx/\\~()\s.]+$/.test(line)) continue;
    // Secciones entre corchetes al estilo Cifra Club: [Intro] G D, [Refrão]
    const bs = /^\s*\[([^\]]+)\]\s*(.*)$/.exec(line);
    if (bs && !parseChord(bs[1]) && !/^tab/i.test(bs[1])) {
      out.push('# ' + normalizeSection(bs[1]));
      if (bs[2].trim()) out.push(isChordLine(bs[2]) ? chordsOnlyLine(bs[2]) : bs[2].trim());
      continue;
    }
    if (bs && /^tab/i.test(bs[1])) continue;
    // Líneas que ya están en formato [acorde]texto o son secciones: se dejan igual
    if (HAS_BRACKET.test(line) || /^\s*#/.test(line) || /^\s*\{.*\}\s*$/.test(line)) { out.push(line); continue; }
    const sec = matchSection(line);
    if (sec) {
      out.push('# ' + sec.label);
      if (sec.rest) out.push(chordsOnlyLine(sec.rest));
      continue;
    }
    if (isChordLine(line)) {
      const next = lines[i + 1];
      if (next !== undefined && next.trim() && !isChordLine(next) && !matchSection(next) && !HAS_BRACKET.test(next) && !/^\s*#/.test(next)) {
        out.push(mergeLine(line, next.replace(/\s+$/, '')));
        i++;
      } else out.push(chordsOnlyLine(line));
      continue;
    }
    out.push(line);
  }
  // Numera las estrofas sin número (Estrofa → Estrofa 1, 2…)
  let n = 0;
  const res = out.map((l) => {
    const m = /^# Estrofa(?: (\d+))?(.*)$/.exec(l);
    if (!m) return l;
    n = m[1] ? +m[1] : n + 1;
    return `# Estrofa ${n}${m[2]}`;
  });
  return res.join('\n').replace(/^(# .*)\n(\s*\n)+/gm, '$1\n').replace(/\n{3,}/g, '\n\n').trim();
}

/** Une renglones cortos consecutivos de letra (dos por renglón) cuando entran cómodos */
export function compactLines(text, max = 44) {
  const lines = String(text || '').split('\n');
  const vis = (l) => l.replace(/\[[^\]]*\]/g, '').trim();
  const lyric = (l) => l.trim() && !/^\s*#/.test(l) && !/^\s*\{/.test(l) && vis(l).length > 0 && /\p{L}/u.test(vis(l));
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const a = lines[i], b = lines[i + 1];
    if (b !== undefined && lyric(a) && lyric(b) && vis(a).length + vis(b).length + 1 <= max) {
      out.push(a.replace(/\s+$/, '') + ' ' + b.replace(/^\s+/, ''));
      i++;
    } else out.push(a);
  }
  return out.join('\n');
}

// ---------- Render ----------
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/**
 * opts: { semis, flat, latin, mode: 'full'|'chords'|'lyrics' }
 * Devuelve HTML. Cada acorde va pegado a su sílaba en un bloque que nunca se separa;
 * las líneas se reacomodan por palabras según el ancho de la pantalla.
 */
export function renderSong(text, opts = {}) {
  const { semis = 0, flat = false, latin = false, mode = 'full', bass = false } = opts;
  const fmt = (ch) => {
    let t = transposeChord(ch, semis, flat);
    // Vista de bajo: en acordes con bajo distinto (C/E) se muestra solo la nota del bajo
    if (bass && parseChord(ch)?.bass != null) t = t.slice(t.lastIndexOf('/') + 1);
    return esc(latin ? toLatin(t) : t);
  };
  const lineHTML = (L) => {
    const dl = ` data-ln="${L.ln}"`;
    if (mode === 'lyrics') {
      if (L.chordsOnly) return '';
      const t = L.segs.map((s) => s.text).join('').replace(/\s{2,}/g, ' ').trim();
      return t ? `<div class="ln ln-lyr"${dl}>${esc(t)}</div>` : '';
    }
    if (mode === 'chords' || L.chordsOnly) {
      if (!L.hasChords) return '';
      let h = '';
      for (const s of L.segs) {
        if (s.chord) h += `<b class="c">${fmt(s.chord)}</b>`;
        if (L.chordsOnly && s.text.trim()) h += `<i class="sym">${esc(s.text.trim())}</i>`;
      }
      return `<div class="ln ln-chords"${dl}>${h}</div>`;
    }
    if (!L.hasChords) return `<div class="ln ln-lyr"${dl}>${esc(L.segs.map((s) => s.text).join(''))}</div>`;
    // Línea con acordes y letra: trozos acorde+sílaba agrupados por palabra
    const chunks = [];
    for (const s of L.segs) {
      const pieces = s.text.match(/^\s+|\S+\s*/g) || [''];
      pieces.forEach((p, i) => chunks.push({ chord: i === 0 ? s.chord : null, text: p }));
    }
    if (chunks.length && !chunks[0].chord && chunks[0].text === '') chunks.shift();
    let h = '', group = '';
    chunks.forEach((ch, i) => {
      const next = chunks[i + 1];
      const endsWord = /\s$/.test(ch.text) || !next;
      const mid = !endsWord && ch.text !== '' && next && next.chord;
      const lyr = /^\s*$/.test(ch.text) ? '\u00a0'.repeat(Math.max(1, ch.text.length)) : ch.text;
      group += `<span class="ck${mid ? ' mid' : ''}${ch.chord ? '' : ' nc'}"><b class="c">${ch.chord ? fmt(ch.chord) : ''}</b><span class="l">${esc(lyr)}</span></span>`;
      if (endsWord) { h += `<span class="wg">${group}</span>`; group = ''; }
    });
    if (group) h += `<span class="wg">${group}</span>`;
    return `<div class="ln ln-full"${dl}>${h}</div>`;
  };
  return groupBlocks(parseSong(text)).map((g, i) => {
    let html = '';
    for (const L of g.items) {
      if (L.type === 'empty') {
        if (mode !== 'chords' && html && !html.endsWith('<div class="gap"></div>')) html += '<div class="gap"></div>';
        continue;
      }
      html += lineHTML(L);
    }
    html = html.replace(/(<div class="gap"><\/div>)+$/, '');
    return `<section class="blk" data-i="${i}">${g.label !== null ? `<h3 class="sec" data-sec="${i}">${esc(g.label)}</h3>` : ''}${html}</section>`;
  }).join('');
}

/** Lista de acordes únicos (para resumen) */
export function uniqueChords(text) {
  const set = new Set();
  (text || '').replace(/\[([^\]]+)\]/g, (_, c) => { if (isChord(c)) set.add(c.trim()); });
  return [...set];
}
