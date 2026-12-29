# Agent从当前实例发现能力

当前清单schema 2新增独立local_open副作用类型。旧版schema 1仍属于旧运行时；消费者升级后须重新读取并核对schema，不把未知副作用类型当read。原项目数据未迁移。

先运行`node workbench/start.mjs capabilities <项目目录>`。网页的`GET /api/capabilities`在原本机会话鉴权后返回同一份清单。它读取当前实例配置、模块写入声明、原来源登记及所选运行版本，不查询聊天目标、不加载模型、不探测来源、不写业务记录。

清单列出核心查询、记录读写、交付、任务控制及反馈命令；按本实例启用模块标记supported。返回的模块id是原记录kind，不从中文显示名猜命令。专业示例的输入、版本和动作继续沿原README与模块合同，清单不宣称枚举所有历史CLI或替代其业务条件。

使用次序：

1. 读取capabilities，按目标选择当前支持的查询；来源可读和完整任务覆盖不能仅凭登记认定，必要时运行workspace-health。
2. 用workspace-status定位明确原任务，再用workspace-read核对所读修订。需要查下一执行者、行动依据过时、主责缺失或反馈处理进度时，用`workspace-observations 项目`读取同一持久来源与本机事件范围；它只读，不代替原主责重新登记动作。普通read／list读取当前实例原记录，不能用来源ID替换原实例根目录。
3. 修改前确认当前任务授权、来源归属及模块。原生只读来源不提供写动作，SQLite来源的写入也要从原项目入口重新读取capabilities；宿主登记为可写不授予另一项目的业务权限。
4. 反馈用feedback-inbox读取原意见和任务依据，按feedback-workflow.md接收、实际处理、交回及复验。写入带实际所读修订，同一重试保留requestId。supported并不保证某条暂停任务、旧依据或未满足依赖能够通过。

参数表中带问号表示可选；inputJson省略时从stdin读取JSON。save的基本形状是`{"id":"原对象ID","kind":"已启用种类","expected":所读修订,"requestId":"本次动作身份","patch":{}}`；原存储和业务动作仍负责完整校验。export-file会输出指定本地文件，虽然不修改业务记录，也要核对输出路径及授权。

来源清单只声明已登记的读范围和下一维护入口；availability=not_probed不是失联或就绪。主责目标只有绑定明确时才列查询入口，读取器配置在实际查询时核对。缺少目标不补造状态。项目内容、任务状态与聊天运行状态没有复制进能力清单。

服务器带临时来源时，网页清单额外标记registration=server-only，列出HTTP读取入口；不把它当作CLI持久登记。CLI仍读取原持久清单，temporarySourceCount为0。要供CLI长期消费时先经正常来源预览／应用登记，不能以网页能读为由绕过原登记范围。

安装／升级后核对CLI与网页同一projectId、运行代次和登记修订；模块切换或来源变更后重读。健康检查核对合同版本、必要原接口及声明的只读范围，故障自检验证漏调用与不兼容合同。数据迁移、权限、原业务健康及人工接受继续沿各自原入口。

原目录用`workspace-directory 项目 来源ID`只读定位；显式`workspace-open-directory 项目 来源ID`标为local_open，只在Windows声明支持。它与business_write分开，不授予原项目修改权限。只有收到该本机打开动作的要求时才调用，不能为读取路径自动打开窗口；普通capabilities和health不启动资源管理器。

来源登记及迁移另见 `sourceManagement` schema1扩展：transport=installed_cli，预览为read，应用为source_configuration_write。命令只更新宿主登记与请求回执，不移动文件、不写原资料，也不因supported而获得目录搬迁授权。输入与恢复见native-sources.md。

## 按需查阅

从已更新的实例运行 `node workbench/start.mjs capabilities . --summary`，列出所有主命令、影响、支持情况和模块限制。用 `node workbench/start.mjs capabilities . --command feedback-return` 查询完整名称。来源配置命令的详情以 name 指向独立的 sourceManagement，仍只走安装版 CLI。

不加参数或使用原 HTTP 接口可读完整清单。旧版可能忽略参数，缺少 view 时按完整清单核验。跨次查询需核对项目、运行版本和来源修订，临时来源以原服务为准。supported 不代表获准执行，not_probed 表示尚未探测，遇未知影响停止执行。

只知道要查什么时，运行 `node workbench/start.mjs capabilities . --read-only`。确认 view 为 read-only，再从 commands 读取中文说明和参数。来源管理命令在此视图中省略，空数组不表示实例缺少管理能力。来源与模块权限仍按原声明解释。旧版若返回无 view 的完整清单，先按原合同校验 schema、身份、来源和全部影响类型，再仅取主 commands 中 supported 严格为 true 且 effect 为 read 的项。遇不兼容或未知类型停止，勿自动调用。需要完整权限或配置入口时去掉选项。
