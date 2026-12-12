import { resolveLocaleCopy } from './i18n.mjs';
const copy = {
  zh: { setlist:'演出歌单', lineage:'现场演出履历', debut:'首演', opening:'开场', main:'主篇', interlude:'间奏', encore:'安可', forms:'衣装与形态系谱', illustrator:'角色设计', appearance:'初次登场', era:'时期', songs:'代表曲目', gallery:'查看关联影像', eras:{'era1-founding':'创立期','era2-expansion':'扩张期','era3-transmedia':'跨媒体期','era4-new-era':'新纪元'} },
  ja: { setlist:'セットリスト', lineage:'ライブ披露の履歴', debut:'初披露', opening:'オープニング', main:'本編', interlude:'幕間', encore:'アンコール', forms:'衣装・形態の系譜', illustrator:'キャラクターデザイン', appearance:'初登場', era:'時代', songs:'代表曲', gallery:'関連画像を見る', eras:{'era1-founding':'創立期','era2-expansion':'拡張期','era3-transmedia':'クロスメディア期','era4-new-era':'新時代'} },
  en: { setlist:'Setlist', lineage:'Live performance history', debut:'Debut', opening:'Opening', main:'Main set', interlude:'Interlude', encore:'Encore', forms:'Costumes and forms', illustrator:'Character design', appearance:'First appearance', era:'Era', songs:'Representative songs', gallery:'Browse related images', eras:{'era1-founding':'Founding','era2-expansion':'Expansion','era3-transmedia':'Transmedia','era4-new-era':'New era'} },
};
export const liveArchivesCopy = locale => resolveLocaleCopy(copy, locale);
