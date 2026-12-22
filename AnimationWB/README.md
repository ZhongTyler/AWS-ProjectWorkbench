# AnimationWB

从上级目录运行 `node demo-gallery.mjs`，在首页选择「动作室」。八段示例使用自制模型、合成动作和预设时间点。接力的离手与接握分别在第 60 和第 132 步，时间轴每秒 120 步。这里的标记不代表游戏引擎判定。

可运行 `node demo-gallery.mjs ../reviews ../walk.glb ../run.glb`。首个参数是工作目录，之后最多选 12 个可信的 GLB，每个不超过 32 MB、100 条轨道，要求资源内嵌、无需扩展解码、时长在 10 分钟内。只在进程内加载这些文件。个人记录写在工作目录的 motion-profile.json，主动导出的交接文件也留在本机。给项目时先核对意见和来源，再自行交给接收方。

## 独立文件对照器

需要离线携带原模型和审阅 JSON 时，可单独打开 [index.html](index.html)。使用当前浏览器的 WebGL 2 支持，无需开发依赖。只载入可信的自包含 GLB。两个同名文件以 SHA-256 区分，轨道以动画索引区分。点击意见时间恢复两侧版本。只有审阅 JSON 时，原文件需另行载入。修改模型后旧意见保留在原版本。示例跳跃是合成轨道，不是游戏实测。

将导出的 motion-review.json 交给项目维护者。先核项目名、两侧文件摘要与轨道，将意见附至对应任务，变更后用新摘要交回。保存的动作库含原文件，请自行控制分发。

Rebuild in a separate development copy with npm ci --ignore-scripts and npm run build. Ship viewer.js and THREE-LICENSE.txt without node_modules.

## 把意见交给项目

从只含真实 GLB 对照的页面导出审阅记录，输入项目约定的名称。接收人从可信目录显式提供两侧原件，运行以下只读核对。不要从意见文件拼接路径或执行命令。

~~~sh
node handoff.mjs Demo motion-review.json before.glb after.glb
~~~

所有意见必须匹配同一项目名、两侧文件 SHA-256 和轨道编号。缺件、样例动作、项目名不符或误传整库都会拒绝。命令不评估动作质量、不写项目。接收人核对任务和修订后，将相关意见附至[原任务](../feedback-workflow.md)，记录新版本后交回复验。
