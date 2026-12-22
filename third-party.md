# 第三方组件

Markdown正文解析复用本机已有的 Marked 17.0.5，来自 Codex bundled runtime 的 npm 包，不联网加载脚本。固定原版 ESM 文件为 marked-v17.mjs，SHA-256 为 0b4487359ce6b85108708e7a532e1242a27f4718241e7b2de109ac6cd307d2dc，MIT许可全文见 marked-LICENSE.md。

原版负责语法；markdown-view.js 限制HTML、链接及图像的呈现。原文HTML作为文本，危险协议不成为可执行链接。内嵌图片只从登记原文的实际图片引用中读取并校验格式。修改原版版本需同时核许可、保真、安全样例和正常图文表现；不在浏览器热链更新。
AnimationWB includes Three.js 0.170.0 and its addons under the [MIT license](AnimationWB/THREE-LICENSE.txt). esbuild is a development dependency only.
