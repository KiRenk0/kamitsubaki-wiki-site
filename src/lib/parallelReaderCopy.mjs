import { resolveLocaleCopy } from './i18n.mjs';
const copy={
  zh:{toggle:'双语对照',language:'对照语种',loading:'正在载入对照正文…',error:'未能载入对照正文。',empty:'此语种没有对应章节。',retry:'重试',languages:{zh:'简体中文',ja:'日语',en:'英语'}},
  ja:{toggle:'対訳表示',language:'対訳の言語',loading:'対訳を読み込み中…',error:'対訳を読み込めません。',empty:'対応する節がありません。',retry:'再試行',languages:{zh:'簡体字中国語',ja:'日本語',en:'英語'}},
  en:{toggle:'Parallel reading',language:'Comparison language',loading:'Loading the comparison…',error:'Could not load the comparison.',empty:'No corresponding section.',retry:'Retry',languages:{zh:'Simplified Chinese',ja:'Japanese',en:'English'}},
};
export const parallelReaderCopy = locale => resolveLocaleCopy(copy,locale);
