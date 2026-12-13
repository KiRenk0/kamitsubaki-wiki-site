export const cipherTools = /** @type {const} */ (['caesar', 'encoding', 'music', 'layers']);
export const cipherBlendModes = /** @type {const} */ (['multiply', 'darken', 'screen', 'difference']);
const languages = ['zh','ja','en'];
const localized = value => languages.every(lang => typeof value?.[lang] === 'string' && value[lang].trim());
const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const stages = ['clue','hint','unlockedLore'];

function validImageLayer(path) {
  if (!/^\/(?!\/)[^\\\s?#]+\.(?:png|webp|jpe?g|svg)$/i.test(path)) return false;
  try {
    const decoded = decodeURIComponent(path);
    return /^\/(?!\/)[^\\?#%\u0000-\u001f\u007f]+$/.test(decoded)
      && !decoded.split('/').some(part=>part==='..' || part==='.');
  } catch { return false; }
}

export function validateCipherArchive(archive) {
  if (typeof archive?.id !== 'string' || !slug.test(archive.id) || !localized(archive.title) || !localized(archive.era)
      || !['resolved','observing'].includes(archive.status)
      || !Array.isArray(archive.relatedEntities) || !archive.relatedEntities.every(id => typeof id === 'string' && slug.test(id))
      || !Array.isArray(archive.stages) || !archive.stages.length) throw Error('Invalid cipher archive');
  for (const stage of archive.stages) {
    const config = stage.toolConfig;
    if (!stages.every(key => localized(stage[key])) || !cipherTools.includes(stage.toolType)
        || !Array.isArray(stage.deductionSteps) || !stage.deductionSteps.length || !stage.deductionSteps.every(localized)
        || typeof stage.passphrase !== 'string' || !stage.passphrase.trim()
        || !config || typeof config !== 'object') throw Error('Invalid cipher stage');
    if (['caesar','encoding'].includes(stage.toolType) && typeof config.text !== 'string') throw Error('Missing encoded text');
    if (stage.toolType === 'music' && (!Number.isInteger(config.bpm) || config.bpm < 1 || config.bpm > 400 || !/^[A-G]$/.test(config.tonic))) throw Error('Invalid music mapping');
    if (stage.toolType === 'layers' && (!Array.isArray(config.layers) || config.layers.length < 2 || config.layers.length > 6
        || !config.layers.every(rows => typeof rows==='string' ? validImageLayer(rows) : Array.isArray(rows) && rows.length && rows.length <= 24
          && rows.every(row => typeof row === 'string' && /^[01]{1,48}$/.test(row))))) throw Error('Invalid image layers');
  }
  return archive;
}

export function caesarShift(text, shift) {
  return text.replace(/[A-Za-z]/g, character => {
    const code = character.charCodeAt(0);
    const base = code < 97 ? 65 : 97;
    return String.fromCharCode(base + (((code - base + shift) % 26) + 26) % 26);
  });
}

export function decodeCipherText(text, type) {
  const clean = text.replace(/\s/g,'');
  let bytes;
  if (type === 'hex') {
    if (!/^(?:[\da-f]{2})*$/i.test(clean)) throw Error('Invalid hex');
    bytes = Uint8Array.from(clean.match(/../g) || [], pair => Number.parseInt(pair,16));
  } else {
    if (!/^[\da-z+/]*={0,2}$/i.test(clean)) throw Error('Invalid base64');
    bytes = Uint8Array.from(atob(clean), character => character.charCodeAt(0));
  }
  return new TextDecoder('utf-8',{fatal:true}).decode(bytes);
}

export function encodeCipherText(text, type) {
  const bytes = new TextEncoder().encode(text);
  if (type === 'hex') return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
  return btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join(''));
}

export function mapMusicCipher(bpm, tonic) {
  if (!Number.isInteger(bpm) || bpm < 1 || bpm > 400 || !/^[A-G]$/.test(tonic)) throw Error('Invalid musical input');
  const position = tonic.charCodeAt(0) - 64;
  const sum = bpm + position;
  return { position, sum, letter: String.fromCharCode(65 + (sum - 1) % 26) };
}

export const normalizePassphrase = value => value.normalize('NFKC').trim().toLowerCase();
