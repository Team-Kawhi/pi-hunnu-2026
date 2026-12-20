# 实践 08 集成验收记录：`/changes` 扩展（第 18 组）

| 项目 | 内容 |
| --- | --- |
| 组号 / 小组仓库 | 第 18 组（Team-Kawhi） / <https://github.com/Team-Kawhi/pi-hunnu-2026> |
| 需求 Issue | [#1 实践课6：Pi Agent已有功能分析与需求设计 [18]](https://github.com/Team-Kawhi/pi-hunnu-2026/issues/1)（已关闭） |
| 需求文档 | [practice06-requirements.md](../practice06-requirements.md) |
| 小组 Project 看板 | <https://github.com/orgs/Team-Kawhi/projects/1/views/1> |
| 被验收功能 | `/changes`：汇总当前会话当前分支中成功执行的 `edit`/`write` 工具调用修改过的文件及次数，按文件首次修改顺序输出 |
| 验收对象 | `.pi/extensions/changes.ts`（82 行，T1 PR #3 合入；未修改任何核心源码、`package.json` 或依赖） |
| 验收结论 | **通过**：正常使用、边界情况、回归验证三类用例全部通过；自动化脚本 `10/10`、`26/26`、`9/9` 全部 PASS |
| 验收日期 | 2026-12-20 |
| 记录作者 | 付悰安（`quan-gen`，组长，T1 实现者） |

> 复验执行说明：本记录第 2–4 节的 2026-12-20 全新检出复跑由组长付悰安按 README 执行，用于验证固定交付版本与运行说明可复现；**非主要实现者**李艺淼（`its-manty`）、洪嘉伟（`kky-112`）在合入版本上对三项验收条件的独立实测记录见[第 5 节](#5-非主要实现者复验记录实践-07-留存)。本次复验没有使用任何真实凭据或私人会话：真实模型任务跑在临时演示目录并使用 `--no-session`（会话不落盘），截图由本次实际终端输出渲染。

## 1. 固定版本

| 项 | 值 |
| --- | --- |
| 课程版基线提交 | `f19f2ff01d379f2af3192ab2d14b7e9e183fd8f8`（2026-12-14，`feat(agent): add practice 4 model request and tool result logs`） |
| 功能实现合入提交 | `c446c410334bb4c61d3c4b931d6f57262a5926bb`（2026-12-18，PR #3 合入 `.pi/extensions/changes.ts`） |
| 其他关键 PR 合入 | PR #9（T2）→ `97e5fd43d49b86d2338601223378b83058876ef6`；PR #6（T3）→ `b28050757`；PR #7（T4）→ `376904ff7`；PR #10（交付说明与验收脚本）→ `686a7a2938b00dbe200d46b2e698c5188cd5a095` |
| 固定交付版本 | tag **`v1-changes`**，指向包含 README 交付说明、验收脚本与本记录的交付提交（`git rev-parse v1-changes` 可得完整提交号） |
| 本次复验检出提交 | `686a7a2938b00dbe200d46b2e698c5188cd5a095`（PR #10 合并提交；交付 tag 相对它只新增本验收记录与 3 张截图，并把 README 中 tag 提交号的一句说明改为 `git rev-parse v1-changes`，`git diff --stat 686a7a2 v1-changes` 可复核；扩展、核心源码、测试脚本逐字节一致） |
| 交付差异 | 相对基线：`686a7a2` 共 9 个文件改动，全部为新增扩展、需求/验证文档、测试脚本与 README 交付说明；`packages/`、`apps/`、`scripts/`、`package.json`、`package-lock.json`、`tsconfig*.json` 零差异。加上本记录与截图后交付版本相对基线共涉及 13 个文件（12 个新增 + README 增加一节），核心源码仍零改动 |
| README 交付页 | [README.md · 第 18 组交付：`/changes` 扩展](../README.md#第-18-组交付changes-扩展) |

## 2. 复验环境与全新检出

| 项目 | 实际值 |
| --- | --- |
| 操作系统 | Windows 11 x64（`win32 x64`） |
| Node.js / npm | v22.23.4 / 10.9.9 |
| Git | 2.55.0.windows.3 |
| 课程版 Pi 版本 | `node packages\coding-agent\dist\bundle\cli.js --version` → `1.5.2` |
| 真实任务使用模型 | `deepseek-v4-pro`（本机已配置；仅用于产生会话中的 `read`/`edit` 调用，`/changes` 自身不调用模型） |
| 小组版全新检出目录 | `p8-accept/team`：`git clone` 后 `HEAD = 686a7a2` |
| 原版全新检出目录 | `p8-accept/baseline`：`git clone` 后 `git checkout f19f2ff01`，`HEAD = f19f2ff01`；目录中不存在 `.pi/extensions/changes.ts` 与 `tests/practice08-*.mjs` |
| 驱动方式 | 课程版 Pi 的 RPC 模式：`node packages/coding-agent/dist/bundle/cli.js --mode rpc --approve --offline --no-extensions`。脚本发送提示并读取 `extension_ui_request`（`method: "notify"`）作为命令实际输出；`/session` 用 `get_session_stats`，`/export` 用 `export_html`，命令列表用 `get_commands` |

**小组版与基线均在全新目录按 README 步骤安装、构建**（退出码均为 0）：

```powershell
git clone https://github.com/Team-Kawhi/pi-hunnu-2026.git team
cd team
git checkout 686a7a2938b00dbe200d46b2e698c5188cd5a095
npm install --ignore-scripts        # added 335 packages
npm run hydrate:model-data          # 补齐 packages/ai 模型目录数据
npm run build:offline               # Built packages\coding-agent\dist\bundle (84 files, 9.4 MiB)
node .\packages\coding-agent\dist\bundle\cli.js --version   # 1.5.2
```

基线目录执行同样的安装、数据补齐与构建命令，`--version` 同为 `1.5.2`；RPC 下原版 `get_commands` 返回 `[]`（无 `changes`），空会话统计为 0 条消息、0 次工具调用、0 tokens。

复验中的问题与说明：

- 全新检出直接执行 `npm run build:offline` 会提示 `Model data is missing or stale. Run npm run hydrate:model-data from the repository root.`；README 已把 `npm run hydrate:model-data` 列为首次检出步骤，按 README 顺序执行即构建成功。
- `npm install --ignore-scripts` 在 npm 10.9.9 下可能更新工作区的 `package-lock.json`（仅本地未提交，包内容与构建结果不受影响）。
- 本次复验时交付 tag 尚未创建，因此检出的是与 tag 代码一致的提交 `686a7a2`；复验完成后才提交本记录并打 tag（见第 1 节）。

## 3. 三类用例

### 3.1 正常使用：同一操作和输入对比原版与小组版

在全新检出目录执行真实模型对照脚本 `node tests/practice08-real-model.mjs`：脚本分别启动原版（不加载扩展）与小组版（`--no-extensions -e .pi/extensions/changes.ts`），使用相同任务提示与相同初始文件，均限制 `--tools read,edit,write`、使用 `--no-session`。实际结果 **9/9 PASS**，完整输出见 [截图 practice08-normal.png](images/practice08-normal.png)。

任务提示（两版完全相同）：

```text
请把 notes.txt 中 milk 一项标记为已完成（把 [ ] 改成 [x]），只改这一处，不要改其他内容。
```

| 对比项 | 原版（基线行为，不加载扩展） | 小组版（加载 `.pi/extensions/changes.ts`） |
| --- | --- | --- |
| 命令列表（`get_commands`） | `[]` | `changes [extension] 汇总当前会话通过 edit/write 修改过的文件` |
| 任务执行 | 3.6s；工具调用 `read notes.txt`（`isError=false`）→ `edit notes.txt`（`isError=false`） | 3.7s；相同工具调用 `read notes.txt` → `edit notes.txt`（均成功） |
| 任务后 `notes.txt` | `shopping list` / `- [x] milk` / `- [ ] eggs` | 与左列相同 |
| 任务后 `/session` 统计 | user 1 / assistant 3 / tools 2 calls, 2 results / total 7 / tokens 5,078 / cost `$0.00319264` | user 1 / assistant 3 / tools 2 calls, 2 results / total 7 / tokens 5,025 / cost `$0.002722104` |
| 输入 `/changes` 后的实际结果 | disposition `started`，用时 4.9s，出现 `agent_start`、`agent_end`、`agent_settled`；被当作普通消息交给模型，模型另做工具调用并给出改动说明（`notes.txt` 的 milk 行 `- [ ] milk` → `- [x] milk`），**没有任何文件改动汇总** | disposition `handled`，用时 0.1s，无任何 agent 事件；`notify`（`info`）实际文本：`本会话修改的文件（1 个）` 换行 `notes.txt — 1 次` |
| `/changes` 前后 `[P4] Agent 即将请求模型` 日志 | 3 → 5（新增 2 次模型请求日志） | 3 → 3（未新增） |
| `/changes` 后 `/session` 统计 | user 2 / assistant 5 / tools 3 calls, 3 results / total 11 / tokens 12,502 / cost `$0.009438528`（会话被追加） | 与任务后完全一致（user 1 / assistant 3 / tools 2 calls, 2 results / total 7 / tokens 5,025 / cost `$0.002722104`） |

结论：两版对同一任务的文件改动一致；原版没有 `/changes` 能力，输入 `/changes` 会被当成普通对话并触发额外模型请求；小组版 0.1s 内返回文件清单，不改变会话与统计。另由离线脚本在固定样例会话（1 条用户消息 + 1 次 `read` + 1 次 `edit`）上复核：原版 `get_commands` 无 `changes`、`/session` 仅有 `toolCalls: 2, toolResults: 2` 而无文件名；小组版输出 `本会话修改的文件（1 个）` / `notes.txt — 1 次`，`/changes` 前后统计与 JSONL 哈希完全一致（B1–B7 PASS）。

![正常使用对照](images/practice08-normal.png)

### 3.2 边界情况

在全新检出目录执行 `node tests/practice08-acceptance.mjs`（离线、确定性、不调用模型），边界用例 C1–C9 全部 PASS。截图见 [practice08-boundary-regression.png](images/practice08-boundary-regression.png)。

| 场景 | 操作 / 输入 | 预期（需求文档第 4 节 验收条件 2） | 实际输出 / 结果 | 结论 |
| --- | --- | --- | --- | --- |
| 空白会话 | `--no-session` 启动后不发送任何消息，直接输入 `/changes` | 显示空状态提示，不报错、不列文件 | `本会话还没有通过 edit/write 修改过文件。`；`notify` 级别 `info`；disposition `handled`；前后统计全零且一致；无 `agent_start`，`[P4]` 日志 0 → 0 | 与预期一致 |
| 失败 `edit` | 固定样例：对 `todo.md` 用不存在的 `oldText` 调用 `edit`，对应 `toolResult.isError = true` | 不计入，不出现 `todo.md` | 输出中无 `todo.md` | 与预期一致 |
| 只读文件 | 同会话对 `readme.txt` 仅执行 `read`（成功） | 不计入，不出现 `readme.txt` | 输出中无 `readme.txt` | 与预期一致 |
| 同文件两次写法 | 成功 `edit` `notes.txt`，再成功 `edit` `./notes.txt` | 归一化为同一文件，累计 2 次 | `notes.txt — 2 次` | 与预期一致 |
| `write` 新建 | 成功 `write` 新建 `summary.md` | 计 1 次 | `summary.md — 1 次` | 与预期一致 |
| 输出顺序 | 先改 `notes.txt`，后写 `summary.md` | 按首次修改顺序，`notes.txt` 在前 | 依次为 `notes.txt — 2 次`、`summary.md — 1 次` | 与预期一致 |

非空边界会话的完整实际输出（固定样例共 12 条消息：1 用户 + 6 assistant + 5 toolResult；`toolCalls: 5, toolResults: 5`）：

```text
本会话修改的文件（2 个）
notes.txt — 2 次
summary.md — 1 次
```

补充证据：李艺淼在实践 07 中用真实模型会话重放同一操作序列（5 条用户消息、6 次工具调用、23 条消息、tokens 21,798），实际输出同为上面的三行，`/changes` 前后统计一致、模型日志 11 → 11 未新增，记录见 [docs/verification-record.md](verification-record.md) 第 3.3 节与 PR #3 评论。路径归一化（相对、绝对、反斜杠、工作目录之外）、同文件别名合并、首次修改顺序、畸形数据容错、`arguments`/`args` 字段兼容等更细的边界由 `tests/changes-cases.mjs` 10 项用例覆盖（见第 4 节）。

### 3.3 回归验证

同一离线脚本的回归用例 D1–D5 全部 PASS（固定样例会话：1 条用户消息、1 次 `read`、1 次 `edit`，会话 JSONL 为 1 行会话头 + 6 条消息）。

| 检查项 | `/changes` 之前 | `/changes` 之后 | 结论 |
| --- | --- | --- | --- |
| `/session`（`get_session_stats`） | user 1 / assistant 3 / tools 2 calls, 2 results / total 6 / tokens 0 / cost 0（固定样例无模型用量） | 完全一致 | 无变化，原有统计正常 |
| 会话 JSONL 条目数与 SHA-256 | 7 行，哈希 H | 仍为 7 行，哈希仍为 H | 逐字节不变，命令未写会话 |
| `/export`（RPC `export_html`） | — | `success: true`，成功生成 HTML 文件（291,970 字符）；解码内嵌的 base64 `session-data` 后包含原会话的 `notes.txt` 与 `milk`；导出文件位于临时目录，检查后随目录删除 | 原功能可用 |
| `/changes` 自身输出 | — | `本会话修改的文件（1 个）` / `notes.txt — 1 次`，`disposition: handled`，无 agent 事件 | 正常 |

实践 07 中洪嘉伟（非 T1 实现者）在真实交互终端（PTY）的回归实测（记录见 [docs/acceptance-record.md](acceptance-record.md) 第 3.3 节）：两次 `/session` 输出逐项一致（`Total: 7`、`User: 1`、`Assistant: 3`、`Tools: 2 calls, 2 results`、`Tokens Total: 9,734`、`Cost Total: $0.002`）；会话 JSONL 在 `/session` 前、`/session` 后、`/changes` 后均为 10 条、SHA-256 均为 `dcac64a6e8612ad98524886e2cf1d414b83ace4b1dba5b23a790d022b56626c7`；`/export` 成功导出 317,648 字节的 HTML 且包含原消息；命令菜单正常列出 `session`、`export`。基线 1.5.2 没有内置 `/help`（`packages/coding-agent/docs/slash-commands.md` 无此项），故以实际命令菜单等价核对并在原记录中披露，不将 `/help` 记为成功执行。

![边界与回归](images/practice08-boundary-regression.png)

## 4. 自动化复验结果（全新检出目录，2026-12-20）

三个脚本均为零外部依赖的 Node ESM 脚本，位于交付仓库 `tests/` 下；前两个只使用 Node 内置模块与临时样例会话，不调用模型。

`node tests/changes-cases.mjs` 的实际完整输出如下；`practice08-acceptance.mjs` 与 `practice08-real-model.mjs` 的逐项 PASS 输出分别见截图 [practice08-offline-acceptance.png](images/practice08-offline-acceptance.png) 与 [practice08-normal.png](images/practice08-normal.png)，这里仅摘录分组与汇总行。

```text
$ node tests/changes-cases.mjs
PASS a. 空分支显示空状态提示
PASS b. 仅 read 调用显示空状态提示
PASS c. 单次成功 edit 输出严格文案
PASS d. 两次 edit、失败 edit、write 与 read 混合统计
PASS e. 同文件一次失败一次成功只计一次
PASS f. 路径归一化：相对、绝对、反斜杠与工作目录之外
PASS g. 输出顺序按文件首次修改顺序确定
PASS h. 畸形数据不抛异常且不产生伪统计
PASS i. 真实会话的 arguments 字段与 args 契约均可用
PASS j. 不同路径写法指向同一文件时合并计数
通过 10，失败 0，共 10 个用例
（退出码 0）

$ node tests/practice08-acceptance.mjs
-- A. 命令注册对比 --          PASS A1–A5
-- B. 正常使用 --               PASS B1–B7
-- C. 边界情况 --               PASS C1–C9
-- D. 回归验证 --               PASS D1–D5
通过 26，失败 0，共 26 项检查
（退出码 0；完整逐项输出见截图 practice08-offline-acceptance.png 与脚本本身）

$ node tests/practice08-real-model.mjs
通过 9，失败 0，共 9 项检查
（退出码 0；完整输出见截图 practice08-normal.png）
```

- `tests/changes-cases.mjs`：T2 交付的纯函数与固定契约用例（10 项）。
- `tests/practice08-acceptance.mjs`：本次新增的离线 RPC 验收（26 项检查，覆盖原版/小组版命令注册、固定样例正常使用、空白会话、失败编辑与只读边界、`/session`、会话 JSONL 哈希、`/export`）。
- `tests/practice08-real-model.mjs`：本次新增的可选真实模型对照（9 项检查，需要本机已配置模型，使用 `--no-session` 与临时演示目录）。

![离线验收](images/practice08-offline-acceptance.png)

## 5. 非主要实现者复验记录（实践 07 留存）

T1 的主要实现者为付悰安（`quan-gen`）。以下为另外两位组员在合入版本上的独立实测；其运行的代码与交付版本的核心代码、扩展代码一致（`.pi/extensions/changes.ts` 自 `c446c4103` 合入后未再改动，后续提交仅涉及文档、测试与 README）：

| 复验人 | 身份 | 范围与实际结果 | 证据 |
| --- | --- | --- | --- |
| 李艺淼（`its-manty`） | 非 T1 实现者；T2 作者 | 2026-12-18，在独立演示目录用真实模型 `deepseek-v4-pro` 与真实课程版 Pi RPC 复跑验收条件 1、2：正常会话输出 `本会话修改的文件（1 个）` / `notes.txt — 1 次`，`disposition: handled`，统计 7 条消息、2 calls/2 results、tokens 4,970、cost `$0.003255648` 前后一致，`[P4]` 日志 3 → 3；空白会话输出空状态提示且统计全零；非空边界会话（5 条用户消息、6 次工具调用、23 条消息）输出 `notes.txt — 2 次` 与 `summary.md — 1 次`，不出现 `todo.md`、`readme.txt`，统计与日志 11 → 11 均不变 | [PR #3 评审评论](https://github.com/Team-Kawhi/pi-hunnu-2026/pull/3#issuecomment-7840776774)、[docs/verification-record.md](verification-record.md) 第 3–4 节 |
| 洪嘉伟（`kky-112`） | 非 T1 实现者；T3/T4 作者 | 2026-12-17，用 PTY 驱动真实交互界面复跑验收条件 3：`/session` 两次逐项一致（Total 7 / User 1 / Assistant 3 / Tools 2 calls, 2 results / Tokens 9,734 / Cost `$0.002`）；`/changes` 输出 `本会话修改的文件（1 个）` / `notes.txt — 1 次`；会话 JSONL 在三个检查点均为 10 条、SHA-256 均为 `dcac64a6…626c7`；`/export` 成功导出 317,648 字节；`[P4]` 日志未新增；1.5.2 无内置 `/help`，以命令菜单等价核对并披露 | [PR #3 评审评论](https://github.com/Team-Kawhi/pi-hunnu-2026/pull/3#issuecomment-7803610157)、[docs/acceptance-record.md](acceptance-record.md) 第 3.3 节 |

2026-12-20 本次全新检出复跑（第 2–4 节）由组长按 README 再次确认安装、构建、扩展加载与三类用例均可复现，与上述非实现者记录结论一致。

## 6. 验收结论

- **验收条件 1（正常使用）：通过。** 同一任务提示下两版完成相同的 `read`/`edit`；小组版 `/changes` 实际输出 `本会话修改的文件（1 个）` / `notes.txt — 1 次`，不列只读文件，不触发模型请求；原版无此命令，输入 `/changes` 被交给模型并产生额外请求与消息。
- **验收条件 2（边界情况）：通过。** 空白会话输出空状态提示；失败 `edit`（`todo.md`）、只读（`readme.txt`）均不计入；`notes.txt` 与 `./notes.txt` 合并为 2 次；`summary.md` 计 1 次；输出顺序按首次修改；`tests/changes-cases.mjs` 10/10 PASS。
- **验收条件 3（回归验证）：通过（基线差异已披露）。** `/changes` 前后 `/session` 统计完全一致、会话 JSONL 条目数与 SHA-256 不变、`/export` 正常导出且包含原会话消息、原有命令菜单正常；`/help` 在基线 1.5.2 即不存在，以命令菜单等价核对。
- **功能验收结论：`/changes` 功能验收通过，交付版本 tag [`v1-changes`](https://github.com/Team-Kawhi/pi-hunnu-2026/releases/tag/v1-changes) 可作为固定交付版本。**
- 需求 Issue #1 已在实践 07 收尾时关闭（completed），本次复验通过后已在 Issue #1 留下实践 08 结项评论（交付版本链接与结论）；看板中需求卡片同步至 **Done** 由有 Project 权限的成员确认。

## 7. 组员与贡献

| GitHub 账号 | 角色 / 任务 | 完成的工作与证据 |
| --- | --- | --- |
| [quan-gen](https://github.com/quan-gen)（付悰安） | 组长；T1 实现；T2 非作者评审与合并；实践 08 交付与验收 | 实现 `/changes` 扩展 `.pi/extensions/changes.ts`（PR #3，合入 `c446c4103`）；非作者评审 T2 PR #9（实际运行脚本 10/10 PASS，临时副本故意改错预期文案后 `FAIL c.`、退出码 1，随后 APPROVE 并合入 `97e5fd4`）；发布需求 #1 收尾评论并关闭需求；实践 08 新增 README 交付说明与两个验收脚本（PR #10，合入 `686a7a2`）、在全新检出目录完成固定版本复验并编写本记录、提交课程仓库小组验收 Issue；个人 Issue [assignments#764](https://github.com/hunnuOpenSourceSoftware2026/assignments/issues/764) |
| [its-manty](https://github.com/its-manty)（李艺淼） | 组员；T2 验证用例与测试脚本；T1/T3/T4 非作者复核 | 编写 `tests/changes-cases.mjs`（239 行）与 `docs/verification-record.md`（207 行）（任务 #8，PR #9）；在真实模型会话中独立复跑验收条件 1、2（PR #3 评论）；复核 T3 文档并修正（PR #6 评论）、复核 T4 验收记录（PR #7 评论）；个人 Issue [assignments#765](https://github.com/hunnuOpenSourceSoftware2026/assignments/issues/765) |
| [kky-112](https://github.com/kky-112)（洪嘉伟） | 组员；T3 运行说明与演示；T4 交叉评审与验收记录 | 编写 `docs/changes-command.md`（209 行，含 3 种加载方式与真实终端演示，任务 #4，PR #6）与 `docs/acceptance-record.md`（189 行，任务 #5，PR #7）；用 PTY 在真实交互界面独立复跑验收条件 3（PR #3 评论）；个人 Issue [assignments#737](https://github.com/hunnuOpenSourceSoftware2026/assignments/issues/737) |

## 8. 证据与链接

| 类型 | 链接 / 位置 |
| --- | --- |
| 需求 Issue / Project | <https://github.com/Team-Kawhi/pi-hunnu-2026/issues/1> · <https://github.com/orgs/Team-Kawhi/projects/1/views/1> |
| T1 实现（#2） | [PR #3](https://github.com/Team-Kawhi/pi-hunnu-2026/pull/3)（合入 `c446c4103`）· [`.pi/extensions/changes.ts`](https://github.com/Team-Kawhi/pi-hunnu-2026/blob/v1-changes/.pi/extensions/changes.ts) · 非作者评审：[李艺淼](https://github.com/Team-Kawhi/pi-hunnu-2026/pull/3#issuecomment-7840776774)、[洪嘉伟](https://github.com/Team-Kawhi/pi-hunnu-2026/pull/3#issuecomment-7803610157) |
| T2 测试（#8） | [PR #9](https://github.com/Team-Kawhi/pi-hunnu-2026/pull/9)（合入 `97e5fd4`）· [APPROVE 评审](https://github.com/Team-Kawhi/pi-hunnu-2026/pull/9#pullrequestreview-6420946057) · [tests/changes-cases.mjs](https://github.com/Team-Kawhi/pi-hunnu-2026/blob/v1-changes/tests/changes-cases.mjs) · [docs/verification-record.md](https://github.com/Team-Kawhi/pi-hunnu-2026/blob/v1-changes/docs/verification-record.md) |
| T3 文档（#4） | [PR #6](https://github.com/Team-Kawhi/pi-hunnu-2026/pull/6)（合入 `b28050757`）· [docs/changes-command.md](https://github.com/Team-Kawhi/pi-hunnu-2026/blob/v1-changes/docs/changes-command.md) · [李艺淼复核评论](https://github.com/Team-Kawhi/pi-hunnu-2026/pull/6#issuecomment-7840832350) |
| T4 验收记录（#5） | [PR #7](https://github.com/Team-Kawhi/pi-hunnu-2026/pull/7)（合入 `376904ff7`）· [docs/acceptance-record.md](https://github.com/Team-Kawhi/pi-hunnu-2026/blob/v1-changes/docs/acceptance-record.md) · [李艺淼复核评论](https://github.com/Team-Kawhi/pi-hunnu-2026/pull/7#issuecomment-7840886284) |
| 实践 08 交付 PR | [PR #10](https://github.com/Team-Kawhi/pi-hunnu-2026/pull/10)（合入 `686a7a2`）：README 交付说明、`tests/practice08-acceptance.mjs`、`tests/practice08-real-model.mjs` |
| 固定交付版本 | tag `v1-changes` · 复验提交 `686a7a2938b00dbe200d46b2e698c5188cd5a095` · 课程基线 `f19f2ff01d379f2af3192ab2d14b7e9e183fd8f8` |
| 验证记录与截图 | [docs/verification-record.md](verification-record.md) · [docs/acceptance-record.md](acceptance-record.md) · [正常使用对照](images/practice08-normal.png) · [边界与回归](images/practice08-boundary-regression.png) · [离线验收 26 项](images/practice08-offline-acceptance.png) |
| 课程仓库提交 | 小组验收 Issue（组长）：`实践课8：Pi Agent 小组功能验收 [18]`（见课程仓库 Issues）；个人提交：`quan-gen` [#764](https://github.com/hunnuOpenSourceSoftware2026/assignments/issues/764)、`its-manty` [#765](https://github.com/hunnuOpenSourceSoftware2026/assignments/issues/765)、`kky-112` [#737](https://github.com/hunnuOpenSourceSoftware2026/assignments/issues/737) |
