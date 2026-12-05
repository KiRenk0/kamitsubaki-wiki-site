# 2026-12-05 Fan Archive Beta 验收

在独立的 Beta 工作区使用 Node 22.23.4 和 pnpm 11.1.1。编辑与新建源稿继续指向 `KiRenk0/kamitsubaki-wiki-site:beta`。站点构建使用 18430 本地入口以及 18431、18432 的隔离服务地址。

## 资料与来源

| 范围 | 当前覆盖 |
| --- | --- |
| 档案快照 | 1,853 个实体、3,920 条关系、518 个 Chronicle 事件、92 条字段证据 |
| F04／F07／F09 | 1,559 首歌曲，155 首含制作署名，807 首有媒体记录，1 首有实证 BPM，1 首有来源风格标签 |
| F02／F05 | 26 个演出或活动，10 个有曲目，2 个曲目完整，3 个活动记录含坐标，7 个含票务 |
| F06／F19 | 3 条带日期的视觉记录，6 个独立实体物品、4 个发行版次，共 2 个条码 |
| Chronicle | 69 个事件补齐日语和英语，共减少 138 条待译警告，剩余 898 条 |
| 许可与正文 | 三语署名按当地语言显示，许可代码和来源身份仍纳入差异审计。69 个来源文件登记全文件修订前后哈希，其中 36 个新增文件以空值标示无前版 |

