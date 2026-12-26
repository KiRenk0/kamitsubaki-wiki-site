import { resolveLocaleCopy } from './i18n.mjs';
const copy = {
  zh:{title:'局部关系图', loading:'正在读取关联词条…', error:'暂时无法读取关联词条', retry:'重试', list:'关联词条列表'},
  ja:{title:'関連項目の小図', loading:'関連項目を読み込み中…', error:'関連項目を読み込めません', retry:'再試行', list:'関連項目一覧'},
  en:{title:'Local relationship graph', loading:'Loading related entries…', error:'Related entries could not be loaded', retry:'Retry', list:'Related entries'},
};
export const egoGraphCopy = locale => resolveLocaleCopy(copy,locale);
