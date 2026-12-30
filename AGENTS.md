# AGENTS.md

本文件写给以后接手本仓库的 Agent。开始前先读 [README.md](README.md) 和本文件；若文档与代码、工作流或用户最新要求冲突，以实际代码和用户最新要求为准，并同步修正文档。

## 项目概览

- 站点：SplayTree1212 的个人博客，内容全部为简体中文。
- 仓库：https://github.com/SplayTree1212/blog （公开）。线上地址：https://splaytree1212.github.io/blog/ 。
- GitHub Pages 项目站点，没有自定义域名，全站都位于 `/blog/` 子路径下。
- 生成器：Hugo extended `0.173.1`。主题：PaperMod，Git 子模块固定在 `2ede2cd`，要求 Hugo 不低于 `0.158.0`。
- 推送 `main` 后由 GitHub Actions 构建并部署到 GitHub Pages，通常 1 到 2 分钟生效。
- 现有功能：全站搜索、标签、归档、RSS、亮暗主题、giscus 评论、GoatCounter 访问统计、GitHub Issue 自动发布文章。

## 与用户的协作约定

- 回答、进度和文档使用简体中文；代码、命令、日志与报错保持原文。界面、文档、回复中都不要使用 emoji。
- 尽量不使用 PowerShell；如果确实必须使用，先征求用户同意。优先使用文件读写工具和直接调用 git。
- 不确定的事先问用户。需要下载超过 10 MB 的文件时交给用户处理。权限不足时说明情况并申请，不要绕过权限或扩大沙箱权限。
- 谨慎对待数据操作：不要重写 git 历史、不要 force push、不要删除未确认的内容。仓库是公开的，不要提交密钥、令牌、邮箱、本机代理或私有配置。
- 用户会直接通过 GitHub 网页修改文件，也会通过 Issue 发布文章。推送前必须先 `git fetch origin` 并检查 `HEAD..origin/main`；如果有远程新提交，先 rebase、重新验证再推送，绝不能覆盖用户改动。
- 设计原则：易用、简洁、现代；复杂功能要考虑性能，避免不必要的阻塞请求和大体积资源。
- 完成改动后同步更新 `README.md`；如果影响了后续 Agent 的协作方式，也同步更新本文件。

## 用户让 Agent 代发文章时的流程（必须遵守）

当用户说“帮我发博客”“把这篇发上去”之类，并把正文、草稿或素材交给你时，必须按以下顺序处理。这个流程适用于 Agent 代发新文章；用户自己通过 Issue 或 GitHub 网页发文时，按对应方式处理。

1. **整理为标准 Markdown，并处理标题与目录**
   - 用户给的格式可能不是标准 Markdown，可能用“（加粗）”之类的文字标记格式。要把它转换成标准 Markdown：例如原文用“（加粗）重点是……”表示重点时，最终应写成 `**重点是……**`，并在成稿中删掉“（加粗）”这类格式说明。斜体、标题、引用、列表、代码块、链接、分隔线等也按标准 Markdown 规范化。
   - 做好标点、分段、标题层级、列表、引用、代码块和链接的整理。只做格式转换、分段和必要的错别字修正；不要擅自改写用户观点、语气，也不要增删事实性内容。拿不准用户某个标记或句子的含义时，先问用户。
   - 站点已启用 PaperMod 自动目录（`ShowToc: true`、`TocOpen: false`）：正文有标题时会自动生成可折叠的“目录”，不要重复插入手工目录。按内容整理出清晰、不过度细碎的标题层级；如果文章较长但没有可用标题，应补充合适的标题让自动目录出现，并在确认稿中说明。
   - 代码块、引用、图片、链接等按标准 Markdown/Hugo 写法处理。图片或外部素材如涉及版权、隐私或展示方式不确定，先问用户。

2. **处理标签**
   - 用户明确写了标签，就使用用户给的标签。
   - 用户没写标签时，默认在 front matter 中添加 `tags: ["随记"]`。
   - 如果判断这篇文章不适合归入“随记”（例如技术教程、工具介绍、项目发布等），不要自行改用其他标签，也不要留空；先向用户说明理由并提出建议，等用户决定。
   - 站点不使用分类，不要添加 `categories`。

