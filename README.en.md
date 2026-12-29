# ProjectWorkbench

[中文](README.md) · [MITNC-1.0](LICENSE) · [Third-party notices](third-party.md)

Review project progress, compare playable builds and return feedback to the original task in your local browser. Requires Node.js 24+ and a browser. No account, AWS or npm install required.

Run `node demo-gallery.mjs` and open the local link. The Chinese home screen opens a game handbook and motion studio, a Brainstorm notebook and a spoiler-gated playtest. 全部预设 opens the original 13 examples. Example records live under ProjectWorkbench-Examples in your home directory. Press Enter to stop. No model service is configured.

For a new project run `node cli.mjs plan ../my-project --need "管理目标与待办"`, then `node cli.mjs install ../my-project --preset standard` and `node cli.mjs serve ../my-project`. Inspect existing tools before writing. Keep projects outside the module. See [agent instructions](AGENTS.md).

Use `node desk.mjs ../my-project SOURCE_ID` with a registered read-only html-demo source on game-play or an owned brainstorm source on brainstorm-project. Add `--project` for a developer view of registered game documents, decisions and project status. Omit it for spoiler-gated playtesting. Missing builds disable play while keeping documents available. Sample milestones and motion sets stay separate. For the [motion studio](AnimationWB/README.md), run `node demo-gallery.mjs ../reviews ../walk.glb`. Bring the same files when reopening saved notes. WebGL 2 is required.

[0.2.0 release and recovery](docs/releases/0.2.0.md) · [Command reference](agent-capabilities.md)

From an installed project root, run `node workbench/start.mjs capabilities . --read-only` for supported read commands and their arguments. Use `--summary` for the main command list or `--command feedback-return` for one exact name. Check the returned view. An older runtime may ignore the flags and return the full list. Discovery grants no permissions and runs no target command.

Updating the AWS module leaves project runtimes in place. Back up the project and previous package. Inspect `node cli.mjs upgrade-plan ../my-project`, resolve conflicts, then use `node cli.mjs upgrade ../my-project REVISION TARGET`. Use `node cli.mjs rollback ../my-project CURRENT_REVISION` to restore a previous runtime. Restore project data separately from backup.

## Optional connections

[Integration guide](docs/module-cooperation.md)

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
