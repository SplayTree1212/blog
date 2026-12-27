# A Blog

SplayTree1212 的个人博客：https://splaytree1212.github.io/blog/

使用 [Hugo](https://gohugo.io/) 生成，主题基于 [PaperMod](https://github.com/adityatelange/hugo-PaperMod) 做了现代极简风格定制，由 GitHub Actions 构建并发布到 GitHub Pages。

## 已具备的功能

- 文章、归档、标签、分类、关于、友链
- 站内搜索（PaperMod 内置）
- RSS、sitemap、robots.txt
- 响应式布局与深色模式
- 评论区已接入 giscus，填写 ID 后生效
- 访问统计已接入 GoatCounter，填写站点代码后生效
- 页脚 “Co-created with DeepSeek”

## 目录结构

```
content/
  posts/              文章（Markdown）
  posts/_index.md     文章分区标题
  about.md            关于页
  archives.md         归档页（layout: archives）
  search.md           搜索页（layout: search）
  links.md            友链页
  tags/_index.md      标签页标题
  categories/_index.md  分类页标题
layouts/_partials/
  comments.html       giscus 评论区
  extend_head.html    GoatCounter 统计脚本
layouts/_shortcodes/friend-links.html  友链卡片短代码
assets/css/extended/custom.css          现代极简风格样式覆盖
hugo.yaml             站点、主题、菜单与友链配置
archetypes/           新建文章、页面的模板
.github/workflows/deploy.yml  构建并部署到 GitHub Pages
themes/PaperMod       PaperMod 主题（Git 子模块，固定到 2ede2cd）
.tools/               本机工具目录（Hugo 可执行文件、截图等，不入库）
```

## 写文章

本地新建（Windows，本机已把 Hugo 放在 `.tools/hugo/hugo.exe`）：

```
.tools\hugo\hugo.exe new content posts/my-post.md
```

或使用已加入 PATH 的 `hugo new content posts/my-post.md`。会套用 `archetypes/posts.md`，默认 `draft: true`。

也可以在 GitHub 网页上直接新建 `content/posts/xxx.md`，开头写：

```markdown
---
title: "文章标题"
date: 2026-12-27T20:00:00+08:00
draft: false
summary: "列表和搜索结果里显示的一句话摘要"
tags: ["标签"]
categories: ["分类"]
---

正文……
```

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

友链页内容在 `content/links.md`，卡片由 `layouts/_shortcodes/friend-links.html` 渲染；菜单项在 `languages.zh.menu.main` 的 `links` 条目。导航栏当前为：归档、标签、搜索、友链、关于。

## 修改外观

所有视觉定制集中在 `assets/css/extended/custom.css`：

- 顶部 `:root` 与 `:root[data-theme="dark"]` 是亮色/暗色设计变量（背景、文字、强调色 `--accent`、圆角 `--radius`、阴影、字体）。
- 首页标题、导航胶囊、文章卡片、文章正文排版、搜索框、友链卡片、页脚等样式都在这个文件里。
- 首页文案在 `hugo.yaml` 的 `params.homeInfoParams`；页脚文字在 `params.footer.text`；站点图标在 `static/`。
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

推送到 `main` 会触发 `.github/workflows/deploy.yml`：下载固定版本 Hugo → 构建 → 通过 GitHub Pages 官方动作上传并部署。仓库 Settings → Pages → Source 已设置为 GitHub Actions。站点地址为 https://splaytree1212.github.io/blog/ 。

工作流使用 `actions/checkout@v7`、`actions/configure-pages@v6`、`actions/upload-pages-artifact@v5`、`actions/deploy-pages@v5`，并用 `submodules: recursive` 拉取 PaperMod。升级 Hugo 只需修改工作流中的 `HUGO_VERSION`。

## 启用评论（giscus）

仓库已开启 Discussions，评论区代码位于 `layouts/_partials/comments.html`，配置为空时不渲染。要完成启用：

1. 安装 giscus App 并授权本仓库：https://github.com/apps/giscus
2. 打开 https://giscus.app ，输入仓库名 `SplayTree1212/blog`。
3. 选择 Discussion 分类（建议 `Announcements` 或新建一个类型为 Announcements 的 “Comments” 分类），复制页面生成的 `data-repo`、`data-repo-id`、`data-category`、`data-category-id`。
4. 填入 `hugo.yaml` 的 `params.giscus`：`repo`、`repoId`、`category`、`categoryId`，推送后生效。
5. 读者需要登录 GitHub 才能评论。giscus.app 的脚本在部分网络环境下可能加载较慢或无法访问，不影响文章正文。

## 启用访问统计（GoatCounter）

统计代码位于 `layouts/_partials/extend_head.html`，`params.goatcounter.code` 为空时不输出。启用步骤：

1. 在 https://www.goatcounter.com 注册站点，记下站点代码（即 `<code>.goatcounter.com` 中的 `<code>`）。
2. 填入 `hugo.yaml` 的 `params.goatcounter.code`。
3. 推送后到 https://<code>.goatcounter.com 查看数据；脚本只在生产构建中输出。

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