3. **发布前做隐私检查**
   - 在把处理稿交给用户确认之前，检查标题、正文、front matter、文件名、链接、代码块、图片与附件及其元数据，确认其中不含隐私信息。发现隐私信息时先删除、打码或匿名化，再交给用户确认；对是否保留、如何脱敏有疑问时先问用户。
   - 至少排查：真实姓名、手机号、邮箱、证件号、住址或精确位置、工作单位或学校、银行卡或支付账号、订单号、账号密码、API Token、私钥、内网地址、本机用户名或绝对路径、私人聊天记录，以及他人的姓名、联系方式、照片等。
   - 图片要检查是否露出头像、真实姓名、聊天内容、通知栏、证件、住址或定位信息，并注意移除 EXIF 等元数据。引用他人内容时也要注意第三方隐私和版权。
   - 在确认稿中说明已完成隐私检查以及处理了哪些内容。不要声称“绝对没有隐私信息”；这种检查只能基于当前可看到的内容，发现疑点或无法确认时必须先问用户。

4. **先把处理后的完整版本交给用户确认**
   - 发给用户的确认稿至少包括：标题、标签、摘要、拟用文件名或链接（slug）以及完整正文（标准 Markdown 或等价预览）。用户没有指定文件名或链接时，由 Agent 提议一个简短的英文或拼音名称。如果用户没有提供摘要，可由 Agent 根据正文草拟简短摘要，并一起交给用户确认。摘要尽量用简约的短语式格式（例如“AI、阅读与变化”“文学与现实、诗意与当下、宗教与内心”），结尾不加句号；用户另有指定时以用户为准。同时简要说明做了哪些格式转换、标题和目录如何组织、隐私检查结果，以及还有哪些需要用户决定的事项。
   - 必须等用户明确确认后才能发布（例如“可以”“发吧”“没问题”）。用户要求修改的，改完后重新给用户确认；不得先发布再展示，也不得在确认前创建、提交、推送文章文件或创建带“发布”标签的 Issue。
   - 用户确认后，按本文件的直接 Markdown 发布方式写入 `content/posts/<slug>.md`（或用户指定的文件名）：`draft: false`，`date` 取当前东八区时间且不能晚于当前时间，front matter 使用用户确认后的标题、标签和摘要。完成本地构建后提交并推送到 `main`，等待部署完成并访问文章地址确认上线。
   - 用户确认后又修改了正文时，要重新做格式整理和隐私检查，并再次确认后才能发布。

## 目录与主要文件

| 路径 | 职责 |
| --- | --- |
| `hugo.yaml` | 站点、语言、分页、搜索、菜单、友链、评论、统计等配置。顶栏菜单故意为空。 |
| `content/posts/` | 文章目录；`hello.md` 是现有文章，`_index.md` 是文章列表页。 |
| `content/about.md`、`content/archives.md`、`content/links.md` | 关于、归档、友链页面。友链页只放短代码。 |
| `content/tags/_index.md` | 标签页的标题。 |
| `layouts/baseof.html` | 站点骨架：页头、顶部搜索、两栏网格、右侧栏、页脚。 |
| `layouts/home.html` | 首页文章列表与分页。 |
| `layouts/_partials/footer.html` | 站点级覆盖的页脚模板：版权、页脚文字与 Powered by 分段渲染，以支持手机端三行居中；主题切换脚本改为只临时切换且不保存偏好，其余脚本跟随主题实现。 |
| `layouts/_partials/site_search.html` | 顶部搜索框模板。 |
| `layouts/_partials/home_sidebar.html` | 全站右侧栏：按使用频率排序的前 10 个标签、统计、关于与入口链接。 |
| `layouts/_partials/comments.html` | giscus 评论区，以及跟随主题切换的脚本。 |
| `layouts/_partials/extend_head.html` | 整站主题跟随初始化脚本（监听系统亮暗），以及生产环境的 GoatCounter 脚本加载模板（使用本站托管的 count.js）。 |
| `layouts/_shortcodes/friend-links.html` | 友链卡片短代码。 |
| `assets/css/extended/custom.css` | 所有视觉定制：亮暗变量、搜索框、两栏布局、侧边栏、文章列表与响应式样式。 |
| `assets/js/inline-search.js` | 顶部即时搜索逻辑，无第三方依赖。 |
| `assets/js/vendor/goatcounter-count.js` | GoatCounter 官方统计脚本的本站托管副本，许可与更新说明见同目录 `README.md`。 |
| `data/goatcounter.json` | 累计阅读的仓库内快照，作为构建时拉取失败的回退值。 |
| `scripts/issue_to_post.py` | 把 Issue 转成 Markdown 文章文件或更新已有文章。 |
| `.github/workflows/deploy.yml` | 构建、拉取累计阅读并部署 GitHub Pages。 |
| `.github/workflows/publish-issue.yml` | Issue 带“发布”标签后自动发布或更新文章。 |
| `archetypes/` | 新建文章与页面的模板。 |
| `themes/PaperMod/` | 主题子模块，不要直接修改。 |