- SINKA EP.0 至 EP.Ⅵ 有 160 条可见音乐章节。七场曲目均标为部分，原发行章节编号保留，EP.0 回看内容另列。花譜《不可解弐》有 Q1、Q2 和 REBUILDING 三条独立记录。2022 年《魔女集会》仍区分 JOINT LIVE、TALK EVENT 和另有票务的《現象》。[SINKA 分场与官方目录](sinka-episodes-acceptance.md)
- `ichinose-ruri`、`official-fan-salons`、`radio-recordings` 和 `release-presentations` 仍标作待核实并附 `noindex`。已证实身份的《幻視録》发行纪念谈话与浅草桥 TCG 公开录制另立条目。录制按公告列为预定。MYU 后续个人活动、PALOW. 是否为原版裏命的明确署名设计者，以及大沼パセリ首投日和个人转入／签约日期均保留待核实。[复核与出处](next-data-review.md)
- 《マーシャル・マキシマイザー》使用原版 2021-08-21、2 分 45 秒和 190 BPM。《身空歌》的风格来自对应发行报道的明确编辑标签。以发行商目录核实《幻視録》普通版 CD 的 JAN `4524135284006`。[原始投稿](https://www.nicovideo.jp/watch/sm39217773) · [作者伴奏资料](https://drive.google.com/drive/folders/1pV4HlR7OeTotUBctcn3kcPXem7t3Dbd8) · [《身空歌》报道](https://realsound.jp/2024/01/post-1545387.html) · [发行商目录](https://www.ponycanyon.co.jp/music/PCCG000002489)
- Chronicle 第一批校对了 20 条早期事件。第二批将 2025 年 1 月至 4 月的 49 条记录按公告日期和标题与官网逐项匹配，原事件 ID、日期和简中字段均保留，另写日语和英语的标题及摘要。Chrome 逐一打开 49 条原公告，均返回 200 且标题相符。[2025 年 1 月官网档案](https://kamitsubaki.jp/news/page/25/) · [修订登记](../../docs/v3/reports/content-amendments.json)

## 已完成且实测通过

| 命令 | 实际输出 |
| --- | --- |
| `pnpm exec node --version` | `v22.23.4` |
| `node scripts/run-tests.mjs` | 1,094 通过、0 失败。运行器在收集前排除了依赖相邻后端仓库的 5 个测试文件 |
| `pnpm exec astro check` | 964 个文件，0 错误、0 警告、127 条提示 |
| `pnpm docs:check` | 227 份 Markdown 的本地链接通过 |
| `pnpm validate:content` | 1,853 个实体、518 个事件、5,247 篇原正文哈希通过、12 篇迁移正文修订与 69 个来源文件登记匹配、0 错误、898 条待译警告 |
| `pnpm i18n:generate` | 已同步需要更新的繁体源稿。最终构建复验显示 5,294 个文件无变动，生成的 Markdown 和站点配置均为 0 |
| `pnpm archive:audit`、`node scripts/check-fan-archive.mjs` | 0 条未解决关系、0 处语言事实差异、92 条字段证据；4 条待核实身份、2 条未核实字段 |
| `node scripts/archive-snapshot.mjs`、`node scripts/archive-snapshot.mjs --check` | 当前快照 `294bf294356110df70883cfbc05c04f54f4c5299426b85005bf4b1a6ad42aeac`，占 6,078,591 字节，9 个不可变快照校验通过；构建快照与登记文件逐字节一致 |
| 图库派生清单生成和检查 | `sync-gallery-entities.mjs --frontend-only` 后 `--check` 通过，67 个对象；导入与公开清单各 1,011 张，其中 9 张站内素材尚未关联条目，缺失引用 0 |
| `pnpm build:beta` | Astro 构建 12,445 页，12 分 10 秒；站点地图含 12,170 个可索引网址。Pagefind 五种语言各 2,351 条，11,755 个片段打成 80 包，507 个索引打成 75 包 |
| `node scripts/v3/check-built-links.mjs` | 扫描 12,447 个 HTML、检查 15,149 个链接目标与 30 条动态路由。缺失、退役、未解析引用均为 0 |
| `node scripts/audit-pages-assets.mjs dist` | 19,578 个文件，距 20,000 上限还有 422 个，脚本仍发出接近上限的提示。最大单件 `ai-index.json` 为 22,307,708 字节（21.27 MiB），距 25 MiB 上限有 3,906,692 字节 |
| Wrangler 编译及 `node scripts/check-archive-edge.mjs` | Wrangler 4.150.0 编译通过。workerd/D1 检查了真实构建的片段与索引字节、HEAD、方法和语言校验、隐私、CSRF、并发认领、修订冲突及房主同步。身份来自本地测试绑定 |
| Chrome 158.0.8127.38、编译的本地 Pages Functions 和静态产物 | 五种语言 × 明暗主题 × 320/1440px 共 20 组、275 项检查通过，获取 417 个 Pagefind 资源，0 个页面脚本错误和 0 个未预期的本机 HTTP 错误。[逐场景结果](december-05-browser.json) |

Chrome 检查了七场 SINKA 的独立路由、系列链接、待核实条目的 `noindex`、三语署名与 Beta 编辑目的地，实测键盘打开 190 BPM 的三维 Genome 点、来源风格筛选、JAN 查询、Atlas 坐标、视觉日期、Live Mode 曲目及全站搜索。五语言均通过 320px 下打开 Chronicle 新译事件并显示官方链接。另测简中与日文搜索，使用 SINKA EP.Ⅲ 演出全名各返回 1 条并命中对应演出。仅用 `シャーマニズム` 检索时，两种语言的首批 12 条结果均未出现该场演出。

## 代码已实现但受环境限制未验证

- Observatory、账号数据、社区和 Observation Room 使用本地服务和测试身份验证。正式账号登录与生产 Cookie、跨真实账号的房间同步仍待专用 Beta 环境。
- 网页提供有记录的播放器与扫码入口。第三方平台外网播放、实体包装真机相机扫码、iOS／Android 权限交互待现场验收。

## 需人工／运维介入的外部阻断

- S01 的真实维护成本、2026 年收支与年度报告由维护者提供。项目的金额、日期及报告数据为空，页面使用“待公布”。
- 验收环境缺相邻后端仓库，前端的完整测试运行排除了跨仓库用例。图库已重建站点侧派生清单，后端清单需要相应工作区。
- 生产 Nearby 的同源代理、Cookie 范围、正式 D1 绑定、删除账号接线和地图域名限制由部署维护者确认。中国大陆及海外的真机网络与 Geolocation 仍需各地实测。运维清单位于主线工作区的 `docs/nearby/VERIFICATION.md`。
