# GoatCounter count.js

`goatcounter-count.js` 是 GoatCounter 官方统计脚本 `count.js` 的本站托管副本。

- 来源：https://github.com/arp242/goatcounter/blob/main/public/count.js
- 获取日期：2026-12-28
- 上游文件 SHA（Git blob）：`3b5f6bc87a35c67875fd3efe52e75f8317949d85`
- 本地文件 SHA-256：`792b7abd26c1fb6ae62906833e09a301251e2641816e69e4f95aba518f3fe3f0`
- 许可：ISC，原文件头部的声明已保留

为什么放在本站：官方的 `https://gc.zgo.at/count.js` 在部分网络（包括本项目的常见访问网络）直连会超时，导致脚本不执行、访问不被记录。GoatCounter 官方支持自行托管脚本，`/count` 上报接口保持兼容。

上报地址由 `layouts/_partials/extend_head.html` 中的 `data-goatcounter` 决定，目前是 `https://splaytree1212.goatcounter.com/count`。脚本加载失败或浏览器拦截了上报请求时，访问不会被记录。

更新方式：从上游仓库下载新的 `public/count.js`，替换并保留文件头部的许可声明，更新上面的哈希；运行生产构建后，用浏览器确认脚本从本站加载成功、Network 中发往 `splaytree1212.goatcounter.com/count` 的请求返回 200。