补充：

- `public/`、`resources/`、`.tools/` 均被 git 忽略。`public/` 是构建产物，不要手改或提交；`.tools/` 是本机工具目录。
- 模板优先用站点级覆盖（`layouts/` 下与主题同路径的文件），样式只用 `custom.css`，避免升级主题时冲突。

## 已确定的设计要求（不要擅自回退）

- **视觉**：现代极简，整站默认并始终跟随系统的亮色/暗色模式；颜色、圆角、字体等设计变量集中在 `assets/css/extended/custom.css` 顶部。
- **主题切换**：整站默认并始终跟随系统的亮色/暗色模式（`prefers-color-scheme`）：`layouts/_partials/extend_head.html` 在页面加载时设置 `html[data-theme]`，并监听 `matchMedia` 变化实时切换，系统主题改变时不需要刷新；同时清除旧的 `localStorage` 偏好 `pref-theme`。顶栏明暗切换只保留太阳/月亮图标本身的颜色变化，不显示按钮底色、圆形或胶囊光晕；悬停、点按只改变图标颜色，键盘 `:focus-visible` 的描边保留。该按钮**只是当前页面的临时预览**，点击只改 `data-theme`，不要写入 `localStorage`，刷新或打开新页面后恢复跟随系统；不要恢复持久化手动偏好（用户明确要求整站跟随系统，而不是网页里的开关）。不要恢复 `.theme-toggle:hover` 的背景色。
- **顶栏菜单故意为空**：页头只保留站点名、主题切换和搜索框。不要重新加回“归档、友链、关于”或“标签”等菜单，这些是用户明确要求删除的。页面入口放在右侧栏：标签“全部”、关于、友链、RSS、GitHub；归档页仍可直接访问 `/archives/`。
- **搜索**：搜索框在页头下方，桌面宽度与内容区一致（1080px）；输入即搜，结果在下拉框中显示，不跳独立搜索页。快捷键 `/` 聚焦，方向键选择，Enter 打开，Esc 或点击外部关闭。旧 `content/search.md` 与 `/search/` 页面已删除，不要恢复。
- **两栏布局**：全站左侧是页面内容，右侧栏由 `home_sidebar.html` 渲染，依次是前 10 个标签、统计、关于与入口链接。首页文章列表在 `layouts/home.html`。
- **分类已删除**：站点只使用标签（`hugo.yaml` 的 `taxonomies` 只保留 `tag: tags`），不生成分类页面，右侧栏和统计中没有分类，文章不写 `categories`，Issue 发布脚本也不再生成分类。不要重新加回分类，也不要恢复默认的“博客”分类。
- **累计阅读**：必须是构建时写入页面的静态数字，读取 `hugo.Data.goatcounter.total`。部署工作流在每次构建时（含每小时定时任务）拉取数字并写入本次构建工作目录的 `data/goatcounter.json`，失败时沿用仓库里的旧快照。不要改回浏览器端异步读取计数接口（在用户的浏览器环境里这类请求会失败，页面曾只显示“—”）。统计口径是每次页面加载/刷新都计数：`layouts/_partials/extend_head.html` 通过 `data-goatcounter-settings='{"no_onload": true}'` 关闭自动触发，并在脚本 `onload` 时手动调用 `window.goatcounter.count({ no_session: true })`，向 GoatCounter 发送带 `ns=true` 的上报，跳过默认的 8 小时会话去重；不要改回自动的会话计数（用户明确要求每次刷新都加一）。该数字是累计页面加载次数，不是独立访客数。
- **首页**：没有 hero（`homeInfoParams` 已删除），直接显示文章列表和分页；首页文章列表无卡片、采用带底边线的简洁列表样式。
- **移动端**：`max-width: 960px` 以下为单栏，侧栏排在文章内容之后，页面不能横向溢出。首页最后一条文章的底边线与右侧栏顶边线只能保留一条，已有 `.home-posts + .home-sidebar` 的移动端规则，改样式时不要弄回双线。
- **页脚**：文字固定为 `Co-created with DeepSeek`，由 `params.footer.text` 配置，保留。页脚由版权、页脚文字、Powered by Hugo & PaperMod 三段组成：桌面端单行居中并用中点分隔，手机端（`max-width: 768px`）三段各占一行并居中。页脚模板已站点级覆盖到 `layouts/_partials/footer.html`；除页脚结构外，其余脚本需与主题同名文件保持同步。其中主题切换脚本已按站点要求改为临时预览且不保存偏好（见主题切换条目），升级主题时不要还原成写入 `pref-theme` 的版本。
- **友链**：数据在 `hugo.yaml` 的 `params.friendLinks`，卡片由 `friend-links.html` 短代码渲染；`content/links.md` 只保留短代码，不要恢复引导语或写死卡片。
- **评论**：使用 giscus，且跟随站点亮暗主题切换。`hugo.yaml` 的 `params.giscus` 已填入仓库 ID 与 GitHub Discussions 分类 ID（与站点文章分类无关）；不要改成其他评论系统。`layouts/_partials/comments.html` 会先读取当前 `html[data-theme]`，再用该主题动态创建 giscus 脚本；不要改回静态 `data-theme="preferred_color_scheme"`，否则深色页面首次加载会按系统主题显示浅色评论区（只有手动切换一次后才会同步）。主题切换通过 postMessage 同步，`hugo.yaml` 中不再需要 `params.giscus.theme`。
- **统计**：GoatCounter 只在生产构建且配置了 `params.goatcounter.code` 时启用；脚本本体是 `assets/js/vendor/goatcounter-count.js`，通过 Hugo Pipes 加指纹后从本站加载，不得改回 `gc.zgo.at/count.js` 外链（该域名在当前网络会超时，导致脚本不执行、访问不计入）。脚本仍向 `https://<code>.goatcounter.com/count` 上报。
- **编辑入口**：`hugo.yaml` 的 `params.editPost.disabled: true`，对所有访客隐藏文章页的“编辑此页”。用户希望将来只有 GitHub 登录用户为 `SplayTree1212` 或 `antong1212` 时才显示；静态站点无法直接读取 GitHub 登录态，在接入真实的 GitHub 登录判断前不要取消隐藏，也保持登录状态说明属实。若以后恢复显示，手机上要让该入口单独占一行，不能把“编辑此页”从词中间折行。
- **语言与风格**：界面文案和内容全部为简体中文，`enableEmoji: false`，任何 UI 都不使用 emoji。

