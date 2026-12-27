# 个人博客（Hugo + PaperMod + GitHub Pages）

使用 Hugo 生成的纯静态博客，由 GitHub Actions 构建并发布到 GitHub Pages。主题为 PaperMod。

## 目录结构

```
content/
  posts/            文章（Markdown）
  about.md          关于页
  archives.md       归档页（layout: archives）
  search.md         搜索页（layout: search）
  tags/_index.md    标签页标题
layouts/_partials/
  comments.html     giscus 评论区
  extend_head.html  GoatCounter 统计脚本
assets/css/extended/custom.css  自定义样式
hugo.yaml           站点与主题配置
archetypes/         新建文章、页面的模板
.github/workflows/deploy.yml   构建并部署到 GitHub Pages
themes/PaperMod     PaperMod 主题（Git 子模块，固定到某个提交）
```

## 首次部署

1. 在 GitHub 创建一个公开仓库（默认按仓库名 `blog` 配置，站点地址为 `https://<用户名>.github.io/blog/`；如果仓库叫 `<用户名>.github.io`，地址是 `https://<用户名>.github.io/`）。
2. 修改 `hugo.yaml` 中所有 `YOUR_GITHUB_USERNAME`、`YOUR_BLOG_TITLE`、`YOUR_NAME`、`YOUR_BLOG_DESCRIPTION` 占位内容。
3. 推送 `main` 分支到 GitHub。
4. 打开仓库 Settings → Pages → Build and deployment → Source，选择 **GitHub Actions**。
5. 推送后到 Actions 页查看 “Deploy Hugo site to Pages” 运行结果，成功后访问站点地址。

说明：首次推送时如果没有先设置 Pages Source，构建工作流可能在 `Setup Pages` 一步失败；设置好 Source 后在 Actions 里点 Re-run 即可。

## 写一篇新文章

本地方式（需要安装 Hugo，见下一节）：

```
hugo new content posts/my-first-post.md
```

会使用 `archetypes/posts.md` 生成带 `draft: true` 的文件。写完把 `draft` 改成 `false` 再提交。

也可以在 GitHub 网页上直接新建文件 `content/posts/xxx.md`，开头写：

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

- 文件名会成为 URL 的一部分，建议用英文、数字和连字符；评论按页面路径（pathname）匹配，文章上线后尽量不要改文件名。
- `draft: true` 的文章不会出现在构建结果里。
- 文章是可选的 Markdown 文件，图片不是必需的。
- 可以在正文里写 `<!--more-->` 控制摘要截断位置。

## 本地预览

1. 下载 Hugo extended（版本不低于 0.158.0；工作流中固定为 0.173.1）：
   https://github.com/gohugoio/hugo/releases
   选择 `hugo_extended_0.173.1_windows-amd64.zip`，解压后把 `hugo.exe` 所在目录加入 PATH 方便使用。
2. 首次使用先拉取主题子模块（本仓库里主题只记录了提交指针，没有包含文件）：

```
git submodule update --init --recursive
```

3. 启动本地服务器：

```
hugo server -D
```

浏览器打开终端提示的地址（通常是 http://localhost:1313/ ）。`-D` 会把草稿也显示出来。

## 启用评论（giscus）

评论区代码已接入，未填写 ID 时不会渲染。启用步骤：

1. 仓库必须是公开的；在仓库 Settings → General → Features 里勾选 **Discussions**。
2. 安装 giscus App 并授权该仓库：https://github.com/apps/giscus
3. 打开 https://giscus.app ，输入仓库名（`<用户名>/blog`），选择 Discussion 分类（建议用 `Announcements` 或新建一个类型为 Announcements 的 “Comments” 分类）。
4. 把页面上生成的 `data-repo`、`data-repo-id`、`data-category`、`data-category-id` 填到 `hugo.yaml` 的 `params.giscus` 对应字段。
5. 推送后刷新文章页，评论区即出现。读者需要登录 GitHub 才能评论。

注意：giscus.app 的脚本在部分网络环境下可能加载较慢或无法访问，此时文章正文不受影响，只是不显示评论区。

## 启用访问统计（GoatCounter）

统计脚本已接入，`params.goatcounter.code` 为空时不输出任何统计代码。启用步骤：

1. 在 https://www.goatcounter.com 注册站点，记下站点代码（即 `<code>.goatcounter.com` 里的 `<code>`）。
2. 把该代码填入 `hugo.yaml` 的 `params.goatcounter.code`。
3. 推送后访问统计后台 `https://<code>.goatcounter.com` 查看数据。

脚本只在生产构建（GitHub Actions）里输出，本地 `hugo server` 不会触发统计。

## 更新主题

```
git submodule update --remote --merge themes/PaperMod
git add themes/PaperMod
git commit -m "chore: update PaperMod"
```

主题当前要求 Hugo 不低于 0.158.0。升级主题后先本地 `hugo server` 确认没有报错，再推送。Hugo 版本在 `.github/workflows/deploy.yml` 的 `HUGO_VERSION` 中固定，升级时改这一处即可。

## 维护要点

- 仓库是公开的，不要提交任何密钥、私人信息。
- GitHub Pages 在中国大陆的访问速度不稳定，这是托管方式本身的限制。
- 站点内容全部在 Git 历史里，误删文件可以用 `git checkout` 恢复。
- 搜索索引由首页的 `index.json` 输出生成，新增文章后会自动更新；`hugo.yaml` 的 `params.search.contentLength` 控制每篇索引进正文的字数。
- 站点图标在 `static/` 目录，替换同名文件即可。
