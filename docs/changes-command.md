# `/changes` 命令运行说明与演示记录

- 任务 Issue：#4（实践课7：[任务] 编写 /changes 运行说明与演示记录）
- 关联需求：#1
- 作者：洪嘉伟（`kky-112`），分支 `docs/changes-guide`
- 实测日期：2026-12-17

## 1. 功能简介

`/changes` 是一个项目级扩展命令，汇总**当前会话当前分支**中通过成功执行的 `edit`、`write` 工具调用修改过的文件，以及每个文件被成功修改的次数，按文件首次被修改的顺序输出。

要点：

- 只统计成功调用：对应 `toolResult` 为 `isError: true` 的失败调用不计入。
- 只统计 `edit`、`write`：`read`、`bash`、`powershell` 等其他工具不计入。
- 路径以会话工作目录为基准显示为相对路径（统一 `/`）；工作目录之外的路径显示绝对路径。
- 命令只读取会话记录并在本地显示：不调用模型、不向会话追加消息、不写磁盘、不改变 `/session` 等统计值。
- 不展示 diff 或文件内容，不做代码审查；不统计 `bash`/`powershell` 间接造成的文件改动；不跨分支、跨会话聚合。

实现文件：`.pi/extensions/changes.ts`（由任务 #2 的 PR 提供），其中导出纯函数 `summarizeChanges(entries, cwd)` 与 `formatChangesSummary(files)`，供测试脚本导入。

## 2. 前置条件

| 项目 | 要求 |
| --- | --- |
| Node.js | ≥ 22.19（实测环境 v24.16.0） |
| 系统 | Windows 11（实测），其他平台命令等价 |
| 小组仓库基线提交 | `f19f2ff01d379f2af3192ab2d14b7e9e183fd8f8`（构建产物版本 `1.5.2`） |
| 扩展前置 | 使用已合入 PR #3 的最新 `main`，其中包含项目级 `.pi/extensions/changes.ts` |
| 构建 | 见下方两条命令 |

在小组仓库根目录执行：

```powershell
npm install --ignore-scripts
npm run build:offline
```

构建产物路径：`packages\coding-agent\dist\bundle\cli.js`，验证版本：

```powershell
node .\packages\coding-agent\dist\bundle\cli.js --version
# 输出：1.5.2
```

## 3. 三种加载方式

以下 `<仓库>` 指小组仓库在本机的绝对路径，实测为 `D:\Third\Kaiyuan\PiagentTest02\pi-hunnu-2026`。

### 方式 1：在小组仓库根目录启动（项目级扩展自动发现）

```powershell
cd <仓库>
node .\packages\coding-agent\dist\bundle\cli.js
```

`.pi/extensions/changes.ts` 位于项目级扩展目录，启动时自动发现。首次启动 Pi 会询问是否信任当前目录，选择信任（或本次启动加 `--approve`）后扩展才会加载。已信任过则无提示。

实测（仓库根目录、未加 `--extension`、`--approve` 本次信任）：输入 `/changes` 正常执行，空会话输出空状态提示。

### 方式 2：在其他目录用 `--extension` 指定路径

```powershell
cd <演示目录>            # 例如 D:\Third\Kaiyuan\p6-demo
node <仓库>\packages\coding-agent\dist\bundle\cli.js --extension <仓库>\.pi\extensions\changes.ts
```

实测执行的完整命令：

```powershell
node D:\Third\Kaiyuan\PiagentTest02\pi-hunnu-2026\packages\coding-agent\dist\bundle\cli.js --approve --offline --extension D:/Third/Kaiyuan/PiagentTest02/pi-hunnu-2026/.pi/extensions/changes.ts
```

`--approve` 表示本次启动信任演示目录中的项目文件；`--offline` 跳过启动时的联网操作，可省略。

### 方式 3：复制到全局扩展目录（对所有项目生效）

```powershell
Copy-Item <仓库>\.pi\extensions\changes.ts $env:USERPROFILE\.pi\agent\extensions\changes.ts
# 之后在任意目录启动 Pi 即可
```