## 写文章

用户委托 Agent 代发时，先遵守上面“用户让 Agent 代发文章时的流程（必须遵守）”，在用户确认处理稿后才能发布。

### 方式一：Issue 发布（推荐，手机和网页都能用）

1. 在 GitHub 新建 Issue（网页或 GitHub App 均可），标题写文章标题，正文写 Markdown。
2. 在右侧 Labels 中加上“发布”标签；GitHub 网页上选好标签后需要点一下页面空白处收起菜单，标签才会保存。也可以先创建 Issue，之后再补标签。
3. 提交后，`.github/workflows/publish-issue.yml` 会自动生成或更新文章、提交推送到 `main`，并显式触发部署工作流。
4. 首次发布时，工作流会在 Issue 中评论文章链接并关闭 Issue；通常 1 到 2 分钟文章上线。

Issue 正文最上方（与正文用空行隔开）可以选填以下头部行，不写就使用默认值：

```text
slug: my-post
tags: 随笔, 技术
summary: 列表和搜索里显示的一句话摘要
```

- 文件始终是 `content/posts/issue-<Issue 编号>.md`。`slug` 控制文章链接，只允许小写字母、数字和连字符；默认链接是 `/posts/issue-<Issue 编号>/`。
- `tags` 支持英文逗号、中文逗号或顿号分隔，默认没有标签；站点不使用分类，头部只识别 `slug`、`tags`、`summary`，不要写 `categories`。`summary` 默认取正文纯文本前 80 个字并加省略号。
- 发布日期由工作流在首次发布时自动取当前时间，时区为 `+08:00`，写入 front matter，不要手写。之后编辑已发布的 Issue，会更新标题和正文，但保留第一次发布的 `date`。
- 只处理 Issue 作者为 `SplayTree1212` 或 `antong1212`，且带有“发布”标签的 Issue。其他账号的 Issue 不会被发布。
- 仅改标签不会改动文章；标题或正文没有实际变化时不会产生提交。编辑关闭的 Issue 也会触发同步。
- 仓库是公开的，Issue 在发布前也公开可见，不要把 Issue 当私密草稿箱。
- 触发事件是 `issues` 的 `opened`、`labeled`、`edited`。用仓库自带的 `GITHUB_TOKEN` 推送不会触发其他工作流，因此脚本在检测到改动后会执行 `gh workflow run deploy.yml --ref main`，不要删掉这一步。
- 工作流使用 Python 3 和标准库，无需额外安装依赖。

