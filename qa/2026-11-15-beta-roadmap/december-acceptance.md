# 2026-12-04 Beta 演出资料验收

本批接续 `5a416e5d8` 的 [第三批验收](third-acceptance.md)，在独立 `beta` 工作树修订三条演出档案。三条记录沿用原有 ID。简中、日文和英文源稿附字段证据，台湾和香港繁体由生成器生成。

- `witch-assembly` 记录 2022 年 4 月 15 日与 16 日在東京豊洲 PIT 举行的联合演出及谈话活动。《現象》是同场馆另行售票的 V.W.P 专场。[联合演出公告](https://kamitsubaki.jp/news/2022/01/22/1113/) · [追加谈话公告](https://kamitsubaki.jp/news/2022/02/17/1288/)
- `fukakai-two` 保留系列日期跨度。Q1 与 Q2 在虚拟场馆 PANDORA 演出，REBUILDING 在豊洲 PIT 举行。已移除系列条目共用的场馆标记。[花譜官方年表](https://kaf3rdanniversary.kamitsubaki.jp/history/)
- `sinka-live` 以 2023 年 3 月 4 日花譜《不可解参（想）》EP.0 为系列起点，并区分 6 月 18 日的ヰ世界情绪 EP.Ⅰ。[Z-aN 重播公告](https://www.zan-live.com/zh-TW/news/369) · [EP.0 活动记录](https://kamitsubaki.jp/event/2023/03/04/1829/) · [EP.Ⅰ 活动记录](https://kamitsubaki.jp/event/2023/06/18/2015/)

## 检查结果

| 检查 | 结果 |
| --- | --- |
| `node scripts/validate-content.mjs` | 1,841 个实体，5,253 篇正文匹配原始哈希，6 篇匹配已有审计修订，0 错误，1,036 条待译警告 |
| `node scripts/run-tests.mjs` | 1,091 项通过，0 失败。相邻后端仓库缺失，跨仓库用例由运行器跳过 |
| `node scripts/check-fan-archive.mjs` | 无 schema 错误、无悬空关系、0 处语言事实差异，64 条字段证据 |
| `node scripts/archive-snapshot.mjs --check` | 7 个不可变快照通过核对，原有快照继续保留 |
| `pnpm build:beta` | 12,385 个页面构建通过，站点地图含 12,110 个可索引页面 |
| `node scripts/v3/check-built-links.mjs` | 12,387 个 HTML、15,089 个站内目标和 30 个动态路由，缺失链接、旧路径与未解析引用均为 0 |
| `node scripts/audit-pages-assets.mjs dist` | 19,518 个文件，距 Pages 的 20,000 个文件上限余 482。最大文件 `ai-index.json` 为 22.57 MiB |
| 本机 Chrome | 320px 桌面设备模拟下，五语言共 15 个演出页面返回 200，正文及场馆标记符合本批改动，未出现页面横向溢出或脚本异常。静态 manifest 和实际请求的快照版本一致 |

本批快照为 `a1dad3f4d9894fd7fbb9ed7a1e7de882797289781de59729b82dad4dcb6edbba`，大小 6,000,414 字节。浏览器通过本机静态预览核对，远端请求已拦截。曲目、坐标、后续独立场次的资料、正式账号和真实设备验收仍待完成。档案覆盖、未核实身份及字段见 [本批审计](december-audit.json) 和 [下一批资料线索](next-data-review.md)。
