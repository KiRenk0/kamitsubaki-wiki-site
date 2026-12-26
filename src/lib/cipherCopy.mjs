import { resolveLocaleCopy } from './i18n.mjs';
const copy = {
  zh:{ title:'暗号观测档案室', intro:'按线索回看解谜过程，在试验台复现每一步。', all:'展开全部考据', clue:'原始线索', hint:'提示', deduction:'推导过程', passphrase:'合言葉', reveal:'揭晓档案', check:'验证', incorrect:'合言葉不匹配', invalid:'无法转换此输入', shift:'字母移位', input:'输入文字', output:'转换结果', encoding:'文字编码', bpm:'BPM', tonic:'调性主音', blend:'混合模式', opacity:'不透明度', layer:'图层', canvas:'叠图预览', resolved:'已解明', observing:'观测中', back:'观测实验室', modes:{multiply:'正片叠底',darken:'变暗',screen:'滤色',difference:'差值'} },
  ja:{ title:'暗号観測アーカイブ', intro:'手がかりをたどり、ツールで解読の手順を再現できます。', all:'考察をすべて表示', clue:'元の手がかり', hint:'ヒント', deduction:'推理の手順', passphrase:'合言葉', reveal:'記録の公開', check:'確認', incorrect:'合言葉が違います', invalid:'入力を変換できません', shift:'文字シフト', input:'入力テキスト', output:'変換結果', encoding:'文字コード', bpm:'BPM', tonic:'調の主音', blend:'合成モード', opacity:'不透明度', layer:'レイヤー', canvas:'重ね合わせのプレビュー', resolved:'解明済み', observing:'観測中', back:'観測ラボ', modes:{multiply:'乗算',darken:'比較（暗）',screen:'スクリーン',difference:'差の絶対値'} },
  en:{ title:'Cipher Vault', intro:'Follow the clues and reproduce each deduction at the workbench.', all:'Reveal all research', clue:'Original clue', hint:'Hint', deduction:'Deduction', passphrase:'Passphrase', reveal:'Unlocked archive', check:'Check', incorrect:'Passphrase does not match', invalid:'This input could not be converted', shift:'Letter shift', input:'Input text', output:'Result', encoding:'Text encoding', bpm:'BPM', tonic:'Tonic', blend:'Blend mode', opacity:'Opacity', layer:'Layer', canvas:'Layer preview', resolved:'Solved', observing:'Under observation', back:'Observatory Labs', modes:{multiply:'Multiply',darken:'Darken',screen:'Screen',difference:'Difference'} },
};
const workbench = {
  zh: {
    empty:'当前暂无已归档的官方暗号企划记录。下方试验台可用于字母移位、文字编码、乐理映射和图层混合。',
    workbench:'观测解码试验台', caesar:'字母移位', offset:'移位量', music:'乐理映射', layers:'叠图检视器',
    direction:'转换方向', encode:'编码', decode:'解码', chooseTonic:'选择主音',
    files:'选择本地图片', imageRules:'选择 2 至 6 张 PNG、JPEG 或 WebP 图片。图片仅在此浏览器内处理，不会上传。',
    invalidFiles:'请选择 2 至 6 张有效的 PNG、JPEG 或 WebP 图片。',
    reading:'正在读取图片…', ready:'已载入 {count} 张图片。', reset:'重置图层',
  },
  ja: {
    empty:'現在、公式の暗号企画のアーカイブはありません。下の作業台では、文字シフト、文字コード変換、音楽マッピング、画像の合成を試せます。',
    workbench:'観測解読ワークベンチ', caesar:'文字シフト', offset:'シフト量', music:'音楽マッピング', layers:'画像レイヤー合成',
    direction:'変換方向', encode:'エンコード', decode:'デコード', chooseTonic:'主音を選択',
    files:'ローカル画像を選択', imageRules:'PNG、JPEG、WebP の画像を 2〜6 枚選んでください。画像はブラウザー内で処理され、アップロードされません。',
    invalidFiles:'有効な PNG、JPEG、WebP の画像を 2〜6 枚選んでください。',
    reading:'画像を読み込み中…', ready:'{count} 枚の画像を読み込みました。', reset:'レイヤーをリセット',
  },
  en: {
    empty:'No official cipher projects have been archived yet. Use the workbench below to shift letters, convert text encodings, map music values, and blend images.',
    workbench:'Cipher Workbench', caesar:'Caesar shift', offset:'Shift amount', music:'Music mapping', layers:'Image layer viewer',
    direction:'Conversion direction', encode:'Encode', decode:'Decode', chooseTonic:'Select a tonic',
    files:'Choose local images', imageRules:'Choose 2 to 6 PNG, JPEG, or WebP images. Your browser processes the images locally without uploading them.',
    invalidFiles:'Choose 2 to 6 valid PNG, JPEG, or WebP images.',
    reading:'Reading images…', ready:'{count} images loaded.', reset:'Reset layers',
  },
};
export const cipherTitle = Object.fromEntries(Object.entries(copy).map(([locale,c])=>[locale,c.title]));
export const cipherSummary = Object.fromEntries(Object.entries(copy).map(([locale,c])=>[locale,c.intro]));
export const cipherCopy = locale => ({
  ...resolveLocaleCopy(copy, locale),
  ...resolveLocaleCopy(workbench, locale),
});