### 方式二：直接编辑 Markdown（备用）

在 `content/posts/` 下新增或编辑 `.md` 文件，front matter 示例：

```markdown
---
title: "文章标题"
date: 2026-12-27T20:00:00+08:00
draft: false
summary: "列表和搜索结果显示的一句话摘要"
tags: ["随笔"]
---

正文……
```

- `draft: false` 才会发布。`date` 使用带时区的东八区时间；`buildFuture: false` 已开启，日期晚于构建时间的文章或页面不会被生成，预览时也看不到。
- 站点只使用标签，front matter 不需要写 `categories`。
- 文件名会成为默认 URL 的一部分；文章上线后尽量不要改文件名，giscus 评论按 pathname 匹配，改名会让已有评论不再显示。
- 正文中可以用 `<!--more-->` 控制摘要截断位置。搜索索引由首页的 `index.json` 生成，默认收录每篇前 5000 个字符；`searchHidden: true` 的页面不会进入搜索索引。
- 新建文章也可以使用 `hugo new content posts/<文件名>.md`，会套用 `archetypes/posts.md`，默认是草稿。

## 发布、部署与数据

### 部署工作流

`.github/workflows/deploy.yml` 在以下情况运行：推送到 `main`、手动 `workflow_dispatch`、每小时的定时任务（cron `0 * * * *`）。流程为：安装 Hugo extended `0.173.1` → 递归检出含 PaperMod 子模块的代码 → 配置 Pages → 用带唯一日期范围的请求拉取 GoatCounter 全站累计数并写入构建目录的 `data/goatcounter.json` → 执行 `hugo --gc --minify` → 上传并部署 Pages。

- 工作流没有写仓库权限，拉取到的累计阅读只用于本次构建，不会提交回仓库；仓库中的 `data/goatcounter.json` 是供失败时回退的最近提交快照。
- 构建时设置了 `HUGO_ENVIRONMENT=production` 和 `TZ=Asia/Shanghai`；Hugo 版本在 `env.HUGO_VERSION` 中统一设置。
- 仓库 Settings → Pages → Source 已设置为 GitHub Actions。不要改成从分支部署，也不要在没有验证的情况下改动工作流使用的官方 Actions 版本。
- 定时任务由 GitHub 调度，可能有延迟；公开计数接口也有缓存，不保证秒级更新，详细口径与排查注意见下面的 GoatCounter 小节。

### GoatCounter

