// Acordes Martelli — importación de canciones (foto, PDF, Word, texto) con Claude
import { textToChordPro, guessKey, normalizeKey, looksLikeChordPro, extractMeta } from './chords.js?v=1.2.2';

const PROMPT = `Sos un transcriptor experto de cancioneros de alabanza. Te paso un documento (foto, PDF o texto) con una o varias canciones donde los acordes están escritos en la línea de arriba de la letra.

Tu tarea: extraer TODAS las canciones y convertir cada una a formato ChordPro en línea.

Reglas:
1. Cada acorde va entre corchetes, pegado INMEDIATAMENTE ANTES de la sílaba exacta sobre la que estaba ubicado en el original. Ejemplo: "[G]Cuan gran[D/F#]de es Él". Si el acorde cae en mitad de una palabra, cortá la palabra ahí. Fijate bien en la alineación vertical: es lo más importante.
2. Usá siempre cifrado americano (Do=C, Re=D, Mi=E, Fa=F, Sol=G, La=A, Si=B; Lam=Am, Sol7=G7, Re/Fa#=D/F#).
3. Conservá exactamente los acordes: 7, maj7, m7, sus4, sus2, add9, dim, aug, bajos con barra, sostenidos y bemoles.
4. Cada sección en su propia línea con "# " adelante: "# Intro", "# Verso 1", "# Pre-coro", "# Coro", "# Puente", "# Interludio", "# Final". Dejá una línea en blanco entre secciones.
5. Líneas solo de acordes (intro, instrumental, interludio): "[G] [D] [Em] [C]". Indicaciones de repetición como "x2" quedan como texto al final de la línea.
6. No inventes, no completes ni corrijas letra ni acordes. Si algo es ilegible, dejalo lo más fiel posible.
7. Ignorá números de página, encabezados y pies que no sean parte de la canción.

Respondé SOLO con JSON válido, sin texto antes ni después, con esta forma:
{"songs":[{"title":"","artist":"","key":"","bpm":null,"content":""}]}
"key" es el tono en cifrado americano (ej. "G", "Am"): usá el que figure en el documento; si no figura, deducilo (normalmente el primer o último acorde).`;

const readAsDataURL = (file) => new Promise((res, rej) => {
  const fr = new FileReader();
  fr.onload = () => res(fr.result);
  fr.onerror = rej;
  fr.readAsDataURL(file);
});

async function imageToBase64(file) {
  // Reduce fotos grandes (máx 2200 px) para que pasen rápido y por debajo del límite.
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const max = 2200;
    const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * scale);
    c.height = Math.round(img.naturalHeight * scale);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    return { media_type: 'image/jpeg', data: c.toDataURL('image/jpeg', 0.9).split(',')[1] };
  } finally {
    URL.revokeObjectURL(url);
  }
}

let mammothPromise;
function loadMammoth() {
  if (window.mammoth) return Promise.resolve(window.mammoth);
  mammothPromise ||= new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/mammoth@1.8.0/mammoth.browser.min.js';
    s.onload = () => res(window.mammoth);
    s.onerror = () => rej(new Error('No pude cargar el lector de Word (¿sin conexión?)'));
    document.head.appendChild(s);
  });
  return mammothPromise;
}

export async function docxToText(file) {
  const mammoth = await loadMammoth();
  const r = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
  return r.value;
}

export function fileKind(file) {
  const n = (file.name || '').toLowerCase();
  if (file.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|heic)$/.test(n)) return 'image';
  if (file.type === 'application/pdf' || n.endsWith('.pdf')) return 'pdf';
  if (n.endsWith('.docx')) return 'docx';
  if (n.endsWith('.doc')) return 'doc';
  if (file.type.startsWith('text/') || /\.(txt|cho|chopro|chordpro|md)$/.test(n)) return 'text';
  return 'unknown';
}

async function callClaude(content, cfg) {
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': cfg.claudeKey,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    },
    body: JSON.stringify({ model: cfg.model || 'claude-sonnet-5-5', max_tokens: 16000, messages: [{ role: 'user', content }] }),
  });
  if (!r.ok) {
    let msg = `Claude respondió ${r.status}`;
    try { const j = await r.json(); if (j.error?.message) msg += ': ' + j.error.message; } catch { /* */ }
    throw new Error(msg);
  }
  const j = await r.json();
  const txt = (j.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('');
  const a = txt.indexOf('{'), b = txt.lastIndexOf('}');
  if (a < 0 || b < 0) throw new Error('Claude no devolvió canciones reconocibles');
  const data = JSON.parse(txt.slice(a, b + 1));
  return (data.songs || []).map(cleanSong).filter((s) => s.content);
}

function cleanSong(s) {
  const content = String(s.content || '').replace(/\r/g, '').trim();
  return {
    title: String(s.title || 'Sin título').trim(),
    artist: String(s.artist || '').trim(),
    key: normalizeKey(s.key) || guessKey(content),
    bpm: Number(s.bpm) || null,
    content: textToChordPro(content),
  };
}

/** Conversión local (sin IA) de texto con acordes arriba de la letra */
export function localConvert(text, title = '') {
  const m = extractMeta(text);
  const content = textToChordPro(m.body);
  let t = m.title || title;
  if (!t) {
    const first = content.split('\n').find((l) => !l.startsWith('#') && /\p{L}{2,}/u.test(l.replace(/\[[^\]]*\]/g, '')));
    t = first ? first.replace(/\[[^\]]*\]/g, '').trim().replace(/[,.;:]+$/, '').slice(0, 60) : 'Sin título';
  }
  return [{ title: t, artist: m.artist, key: m.key || guessKey(content), bpm: null, content }];
}

/**
 * Extrae canciones de un archivo o texto.
 * Sin clave de Claude: solo texto y Word (conversión local).
 */
export async function extractSongs({ file, text }, cfg, onStatus = () => {}) {
  const useAI = !!cfg.claudeKey;
  if (file) {
    const kind = fileKind(file);
    if (kind === 'doc') throw new Error('Los .doc viejos no se pueden leer. Guardalo como .docx o PDF.');
    if (kind === 'unknown') throw new Error('Formato no soportado. Usá foto, PDF, Word (.docx) o texto.');
    if (kind === 'text') text = await file.text();
    if (kind === 'docx') { onStatus('Leyendo el Word…'); text = await docxToText(file); }
    if (kind === 'image' || kind === 'pdf') {
      if (!useAI) throw new Error('Para fotos y PDF necesitás cargar la clave de Claude en Ajustes.');
      onStatus(kind === 'image' ? 'Preparando la imagen…' : 'Preparando el PDF…');
      const block = kind === 'image'
        ? { type: 'image', source: { type: 'base64', ...(await imageToBase64(file)) } }
        : { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: (await readAsDataURL(file)).split(',')[1] } };
      onStatus('Claude está leyendo los acordes…');
      return callClaude([block, { type: 'text', text: PROMPT }], cfg);
    }
  }
  if (!text || !text.trim()) throw new Error('No hay texto para convertir');
  if (!useAI || (looksLikeChordPro(text) && !/\n\s*[A-G][#b]?m?7?\s{2,}[A-G]/.test(text))) {
    onStatus('Convirtiendo…');
    return localConvert(text, file ? file.name.replace(/\.[^.]+$/, '') : '');
  }
  onStatus('Claude está ubicando los acordes…');
  return callClaude([{ type: 'text', text: 'DOCUMENTO:\n\n' + text }, { type: 'text', text: PROMPT }], cfg);
}
