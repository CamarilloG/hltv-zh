<div align="center">

# 🔥 HLTV 终于有中文版了！一个油猴脚本，把 HLTV.org 整站翻成简体中文，还顺手干掉了博彩广告

**看 CS2 新闻再也不用开翻译插件逐段复制 —— 装上就是中文、干净的 HLTV：菜单、新闻、论坛、比赛页全汉化，「立即捡钱」博彩广告和满屏赔率全部消失**

[![Greasy Fork](https://img.shields.io/badge/Greasy%20Fork-一键安装-red?logo=greasyfork)](https://greasyfork.org/zh-CN/scripts/602378)
[![Greasy Fork 安装量](https://img.shields.io/greasyfork/dt/602378?label=安装量)](https://greasyfork.org/zh-CN/scripts/602378)
[![Tampermonkey](https://img.shields.io/badge/Tampermonkey-userscript-00485B?logo=tampermonkey)](https://www.tampermonkey.net/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
![CS2](https://img.shields.io/badge/CS2-HLTV%20中文-orange)

</div>

![HLTV 中文首页](docs/home.png)

> HLTV 是全世界最大的 CS2 / CS:GO 资讯站，比赛、排名、转会、选手数据都在这里 —— 可它**只有英文**。
> 这个脚本让你打开 hltv.org 就看到中文：导航菜单、侧边栏、比赛结果、战队排名、选手数据、转会动态全部汉化，**新闻和论坛帖子自动机翻**，同时尽量保留 **Major、IGL、VRS、Rating 等圈内术语以及战队、选手、赛事原名**。

## 😤 为什么你需要它

用浏览器自带的整页翻译刷 HLTV，你大概见过这些：

- `Major` 被翻成「特锦赛」「主要的」，`AWP` 变成「狙击步枪」，`Rating 2.0` 变成「评级 2.0」
- 战队名 `Spirit` 被翻成「精神」，`Liquid` 成了「液体」，`Vitality` 成了「活力」
- 一翻译整个页面的筛选器、下拉框直接失灵

**这个脚本专门为 HLTV 写的**，不是通用翻译：

| | 浏览器整页翻译 | **hltv-zh** |
|---|---|---|
| 菜单 / 按钮 / 标签 | 机翻、常翻错 | ✅ 人工词表，400+ 条精确对照 |
| 战队、选手、赛事名 | ❌ 被乱翻 | ✅ 菜单与带链接原名保留英文（机翻段内纯文本偶有意译） |
| Major / IGL / VRS / Rating / KAST / ADR | ❌ 被意译 | ✅ 专门做术语保护，尽量保留英文 |
| 新闻标题、正文、论坛帖子 | 能翻 | ✅ 必应翻译（网页版，当前由必应 LLM 驱动），链接照常能点 |
| 国家地区、日期、「3 days ago」 | 时好时坏 | ✅ 「3 天前」「2026 年 10 月 26 日」 |
| 转会动态 | 语序别扭 | ✅ 「shalfey 从 ex-RUSTEC 转会至 GamerLegion」 |
| 筛选器、下拉框 | ❌ 可能失灵 | ✅ 提交值不变，功能和原站一样 |
| 博彩广告、赔率、赞助横幅 | ❌ 原样保留 | ✅ 页面加载前即屏蔽，不闪屏、直播源链接不受影响 |
| 不想要机翻时 | 关掉整个插件 | ✅ 油猴菜单一键关机翻，保留菜单汉化 |

## 📸 效果

**新闻文章页**：标题、导语、正文自动汉化，带链接的战队/选手名与常见术语尽量保留英文

![HLTV 新闻中文翻译](docs/news.png)

**比赛页**：BP 过程、地图、直播源、侧栏全部汉化

![HLTV 比赛页中文](docs/match.png)

## ⚡ 30 秒装好

1. **装一个脚本管理器**：在浏览器扩展商店安装 [Tampermonkey（油猴）](https://www.tampermonkey.net/)（Violentmonkey 或 ScriptCat 也可以）。
2. **开启脚本运行权限（Chrome 138+ / 新版 Edge 必做）**：
   - 打开浏览器扩展管理页（地址栏输入 `chrome://extensions` 或 `edge://extensions`），找到 **Tampermonkey**，点进「详情」，把 **「允许运行用户脚本 / Allow User Scripts」** 打开（老版本浏览器如果看不到这一项，把扩展管理页右上角的「开发者模式」打开就行）。
   - 这一步没开的话，脚本装完也不会生效。
3. **点下面链接安装脚本**：
   - **Greasy Fork（推荐，自动更新）**：[HLTV 中文汉化](https://greasyfork.org/zh-CN/scripts/602378)
   - **GitHub 直装**：[hltv-zh.user.js](https://github.com/CamarilloG/hltv-zh/raw/main/hltv-zh.user.js)（适合手动安装，日常使用推荐优先选上面的 Greasy Fork，能自动获取后续更新）
4. **首次打开允许访问必应**：打开 [hltv.org](https://www.hltv.org/)，第一次自动机翻时油猴会弹窗询问是否允许访问 `bing.com`，点 **「总是允许」** 即可（国内网络会自动走可用的必应节点，不用额外折腾）。

完事。之后每次打开 HLTV 都是中文。

## 🧠 都翻了什么

- **固定文字（词表翻译，秒出）**：顶部导航和下拉菜单（含小游戏、年度奖项、Brain 与登录弹窗）、设置弹窗、侧边栏、比赛 / 结果 / 赛事 / 数据 / 排名列表、战队页（含排名趋势、贴纸、粉丝数与 FAQ）、选手页、转会页、比赛详情页（真实 BP 与模拟 BP、地图数据、历史交锋、VRS 预测、直播源）、赛事详情页（奖金分配、名次、赛制、集锦）、新闻页和论坛页的按钮与小标题
- **国家地区**：「Russia」→「俄罗斯」「Europe」→「欧洲」
- **日期与相对时间**：「3 days ago」→「3 天前」，「26th of October 2026」→「2026 年 10 月 26 日」
- **机器翻译（必应，自动）**：新闻标题和正文、直播更新类文章（如转会追踪、赛场实时快讯的导语、要点与逐条更新）、文内延伸阅读卡片、论坛帖子、最新动态（对阵讨论项保留原队名）、战队页 AI 摘要与 FAQ、比赛页 BP 说明与评论、赛事页集锦描述
- **尽量保留英文 / 不翻的**：菜单和列表里的战队名、选手 ID、赛事名、地图名，以及文章/帖子中带链接的战队和选手原名；HLTV、Major、MVP / EVP、Top 20、VRS、FPL、RMR、MR12、LAN、CS2、Rating、KAST、ADR、FACEIT、IGL、AWP、Bo3 等 CS 圈术语也做了保护（新闻标题或正文里以纯文本出现的专有名词受机翻影响，偶尔仍可能被意译）。**页脚不翻**。

## 🚫 顺手去广告

HLTV 上的博彩广告有多烦，用过的都知道。脚本**在页面加载前就会启动**，默认帮你清掉：

- 「今日赛事 … 立即捡钱」博彩广告框、整页背景广告（切页刷新不再闪一下，点两侧空白也不会误弹推广页）、页面里的各种图片横幅
- 比赛页的赔率表与博彩公司列表、比赛列表里每场比赛旁的赔率与博彩分析按钮
- 侧栏「AWARD BY / RANKING BY」赞助行、排名页赞助横幅
- 顶部导航（含移动端菜单）里的「博彩」入口

广告按「经 HLTV `/out2/` 跳转的图片链接」与固定博彩区域识别，不依赖 HLTV 随机生成的类名；直播源、论坛外链不经过 `/out2/`，不会被误伤。页脚不动。

## ⚙️ 设置

点浏览器右上角的油猴图标，可以看到 3 个菜单项（开关选择会自动记住）：

- 「机器翻译：已开启（点击关闭）」：关掉之后只保留菜单、标签这类固定文字的汉化，新闻和论坛恢复英文原文。
- 「去广告：已开启（点击关闭）」：关掉后广告和赔率恢复显示。
- 「清空翻译缓存」：当某条旧译文想重新翻，或想清理本地已保存的译文缓存时点一下即可。

如果遇到网络波动导致机翻暂时失败，页面右下角会弹出一个轻量提示，点击「重试」就能重新翻译（也可以点「关闭」收起）；平时翻译正常时完全不显示，不打扰看页面。

## 🔒 隐私说明

- 机翻请求采用**匿名模式**发往微软必应翻译（`bing.com`），**不携带浏览器里的微软账号或 Cookie**，仅发送页面上待翻译的公开英文段落（新闻、帖子、简介等）。
- 译文缓存在本地油猴存储里，看过的内容不会重复请求，也可随时在油猴菜单里点「清空翻译缓存」清除。
- 不想把任何文字发出去？在油猴菜单里关掉「机器翻译」即可，词表汉化和去广告完全在本地完成。

## 🤔 常见问题

**装完脚本打开 HLTV 还是英文？** Chrome 138+ 或新版 Edge 需要先在浏览器扩展管理页找到 Tampermonkey → 点「详情」→ 打开「允许运行用户脚本 / Allow User Scripts」，再刷新页面即可生效。

**新闻刚打开还是英文？** 机翻需要等必应返回，通常半秒到几秒，之后会写入本地缓存。

**有些赛事名或队名在新闻里被翻成了中文？** 菜单、列表以及文章里带链接的战队/选手名都会保留英文，但新闻标题和正文里的纯文本专有名词（或赛事名里的普通单词，如「Masters」→「大师赛」）交给必应机翻时，偶尔仍会被意译；常见 CS 术语已做保护。

**机翻突然不工作了？** 如果是网络临时波动，点页面右下角提示里的「重试」即可。脚本用的是必应网页版翻译，若持续失败可能是必应接口改版所致，此时菜单汉化不受影响，欢迎 [提 Issue](https://github.com/CamarilloG/hltv-zh/issues)。

**有广告没去干净，或者正常内容被藏了？** 欢迎提 Issue，附上页面链接。

**发现漏译或翻错？** 欢迎提 Issue 或 PR，最好附上页面链接和截图。

## 🛠️ 实现原理（给想改的人）

- 去广告（`document-start` 独立运行）：页面解析前先注入 CSS 隐藏规则表（覆盖博彩广告框、赔率、比赛列表博彩分析按钮及桌面/移动端导航的「博彩」入口）；`body` 出现后立即清除整页背景广告内联样式与 `data-href`（消除首屏闪烁与两侧误点，未抢先清除时用事件拦截兜底），并配合 `MutationObserver` 监听样式重写与动态插入的 `/out2/` 广告空壳 `div`。
- 词表层（`DOMContentLoaded` 后运行）：`DICT` 精确匹配 + `PATTERNS` 正则句式（含真实与模拟 BP、地区与日期）+ `CONTEXT` 按位置区分同词异义；跳过待机翻目标避免半译冲突，并由 `MutationObserver` 补译动态内容。
- 机翻与缓存层：以 `anonymous: true` 匿名请求必应网页版 `ttranslatev3`（`@connect bing.com`，按 `finalUrl` 自动适配 `www.bing.com` / `cn.bing.com`）；段落里的链接、图片换成占位符只翻文字，回填校验通过后放回原节点再落盘，CS 术语用 `{{…}}` 标记保护；本地缓存按 16 桶分片存储并写前合并，避免多标签页互相覆盖；内置并发控制、退避熔断与右下角独立 Shadow DOM 失败重试提示。
- 下拉框：没有 `value` 的 `<option>` 先把英文写回 `value` 再改显示文字，提交给 HLTV 的值不变。

## 🙏 致谢

去广告的思路参考了 [wolfcon/RIP-HLTV-BET](https://github.com/wolfcon/RIP-HLTV-BET)（MIT），本脚本按 2026 年的 HLTV 页面重新实现，未复制其代码。

## English

**hltv-zh** is a userscript (Tampermonkey / Violentmonkey / ScriptCat) that translates [HLTV.org](https://www.hltv.org/) into Simplified Chinese. It translates menus, tabs, sidebars, live/simulated vetoes, countries, and dates with a hand-made dictionary, and anonymously translates news articles, live updates, and forum posts via Bing Translator (web). Linked team/player/event names and CS2 terms (Major, IGL, VRS, Rating, KAST, ADR…) are kept in English whenever possible. It also removes betting ads, background ads, odds, betting analytics buttons, and sponsor banners before page render. Machine translation, ad blocking, and cache clearing are all available from the userscript menu.

---

关键词：HLTV 中文、HLTV 汉化、HLTV 去广告、HLTV 屏蔽博彩广告、HLTV 中文版、HLTV 翻译、hltv.org 中文、HLTV 油猴脚本、CS2 新闻中文、CS2 资讯、CSGO 新闻翻译、Tampermonkey 脚本、HLTV Chinese translation、HLTV userscript

本项目与 HLTV.org 无关，仅在你的浏览器里改变页面显示。MIT License.
