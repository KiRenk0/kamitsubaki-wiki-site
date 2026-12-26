# 2026-12-04 SINKA LIVE 分场验收

Beta 新增 EP.0 至 EP.Ⅵ 七条公演，系列索引保留原 `sinka-live` ID。各场日期来自主办方公演页或公告，EP.0 的编号另由 Z-aN 重播公告确认。原有 `yoyogi-arena-2024` 记录两天合办的活动，新增的 `vwp-phenomenon-ii` 仅对应第一天的 V.W.P 专场。幕张《現象Ⅱ（再）》仍属于单独场次。

- EP.0 至 EP.Ⅳ 及 EP.Ⅵ 为线上直播，EP.Ⅴ 在国立代々木競技場第一体育館举行。按场提供日期、表演者、来源与公开票务入口。[Z-aN 重播公告](https://www.zan-live.com/zh-TW/news/369) · [EP.Ⅴ 主办公告](https://kamitsubaki.jp/news/2023/12/17/2919/) · [EP.Ⅵ 公演页](https://kamitsubaki.jp/event/2025/03/27/5752/)
- 七场合计收录 160 条可从官方发行目录确认的曲目，EP.0 至 EP.Ⅵ 分别为 20、22、22、22、23、31、20 条。保留原章节号，DISCOTHEQUE 章节暂未进入歌曲统计，七场均标为部分。EP.0 的三首回看限定曲目单列于正文。[EP.0](https://findmestore.thinkr.jp/products/ktr-100-0162) · [EP.Ⅰ](https://findmestore.thinkr.jp/products/ktr-100-0168) · [EP.Ⅱ](https://findmestore.thinkr.jp/products/kok-100-0063) · [EP.Ⅲ](https://findmestore.thinkr.jp/products/ktr-100-0165) · [EP.Ⅳ](https://findmestore.thinkr.jp/products/ktr-100-0167) · [EP.Ⅴ](https://findmestore.thinkr.jp/products/ktr-100-0184) · [EP.Ⅵ](https://findmestore.thinkr.jp/products/ktr-100-0222)
- 按发行目录补了 EP.0 至 EP.Ⅳ 的合作表演者。EP.Ⅴ 的五首《魔女ぷらす》合作曲已连接对应作品。[《魔女ぷらす》发行公告](https://kamitsubaki.jp/news/2024/11/02/4965/)

| 检查 | 结果 |
| --- | --- |
| `node scripts/validate-content.mjs` | 1,848 个实体，原始正文哈希 5,253 篇，匹配审计修订 6 篇，0 错误，1,036 条待译警告 |
| `node scripts/check-fan-archive.mjs` | 0 处语言事实差异，78 条字段证据 |
| `node scripts/archive-snapshot.mjs --check` | 8 个不可变快照通过校验 |
| `node scripts/run-tests.mjs` | 1,091 项通过，相邻后端仓库缺失，跨仓库用例由运行器跳过 |

本轮中间快照为 `9160125f9b35f3e7b80d602fee4e1b035225f995d04294eb0d83dcad103efed3`，共 6,044,397 字节，已由 12 月 5 日含全部档案增补的快照取代。[当时的机器审计](sinka-episodes-audit.json) · [最新验收](december-05-acceptance.md)
