# ProjectWorkbench

[English](README.en.md) · [MITNC-1.0](LICENSE) · [第三方许可](third-party.md)

在本地浏览器里看项目进度、试玩版本、核对修改，再把意见交回原任务。只需要 Node.js 24 或更高版本和浏览器。无需账号、AWS、Meta 或 npm 安装。

## 先试一个项目

Windows 双击 launch-examples.cmd，或运行 `node demo-gallery.mjs` 打开本机链接。首页有三个示例工作区。

- **雾港信号**　试玩后查手册，对照设计演变。打开动作室，比较「下击」和「短握 · 下击」，或在「左右手接力」里定位离手和接握。点击「记下这一刻」，从「我的清单」恢复对照。
- **Brainstorm**　打开一篇讨论，摘录到灵感库，再到创意工作室选取材料。示例没有绑定模型服务。先打开目标示例，才可向它交接。
- **夜间邮局**　先猜，再试玩。试玩时打开笔记可保留本局，设计资料在主动查看后才展开。

从「全部预设」进入 11 种预设和两个关联示例。数据默认保存在用户目录 ProjectWorkbench-Examples。运行 `node demo-gallery.mjs ../another-demo` 可另开一个空目录。终端按回车关闭服务。

## 接入自己的项目

先在新目录试用。已有项目先核对现有工作台、写入权限和备份。以下命令从本包目录执行，请替换项目路径。安装会创建项目自己的 workbench，AWS 安装本包不会自动改动项目。

~~~sh
node cli.mjs plan ../my-project --need "管理目标与待办"
node cli.mjs install ../my-project --preset standard
node cli.mjs serve ../my-project
~~~

[预设](preset-business.md)包含标准版、空白组合、游戏试玩、美术、团队、关卡、软件修复、软件交付、个人脑暴、跨项目脑暴和研究。可按需登记原始资料，默认不接管其他工具。[Agent 接续](agent-capabilities.md) · [反馈交回](feedback-workflow.md) · [来源登记](native-sources.md)

已有只读[原生来源](native-sources.md)时，可从包目录运行 `node desk.mjs ../my-project 来源ID`。game-play 对应 html-demo 的试玩和笔记，brainstorm-project 对应本人已授权的 brainstorm 讨论。只登记一项时可省略 ID。开发者可加 `--project` 直接查看项目状态、手册和已登记的决定原文。首次试玩请省略该参数，以免提前看到解法。没有可验证的构建时仍可查资料，试玩保持禁用。示例的里程碑、动作和设计记录不会套到自己的项目上。

## 动作对照

从首页进入[动作室](AnimationWB/README.md)，使用支持 WebGL 2 的浏览器。可用 `node demo-gallery.mjs ../my-reviews ../walk.glb ../run.glb` 加载可信的自包含动画。保留原文件，再次启动时提供同样的文件，才能恢复对应的意见。

## 按需查询工作台命令

[0.2.0 更新与恢复](docs/releases/0.2.0.md) · [完整用法](agent-capabilities.md)

从已安装项目的根目录运行以下命令。先看能读什么，需要写入时再核对具体命令、当前版本和授权。

~~~sh
node workbench/start.mjs capabilities . --read-only
node workbench/start.mjs capabilities . --summary
node workbench/start.mjs capabilities . --command feedback-return
~~~

依次返回可用的读取命令及用法、主命令摘要和指定命令的详情。旧实例可能忽略参数，缺少 `view` 时按完整清单处理。查询不会执行目标命令。

## 更新和恢复

更新 AWS 模块不会自动升级项目内的运行文件。更换模块前备份项目和旧包。运行 `node cli.mjs upgrade-plan ../my-project` 查看实例差异，存在冲突时保留现场。按预览中的 revision 与 target 执行 `node cli.mjs upgrade ../my-project REVISION TARGET`。回退用 `node cli.mjs rollback ../my-project CURRENT_REVISION`，回退运行文件不撤销项目意见。没有旧运行版本时从备份恢复。

## 可选协作

[接入说明](docs/module-cooperation.md)

<!-- module-panorama:start -->
```mermaid
flowchart LR
    brainstorm["Brainstorm"]
    fromdemotospec["FromDemoToSpec"]
    game_presentation["GamePresentation"]
    game_project["GameProject"]
    knowledge["Knowledge"]
    meta["Meta"]
    project_workbench["ProjectWorkbench"]
    research["Research"]
    project_workbench -.-> brainstorm
    project_workbench -.-> fromdemotospec
    project_workbench -.-> game_presentation
    project_workbench -.-> game_project
    project_workbench -.-> knowledge
    project_workbench -.-> meta
    project_workbench -.-> research
```

虚线表示可选协作。具体用途与接口见 module.json 和协作说明。 / Dashed edges indicate optional cooperation. See module.json and the cooperation guide.
<!-- module-panorama:end -->