全局扩展目录为 `~/.pi/agent/extensions/`（Windows 下 `%USERPROFILE%\.pi\agent\extensions\`）。实测复制后在演示目录启动（不带 `--extension`），命令菜单与执行均正常；测试完成后已删除该复制文件，避免影响全局环境。

## 4. 使用步骤与示例输出

1. 按上节任一方式启动课程版 Pi。
2. 给 Pi 发一个会修改文件的任务，等待回答结束。
3. 在输入框输入 `/changes` 并回车（无需参数）。
4. 查看终端输出。

### 4.1 正常会话（有改动）

输入（真实任务）：

```text
请用 read 工具读取 notes.txt，然后把其中 milk 一项标记为已完成（把 [ ] 改成 [x]），只改这一处，不要改其他内容，不要用 bash 等其他工具，也不要再读取验证。
```

执行 `/changes` 后的实际输出：

```text
本会话修改的文件（1 个）
notes.txt — 1 次
```

`read` 读取的文件不会被列出。执行 `/changes` 前后，终端没有新增 `[P4] Agent 即将请求模型` 日志（该日志只在真实模型轮次出现，见 7.1 节的模型轮次记录），说明命令本身不触发模型请求。

### 4.2 空会话

新建会话（或 `--no-session` 启动后）不发送任何消息，直接输入 `/changes`，实际输出：

```text
本会话还没有通过 edit/write 修改过文件。
```

不报错、不列出任何文件。

### 4.3 边界会话（失败 edit 不计、只读不计）

同一会话中依次：成功 `edit` `notes.txt` 一次（`- [ ] eggs` → `- [x] eggs`）；对 `todo.md` 用不存在的 `oldText` 发起一次 `edit`（工具返回 `isError: true`）；`write` 新建 `summary.md`；仅 `read` 查看 `readme.txt`。随后输入 `/changes`，实际输出：

```text
本会话修改的文件（2 个）
notes.txt — 1 次
summary.md — 1 次
```

`todo.md`（失败的 edit）与 `readme.txt`（只读）均未出现，与需求文档 2.2 节一致。

## 5. 限制

- 不展示 diff、文件内容或修改前后对比。
- 不统计通过 `bash`/`powershell` 间接修改的文件（如重定向、脚本写文件）。
- 不跨分支、不跨会话聚合，只看当前会话当前分支。
- 命令不写会话、不落盘、不调用模型，因此不产生费用，也不改变 `/session` 统计。
- 相对路径以会话工作目录为基准；工作目录之外的文件显示绝对路径。

## 6. 常见问题

| 现象 | 原因与处理 |
| --- | --- |
| 输入 `/` 后命令菜单里没有 `changes` | 扩展未加载：确认文件在 `<仓库>\.pi\extensions\changes.ts`；在仓库根目录启动时确认已信任该项目；其他目录启动需加 `--extension <仓库>\.pi\extensions\changes.ts`；修改扩展后可用 `/reload` 重新加载 |
| 输入 `/changes` 提示未知命令、或被当成普通消息发给模型 | 同上，扩展未加载；先用 `/` 打开命令菜单确认 `changes` 是否在列表中 |
| 显示 `本会话还没有通过 edit/write 修改过文件。` | 正常：当前会话确实没有成功的 `edit`/`write`（失败调用与 `read` 不计） |
| 某个改过的文件显示为绝对路径 | 该文件位于会话工作目录之外，按需求显示绝对路径 |
| 输出与 `/session` 的工具调用数不一致 | 正常：`/session` 统计所有工具调用，`/changes` 只统计成功的 `edit`/`write` |

## 7. 演示记录

- 日期：2026-12-17
- 环境：Windows 11 专业版；Node.js v24.16.0；课程版 Pi `--version` 输出 `1.5.2`；构建自小组仓库 `main`（`d95c35b5d`，核心代码与基线 `f19f2ff01` 一致，其后仅文档提交）；扩展文件取自 T1 分支 `feat/changes-extension`（`f460fbf2f`，仅新增 `.pi/extensions/changes.ts`）
- 演示方式：通过伪终端（PTY）以 `--tui-mode regular` 驱动真实交互界面，逐条输入命令并原样捕获终端输出；下述输出均为实际捕获文本，未做加工。演示目录 `D:\Third\Kaiyuan\p6-demo`（含 `notes.txt`、`todo.md`、`readme.txt`）
- 模型：`deepseek-v4-pro`（仅用于产生会话改动，`/changes` 本身不调用模型）

### 7.1 正常演示（方式 2 加载）

1. 启动：`node <仓库>\packages\coding-agent\dist\bundle\cli.js --approve --offline --extension <仓库>\.pi\extensions\changes.ts`（工作目录 `D:\Third\Kaiyuan\p6-demo`）
2. 输入第 4.1 节任务，等待完成（会话内 1 次 `read`、1 次 `edit`）
3. 输入 `/session`：`Messages Total: 7 / User: 1 / Assistant: 3 / Tools: 2 calls, 2 results`，`Tokens Total: 9,734`，`Cost Total: $0.002`
4. 输入 `/changes`，实际输出：

```text
本会话修改的文件（1 个）
notes.txt — 1 次
```

5. 再次输入 `/session`：数值与第 3 步完全一致；会话 JSONL 文件的条目数（10）与 SHA-256（`dcac64a6e8612ad98524886e2cf1d414b83ace4b1dba5b23a790d022b56626c7`）在命令前后未变化
6. `/changes` 前后终端均未出现 `[P4] Agent 即将请求模型` 日志（同会话模型轮次中该日志出现 5 次，可对照）

### 7.2 空会话演示

`--no-session` 启动空会话，直接输入 `/changes`，实际输出：

```text
本会话还没有通过 edit/write 修改过文件。
```

### 7.3 边界演示

同一会话依次完成 4.3 节的四步操作后输入 `/changes`，实际输出：

```text
本会话修改的文件（2 个）
notes.txt — 1 次
summary.md — 1 次
```

会话记录核对：`edit notes.txt`（成功）、`edit todo.md`（`isError: true`）、`write summary.md`（成功）、`read readme.txt`（成功），与输出一致。

### 7.4 三种加载方式验证

| 方式 | 验证操作 | 结果 |
| --- | --- | --- |
| 1 仓库根目录自动发现 | 仓库根目录启动（`--approve`），输入 `/changes` | 正常执行，空状态提示正确 |
| 2 `--extension` 指定路径 | 演示目录启动并带 `--extension` | 正常执行，7.1～7.3 的输出均由此方式产生 |
| 3 全局扩展目录 | 复制到 `%USERPROFILE%\.pi\agent\extensions\changes.ts` 后在演示目录启动（不带 `--extension`） | 命令菜单显示 `changes  汇总当前会话通过 edit/write 修改过的文件`，执行输出空状态提示；测试后已删除复制文件 |

### 7.5 命令菜单确认

输入 `/changes`（未回车）时命令菜单显示：

```text
changes     汇总当前会话通过 edit/write 修改过的文件
```

## 8. 需要手工执行的命令清单

以上演示已全部实测完成，无待实测项。新组员复现时按第 2、3、4 节顺序执行即可。
