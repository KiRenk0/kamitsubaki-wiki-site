import {sourceRequest} from './editorSource.mjs';

const microPatchKey = id => 'kamitsubaki-editor-micro-patch:' + id;
const validMicroPatchId = /^[a-f0-9-]{36}$/;
const maxMicroPatchBytes = 2 * 1024 * 1024;

export function stageMicroPatchDraft(storage, {path, source, baseSource}) {
  if (!sourceRequest(path) || typeof source !== 'string' || typeof baseSource !== 'string'
      || new TextEncoder().encode(source+baseSource).length > maxMicroPatchBytes) throw Error('Invalid draft');
  const id = crypto.randomUUID();
  storage.setItem(microPatchKey(id),JSON.stringify({path,source,baseSource}));
  return id;
}

export function readMicroPatchDraft(storage,id,target) {
  if (!validMicroPatchId.test(id || '') || !sourceRequest(target)) return null;
  try {
    const raw = storage.getItem(microPatchKey(id));
    if (!raw || raw.length>maxMicroPatchBytes*2) return null;
    const draft = JSON.parse(raw);
    return draft.path===target && typeof draft.source==='string' && typeof draft.baseSource==='string' ? draft : null;
  } catch { return null; }
}

export const clearMicroPatchDraft = (storage,id) => storage.removeItem(microPatchKey(id));

const legacyPrefix = prDemo => prDemo
  ? 'kamitsubaki-visual-editor-pr-demo-v1'
  : 'kamitsubaki-visual-editor-v1';

/** Keep local entry work separate for each account and for guests. */
export function entryDraftStorageKeys(prDemo, owner, locale) {
  const prefix = legacyPrefix(prDemo);
  const scoped = prefix.replace(/-v1$/, '-v2');
  return {
    key: `${scoped}:${encodeURIComponent(owner)}:${locale}`,
    legacyKey: `${prefix}:${locale}`,
  };
}

/** A scoped draft is never shown under a different or unverified identity. */
export function mayOpenScopedEntryDraft(draft, owner) {
  if (!draft || owner === 'unverified') return false;
  if (owner === 'guest') return !draft.ownerId;
  return draft.ownerId === owner;
}

/** Known ownership permits migration; unknown ownership needs a deliberate click. */
export function legacyEntryDraftDisposition(draft, owner) {
  if (!draft) return 'none';
  if (draft.ownerId && draft.ownerId !== owner) return 'foreign';
  return draft.ownerId && owner !== 'unverified' && owner !== 'guest'
    ? 'migrate'
    : 'recover';
}

const recoveryCopy = {
  zh: { legacy: '恢复旧版本地草稿', previous: '恢复旧版上一份草稿', guest: '恢复游客草稿', unverified: '恢复身份未确认时的草稿' },
  'zh-tw': { legacy: '還原舊版裝置草稿', previous: '還原舊版上一份草稿', guest: '還原訪客草稿', unverified: '還原身分未確認時的草稿' },
  'zh-hk': { legacy: '還原舊版裝置草稿', previous: '還原舊版上一份草稿', guest: '還原訪客草稿', unverified: '還原身分未確認時的草稿' },
  ja: { legacy: '旧形式のローカル下書きを復元', previous: '旧形式の前回の下書きを復元', guest: 'ゲストの下書きを復元', unverified: '本人確認前の下書きを復元' },
  en: { legacy: 'Restore older local draft', previous: 'Restore older previous draft', guest: 'Restore guest draft', unverified: 'Restore draft from an unverified session' },
};

export function entryDraftRecoveryCopy(locale) { return recoveryCopy[locale] || recoveryCopy.zh; }
