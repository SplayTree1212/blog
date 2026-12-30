# SplayTree1212

SplayTree1212 的个人博客：https://splaytree1212.github.io/blog/

使用 [Hugo](https://gohugo.io/) 生成，主题基于 [PaperMod](https://github.com/adityatelange/hugo-PaperMod) 做了现代极简风格定制，由 GitHub Actions 构建并发布到 GitHub Pages。

## 已具备的功能

- 文章、归档、标签、关于、友链
- 站内搜索（页面顶部搜索框，即输即搜，直接进入文章）
- RSS、sitemap、robots.txt
- 响应式布局与深色模式
- 评论区使用 giscus（已启用，基于 GitHub Discussions）
- 访问统计使用 GoatCounter（已启用）
- 页脚 “Co-created with DeepSeek”，手机端三行居中显示

## 目录结构

```
content/
  posts/              文章（Markdown）
  posts/_index.md     文章分区标题
  about.md            关于页
  archives.md         归档页（layout: archives）
  links.md            友链页
  tags/_index.md      标签页标题
layouts/
  baseof.html         页面骨架（顶部搜索、全站两栏布局与侧边栏）
  home.html           首页文章列表
  _partials/
    site_search.html  顶部搜索框
    home_sidebar.html 全站右侧栏（最常用 10 个标签、统计、关于）
    comments.html     giscus 评论区
    footer.html       页脚模板（站点级覆盖，手机端三行居中；主题切换仅临时预览）
    extend_head.html  整站主题跟随脚本与 GoatCounter 加载模板（统计脚本仅生产构建）
  _shortcodes/friend-links.html  友链卡片短代码
assets/
  js/inline-search.js 顶部搜索逻辑（读取 index.json）
  js/vendor/goatcounter-count.js  GoatCounter 官方上报脚本（本站托管）
  css/extended/custom.css  现代极简风格与两栏布局样式
data/goatcounter.json  累计阅读的仓库回退快照（部署时拉取，不提交）
hugo.yaml             站点、主题、菜单与友链配置
archetypes/           新建文章、页面的模板
.github/workflows/deploy.yml  构建并部署到 GitHub Pages
.github/workflows/publish-issue.yml  Issue 加“发布”标签后自动生成/更新文章
scripts/issue_to_post.py  Issue → Markdown 文章脚本
themes/PaperMod       PaperMod 主题（Git 子模块，固定到 2ede2cd）
.tools/               本机工具目录（Hugo 可执行文件、截图等，不入库）
```

## 写文章

### 让 Agent 代发文章

把正文直接发给 Agent，并说明要发布即可。发布前 Agent 会：

- 把非标准写法（例如用“（加粗）”标出重点）整理成标准 Markdown，并按内容整理标题层级；站点已启用自动目录，会根据正文标题生成，不需要另写一份目录。
- 用户没有指定标签时默认添加“随记”；如果内容不适合“随记”，Agent 会先询问。
- 需要草拟摘要时尽量用简约的短语式格式，例如“AI、阅读与变化”“文学与现实、诗意与当下、宗教与内心”，结尾不加句号；你另有指定时以你的为准。
- 检查正文、链接、代码和图片中是否含隐私信息。
- 把处理后的完整版本（标题、标签、摘要、文件名或链接、正文）交给你确认；只有你明确确认后才会创建文章、提交并推送上线。

### 方式一：Issue 发布（推荐，手机和网页都能用）

1. 在 GitHub 打开新建 Issue 页面：https://github.com/SplayTree1212/blog/issues/new （GitHub App 也可以：进入仓库 → Issues → New issue）。
2. 标题写文章标题，正文写 Markdown 正文。
3. 在右侧 Labels 里选择“发布”（选好后点一下页面空白处收起菜单），然后点 Submit new issue；也可以先创建 Issue，之后再给它加上“发布”标签。
4. 工作流会自动生成 `content/posts/issue-<Issue 编号>.md`、提交推送，并触发 Pages 重建；通常 1 到 2 分钟后文章上线，Issue 里会收到文章链接并自动关闭。

- 发布日期、时间自动取“加上发布标签”的时刻（Asia/Shanghai），不需要手写 `date`。
- 已发布的 Issue 再次编辑标题或正文时，会自动更新对应文章，并保留第一次发布的日期。
- 可选：在正文最上方（用空行和正文隔开）写下面几行来定制，没写就用默认值：

```text
slug: my-post
tags: 随笔, 技术
summary: 列表里的一句话摘要
```

  - `slug` 只支持小写字母、数字和连字符，决定文章链接；默认是 `issue-<编号>`。
  - `tags` 支持英文逗号、中文逗号或顿号分隔；不写则没有标签。
  - 站点不使用分类，Issue 头部只识别 `slug`、`tags`、`summary`，不要写 `categories`。
  - `summary` 不写时自动取正文前 80 个字。
- 只处理 SplayTree1212 / antong1212 两个账号创建的 Issue。仓库是公开的，Issue 在发布前也是公开可见的。
- 该流程依赖 `.github/workflows/publish-issue.yml` 与 `scripts/issue_to_post.py`。

### 方式二：直接新建 Markdown 文件（备用，不需要标签）


1. 打开仓库 https://github.com/SplayTree1212/blog ，进入 `content/posts/` 目录。
2. 点击右上角 **Add file → Create new file**，文件名用英文或拼音，例如 `my-first-post.md`。
3. 粘贴下面的格式，把标题、日期、摘要、标签和正文改成自己的内容。`draft` 必须写 `false`，`date` 不能晚于当前时间。
4. 在页面底部点击 **Commit changes**（提交到 `main` 分支）。
5. 等待 1 到 2 分钟，GitHub Actions 里的 “Deploy Hugo site to Pages” 运行完成后刷新站点即可看到文章。

```markdown
---
title: "文章标题"
date: 2026-12-27T20:00:00+08:00
draft: false
summary: "列表和搜索结果里显示的一句话摘要"
tags: ["标签"]
---

正文……
```

站点只使用标签，不使用分类，front matter 不需要写 `categories`。

### 本地写作（可选）

本地新建（Windows，本机已把 Hugo 放在 `.tools/hugo/hugo.exe`）：

```
.tools\hugo\hugo.exe new content posts/my-post.md
```

或使用已加入 PATH 的 `hugo new content posts/my-post.md`。会套用 `archetypes/posts.md`，默认 `draft: true`。

- 写完把 `draft` 改成 `false`，提交并推送到 `main` 即自动发布。
- 文章日期如果晚于当前时间，不会立即生成（`buildFuture: false`）；需要提前上线就先把日期改成当前或更早。
- 文件名会成为 URL 的一部分，建议使用英文、数字和连字符；文章上线后尽量不要改文件名，评论按 pathname 匹配。
- 正文里可以用 `<!--more-->` 控制摘要截断位置；搜索索引默认收录每篇前 5000 个字符。
- 在 GitHub Actions 页面可以查看每次部署的构建日志。



## 修改友链

友链数据在 `hugo.yaml` 的 `params.friendLinks` 中，每项包含 `name`、`url`、`description`：

```yaml
  friendLinks:
    - name: "江有汜"
      url: "https://yooss.cn/"
      description: "江有汜的个人博客"
```

友链页内容在 `content/links.md`，卡片由 `layouts/_shortcodes/friend-links.html` 渲染。顶栏导航已清空，只保留站点名、主题切换和顶部搜索框。页面入口在右侧栏中：“标签 / 全部”、关于、友链、RSS、GitHub；归档页仍可直接访问 `/archives/`。

## 修改外观

所有视觉定制集中在 `assets/css/extended/custom.css`：

- 顶部 `:root` 与 `:root[data-theme="dark"]` 是亮色/暗色设计变量（背景、文字、强调色 `--accent`、圆角 `--radius`、阴影、字体）。
- 整站默认并始终跟随系统的亮色/暗色模式：`layouts/_partials/extend_head.html` 在页面加载时读取 `prefers-color-scheme`，并监听其变化实时切换，系统主题改变时不需要刷新页面；旧的 `localStorage` 偏好 `pref-theme` 会被清除，不再作为主题来源。
- 全站两栏（左侧页面内容、右侧栏）、侧边栏、顶部搜索框、导航、文章正文排版、友链卡片、页脚等样式都在这个文件里，搜索框与正文左对齐。
- 两栏骨架在 `layouts/baseof.html`：左侧是各页面内容（首页文章列表在 `layouts/home.html`），右侧是 `layouts/_partials/home_sidebar.html`，包含按使用频率排序的前 10 个标签、统计与关于；顶部搜索框在 `layouts/_partials/site_search.html`，搜索逻辑在 `assets/js/inline-search.js`。搜索索引来自首页输出的 `index.json`，新增文章后自动更新。
- 站点标题在 `hugo.yaml` 的 `title`；友链数据在 `params.friendLinks`；页脚文字在 `params.footer.text`；站点图标在 `static/`。
- 页脚模板已在 `layouts/_partials/footer.html` 做站点级覆盖：桌面端单行居中并用中点分隔，手机端（≤768px）把版权、Co-created with DeepSeek、Powered by Hugo & PaperMod 三段各显示一行并居中。其中主题切换脚本已按整站跟随系统的要求改为不保存偏好（只临时切换当前页面），其余脚本沿用主题实现；升级主题时要对照主题同名文件同步。
- 顶栏的明暗切换只有太阳/月亮图标，没有按钮底色或悬停光晕；悬停、点按只改变图标颜色，键盘聚焦时的描边保留。该按钮现在只用于当前页面的临时预览，不会写入 `localStorage`；刷新页面或打开新页面后会恢复跟随系统。
- 文章页的“编辑此页”目前对所有访客隐藏（`hugo.yaml` 中 `params.editPost.disabled: true`）。若要只在登录 GitHub 且用户为 SplayTree1212 或 antong1212 时显示，需要额外接入 GitHub 登录（静态站点本身读不到 GitHub 登录态），目前未接入；以后恢复时，手机上应让该入口单独占一行，不要把“编辑此页”从词中间折断。
- 主题自带的样式没有被修改，升级主题不会覆盖本项目的定制样式。

## 本地预览

需要 Hugo extended 0.173.1（主题要求不低于 0.158.0）：https://github.com/gohugoio/hugo/releases

首次使用先拉取主题子模块：

```
git submodule update --init --recursive
```

启动本地服务器：

```
.tools\hugo\hugo.exe server -D
```

浏览器打开终端提示的地址（通常是 http://localhost:1313/ ）。`-D` 会把草稿也渲染出来；本地统计脚本不会执行。

手动构建：

```
.tools\hugo\hugo.exe --gc --minify --baseURL "https://SplayTree1212.github.io/blog/"
```

## 部署

推送到 `main`、手动运行或定时任务（每小时）会触发 `.github/workflows/deploy.yml`：下载固定版本 Hugo → 拉取 GoatCounter 累计阅读数写入 `data/goatcounter.json` → 构建 → 通过 GitHub Pages 官方动作上传并部署。仓库 Settings → Pages → Source 已设置为 GitHub Actions。站点地址为 https://splaytree1212.github.io/blog/ 。

工作流使用 `actions/checkout@v7`、`actions/configure-pages@v6`、`actions/upload-pages-artifact@v5`、`actions/deploy-pages@v5`，并用 `submodules: recursive` 拉取 PaperMod。升级 Hugo 只需修改工作流中的 `HUGO_VERSION`。

## 评论（giscus）

已启用。仓库已开启 Discussions，giscus App 已安装并仅授权本仓库，`hugo.yaml` 的 `params.giscus` 已填入仓库 ID 与 Announcements 分类 ID。评论区模板位于 `layouts/_partials/comments.html`：脚本先读取当前站点主题，再按该主题动态加载 giscus，因此首次加载就与站点一致，不会再用 giscus 自己的 `preferred_color_scheme` 去跟随系统；切换亮暗时再通过 postMessage 同步。不要再配置 `params.giscus.theme: preferred_color_scheme`。

- 读者需要登录 GitHub 才能评论。
- giscus.app 的脚本在部分网络环境下加载可能较慢或无法访问，不影响文章正文。
- 如果更换仓库或分类，到 https://giscus.app 输入仓库名重新获取 `repoId` 与 `categoryId`，更新 `hugo.yaml` 的 `params.giscus` 即可。

## 访问统计（GoatCounter）

已启用。`hugo.yaml` 中 `params.goatcounter.code` 为 `splaytree1212`，统计后台：https://splaytree1212.goatcounter.com 。统计脚本由本站托管（`assets/js/vendor/goatcounter-count.js`，来自 GoatCounter 官方，ISC 许可），加载模板是 `layouts/_partials/extend_head.html`，只在生产构建中输出，本地 `hugo server` 不触发统计。上报地址仍是 `https://splaytree1212.goatcounter.com/count`；不使用官方的 `https://gc.zgo.at/count.js` 外链，是因为该域名在部分网络会连接超时（本项目开发环境已复现），脚本无法执行，访问就不会被统计。

GoatCounter 默认按“访问”而不是页面加载次数计数：同一设备（同一浏览器和网络出口）对同一篇文章，8 小时内只算一次，刷新或再次打开不会增加。本站已改为**每次页面加载都计数**：`layouts/_partials/extend_head.html` 关闭了 count.js 的自动触发，在脚本加载完成后手动调用 `window.goatcounter.count({ no_session: true })`，每次加载或刷新页面都会向 GoatCounter 上报一次并加一，不受 8 小时会话去重影响，也不需要改动 GoatCounter 后台的 Sessions 设置。因此该数字是累计页面加载次数，不是独立访客数。被广告拦截器或隐私扩展拦掉的访问仍可能不计入；EasyPrivacy 等规则会直接屏蔽 `goatcounter.com`（uBlock Origin、AdGuard、Brave Shields、Safari 内容拦截器等都会使用这类规则），即使 `count.js` 由本站托管，上报仍可能失败。排查时可先用无痕窗口或把 `goatcounter.com` 放行后访问验证。

右侧栏的“累计阅读”在 GitHub Actions 构建时从 GoatCounter 的公开计数接口 `https://splaytree1212.goatcounter.com/counter/TOTAL.json` 获取并直接写入页面，不依赖访客浏览器访问该接口。工作流每小时运行一次，推送新内容时也会运行，因此新访问要等下一次构建后才显示；拉取失败时沿用仓库中上一次提交的值（`data/goatcounter.json`，所以本地没有网络也能看到最近一次的数字）。页面上的数字是构建时的静态快照，刷新页面会新增一次访问计数，但数字本身要等下一次构建完成并重新加载页面才会变化。

GoatCounter 的公开计数接口有缓存（文档约 4 小时），而且反复请求同一个缓存键时，旧结果可能持续被返回，远超 4 小时（见 GoatCounter issue #945）。该接口的缓存键包含 `start` 和 `end` 两个日期参数，所以工作流请求时带了一个远未来的随机 `end` 日期：所有访问都早于这个结束日期，结果仍是全站累计数，但每次构建都会使用新的缓存键，从而拿到最新值。排查时不要连续请求同一个计数地址，否则旧缓存可能一直被命中。该功能需要 GoatCounter 设置中的 “Allow adding visitor counts on your website” 处于开启状态（已开启）。如需更换站点，在 GoatCounter 注册新站点并修改 `hugo.yaml` 的 `code`、部署工作流中的计数接口 URL，并确认该设置已开启。

## 更新主题

```
git submodule update --remote --merge themes/PaperMod
git add themes/PaperMod
git commit -m "chore: update PaperMod"
git push
```

升级后先本地 `hugo server` 确认没有报错和样式回退，再推送。

## 维护提醒

- 仓库是公开的，不要提交任何密钥或私人信息。
- GitHub Pages 在中国大陆的访问速度不稳定，这是托管方式本身的限制。
- 站点内容全部在 Git 历史里，误删文件可以用 `git checkout` 恢复。