- 站点代码 `splaytree1212`，后台：https://splaytree1212.goatcounter.com 。统计脚本本体是 `assets/js/vendor/goatcounter-count.js`（官方 `public/count.js` 的副本，ISC 许可，来源与哈希见同目录 `README.md`），由 `layouts/_partials/extend_head.html` 在生产构建时通过 Hugo Pipes 加载；本地 `hugo server` 不加载。
- 不要改回 `https://gc.zgo.at/count.js`：当前网络直连该域名会超时，脚本不执行，访问就不会被统计。脚本读取 `data-goatcounter` 属性，上报到 `https://splaytree1212.goatcounter.com/count`。改 GoatCounter 站点代码时，上报地址会随 `params.goatcounter.code` 改变，部署工作流里的计数接口 URL 也要同步修改。
- 统计口径：本站按每次页面加载计数。GoatCounter 默认按“访问”计数（用站点、User-Agent 和 IP 生成会话，同一路径 8 小时内只算一次），但本站的模板关闭了 count.js 自动触发并在 `onload` 中手动上报 `no_session: true`（请求带 `ns=true`），后端会把每次加载都当作首次访问，因此每次刷新或加载都会加一，无需改 GoatCounter 后台的 Sessions 设置。用户明确要求这种逐次计数；不要改回自动的 visit 计数，也不要移除 `no_session`。
- 工作流读取公开计数接口 `TOTAL.json` 中的 `count`（请求形式为 `TOTAL.json?end=<远未来日期>`，原因见下一条）。本站的上报都带 `ns=true`，所以该字段是累计页面加载次数，不是独立访客数。GoatCounter 设置中的 “Allow adding visitor counts on your website” 必须开启（当前已开启）。
- 公开计数接口有缓存：官方文档称最多约 4 小时；[GoatCounter issue #945](https://github.com/arp242/goatcounter/issues/945) 报告，反复请求同一个缓存键时，旧结果可能被持续返回，远超 4 小时。GoatCounter 源码中该接口的缓存键只包含站点、路径、扩展名、`start` 和 `end`，随机 cache-buster 参数不起作用。部署工作流因此请求 `TOTAL.json?end=<远未来随机日期>`：结束日期在未来时统计仍是从开始到现在的全站累计数，但每次运行都会使用新的缓存键并取到最新值。不要改回不带参数的 `TOTAL.json`；排查时也不要连续请求同一个计数地址，否则会继续命中旧缓存。`count` 是带千位分隔符的格式化字符串（如 `1,234`），解析前要先去掉非数字字符。新访问在下一次构建前不显示属于正常现象。
- 访客浏览器仍必须成功加载本站的 `count.js` 并向 GoatCounter 上报成功，访问才会被记录；广告拦截器、隐私扩展或网络拦截可能阻止上报。页面上的数字本身是构建时静态写入的，不依赖访客浏览器请求 `TOTAL.json`。
- 常见拦截规则会直接屏蔽 GoatCounter：EasyPrivacy 的 `||goatcounter.com^$third-party` 会命中 uBlock Origin、AdGuard、Brave Shields、Safari 内容拦截器等，即使 `count.js` 由本站托管，上报请求仍可能失败（自托管脚本不能绕过，因为上报仍发往 `goatcounter.com`）。排查“访问不增加”时，先用无扩展的浏览器、无痕窗口或把 `goatcounter.com` 放行后交叉验证，再判断是构建、缓存还是访客环境问题。
- 更换 GoatCounter 站点时，要同时修改 `hugo.yaml` 的 `params.goatcounter.code`、部署工作流里的计数接口 URL，并确认新站点的计数展示设置已开启；`count.js` 是通用脚本，不需要改。

### giscus 评论

- 仓库已开启 Discussions，giscus App 已安装并仅授权本仓库；`hugo.yaml` 中的 `repo`、`repoId`、`category`、`categoryId` 已填好，评论区模板是 `layouts/_partials/comments.html`。
- 读者需要登录 GitHub 才能评论。giscus 脚本在部分网络环境下可能加载较慢或失败，不影响文章正文。
- 评论映射使用 `mapping: pathname`。修改文章文件名或 `slug` 会导致已有评论不再显示。更换仓库或分类后，到 https://giscus.app 重新获取 ID 并更新配置。

## 本地预览、验证与提交

首次克隆后拉取主题子模块：

```text
git submodule update --init --recursive
```

本地预览（会把草稿也渲染出来；当前 Windows 机器已有被忽略的 `.tools/hugo/hugo.exe`，其他机器用已安装的 `hugo`）：

```text
.tools\hugo\hugo.exe server -D
```

生产方式构建：

```text
.tools\hugo\hugo.exe --gc --minify --cleanDestinationDir --baseURL "https://SplayTree1212.github.io/blog/"
```

- 改完配置或模板后必须至少完整构建一次，并检查退出码与产物；不要只看命令是否返回。
- `baseURL` 带 `/blog/` 子路径。用本地静态服务器检查 `public/` 时，要让它把站点挂载在 `/blog/` 下，否则搜索索引和站内链接会因路径不匹配而 404。`hugo server` 会自动处理。
- 改动视觉时，分别检查桌面端和约 390px 宽的手机端，检查亮色/暗色主题、是否横向溢出、首页分隔线是否只有一条、页脚在手机端是否三行居中且桌面端保持单行、搜索框宽度与下拉交互。
- 改动搜索逻辑时，确认首页仍输出 `index.json`（`outputs.home` 包含 `JSON`），并在浏览器中实际输入关键词验证；参考实现是 `assets/js/inline-search.js`，保持无第三方依赖。
- 改动统计相关代码时，先做生产构建并确认页面引用的是本站的 `goatcounter-count.<hash>.js`，再用浏览器实测该脚本返回 200 且 `goatcounter.com/count` 请求返回 200。不要通过连续请求同一个公开计数地址来验证即时变化；该接口有缓存。验证工作流取数时，可比较带新 `end` 日期的结果与页面上的累计数字。
- 改动 `publish-issue.yml` 或 `issue_to_post.py` 时，先离线用样例事件 JSON 测试生成、更新、无变化三种情况，再检查 YAML 语法；需要时用测试 Issue 做端到端验证，验证后删除测试文章、测试提交内容和测试 Issue。不要留下测试文章。
- 测试后确认线上部署工作流成功，并访问线上地址或文章 URL 确认生效。
- 提交直接改动时使用英文 Conventional Commits，例如 `docs: add repository agent guidelines`、`fix: ...`、`feat: ...`、`chore: ...`；Issue 自动发布产生的提交格式是 `post: 标题 (#编号)`，不要重写。
- 推送流程：检查 `git status` 与 diff → `git fetch origin` → 查看 `git log HEAD..origin/main` → 有远程提交则 rebase 并重新构建验证 → 推送。提交前不要用会丢弃他人或用户改动的命令。

## 已知坑与维护注意

- **Hugo 0.173.1 对弃用项很严格**：`languageCode` 已移除，改用 `locale`；`languageName` 已移除，改用 `label`；`.Site.Data` / `site.Data` 已移除，改用 `hugo.Data`。已弃用的配置或模板写法可能直接导致构建失败，修改后务必本地构建。
- `buildFuture: false`：日期晚于当前时间的文章和页面都不会生成，曾出现过页面因日期写成未来而不显示的问题。
- 顶栏为空、没有独立 `/search/` 页面、累计阅读为静态快照、移动端只留一条线，这些都是有意的定稿设计，不要按“常规博客”习惯改回去。
- 不要修改 `themes/PaperMod/`。升级主题时在子模块中更新到新提交（原 README 的 `git submodule update --remote --merge themes/PaperMod`），本地完整构建并检查搜索、两栏布局、侧栏、评论和统计，再提交子模块指针；主题升级可能改变内部模板名或样式变量，站点级覆盖需要复查。
- `actions/checkout` 必须保留 `submodules: recursive`，否则 CI 找不到主题。
- Issue 发布用 `git pull --rebase origin main` 后再推送，避免覆盖用户或工作流的并发提交；同一 Issue 有单独的 concurrency 分组。
- 在 GitHub 网页上用自动化或人工添加标签时，选完要收起标签菜单，标签才会真正保存；仅改变菜单显示状态不会触发工作流。
- 用 PyYAML 解析这两个工作流时，YAML 1.1 会把不带引号的 `on` 解析为布尔键（`True`），这是解析器行为，不是工作流错误。
- GitHub Actions 的 `schedule` 只在默认分支生效，且可能延迟；手动触发部署工作流或推送一次提交可以立即重新构建。工作流通过带唯一 `end` 日期的请求绕过 GoatCounter 公开计数接口的旧缓存；若线上长时间仍显示旧值，先确认该步骤是否请求成功，不要连续轮询同一个计数 URL。
- 仓库访问量接口、Actions 日志等可公开查询，但不要为了验证而频繁轮询未认证 API，可能触发限流。

不确定的交互、数据删除、权限或部署配置变更，先问用户，不要自行猜测或绕过限制。
