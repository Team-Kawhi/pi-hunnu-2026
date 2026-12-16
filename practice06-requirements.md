# 实践 06 小组需求分析：会话文件改动汇总命令 `/changes`

| 项目 | 内容 |
| --- | --- |
| 组号 | 第 18 组 |
| 小组仓库 | <https://github.com/Team-Kawhi/pi-hunnu-2026> |
| 课程版 Pi 基线提交号 | `f19f2ff01d379f2af3192ab2d14b7e9e183fd8f8` |
| 基线说明 | 在小组仓库 `main` 分支执行 `git rev-parse HEAD` 得到；本次实测即基于该提交构建的课程版 Pi |
| 需求 Issue | <https://github.com/Team-Kawhi/pi-hunnu-2026/issues/1> |
| 实测日期 | 2026-12-16 |

> 本文档记录实践 06 的现状实测与需求设计，对应的需求 Issue 创建在小组仓库中；实践 07、08 继续引用该 Issue。

## 1. 任务一：现状分析

### 1.1 实测场景

小组成员使用课程版 Pi 在示例项目目录 `p6-demo` 中完成一次真实任务：把购物清单 `notes.txt` 中的 `milk` 标记为已完成。示例文件初始内容：

```text
shopping list
- [ ] milk
- [ ] eggs
```

在仓库根目录完成依赖安装与构建后，用构建产物启动课程版 Pi（Windows，Node.js v22.23.4，构建产物 `--version` 输出 `1.5.2`）：

```powershell
node .\packages\coding-agent\dist\bundle\cli.js -p "请把 notes.txt 中 milk 一项标记为已完成（把 [ ] 改成 [x]），只改这一处，不要改其他内容。"
```

实际输出（包含实践 04 添加的 `[P4]` 运行日志）：

```text
[P4] Agent 即将请求模型
[P4] 工具结果已加入上下文
[P4] Agent 即将请求模型
[P4] 工具结果已加入上下文
[P4] Agent 即将请求模型
已完成，`notes.txt` 中 milk 一项已改为 `- [x] milk`，其余内容未动。
```

该会话的 JSONL 记录显示，助手依次发起了两次工具调用，并且都成功：

```text
assistant  toolCall: read {"path":"notes.txt","offset":null,"limit":null}  → toolResult read (isError: false)
assistant  toolCall: edit {"path":"notes.txt","edits":[{"oldText":"- [ ] milk","newText":"- [x] milk"}]}
                                                                          → toolResult edit (isError: false)
```

会话结束后，执行 `/session`（交互界面命令，与 RPC 的 `get_session_stats` 使用同一份统计结果），实际得到：

```json
{
  "userMessages": 1,
  "assistantMessages": 3,
  "toolCalls": 2,
  "toolResults": 2,
  "totalMessages": 7,
  "tokens": { "input": 377, "output": 199, "cacheRead": 9216, "cacheWrite": 0, "total": 9792 },
  "cost": 0.001691184,
  "contextUsage": { "tokens": 3333, "contextWindow": 1000000, "percent": 0.3333 }
}
```

`/session` 最终展示的是会话文件与 ID、消息数量、工具调用次数、Token、费用与缓存等信息，**没有任何文件名、路径或文件改动次数**。

### 1.2 现状分析表

| 用户想完成什么 | 原版如何操作，实际结果是什么 | 哪些需求还无法完成，遇到了什么问题 |
| --- | --- | --- |
| 会话结束后，快速确认 Pi 在本次会话中改过哪些文件 | ① 运行 `/session`：实际输出如上，只有消息数、工具调用总数（`Tools: 2 calls, 2 results`）、Token 与费用，不显示文件名，也不区分 `read` 与 `edit`/`write`。<br>② 运行 `/export`：导出完整会话 HTML/JSONL；实测会话文件包含每条消息与工具调用，需要逐条翻看才能找到 `edit` 的 `path`。<br>③ 在 Git 仓库中运行 `git status --short` / `git diff --stat`：只能看到未提交的工作区差异；在非 Git 的 `p6-demo` 目录运行会直接提示 `fatal: not a git repository`。 | 无法直接得到“本会话通过 `edit`/`write` 修改过的文件清单及每个文件的修改次数”。对于已提交的改动、跨多个会话的改动、非 Git 目录，`git status` 无法把它们归属到当前会话；`/session` 的 `tools` 总数也不含文件信息。 |
| 核对本次会话有没有误改、重复改同一个文件 | 只能人工在对话记录或 `git diff` 中搜索工具调用；若同一文件被 `edit` 多次，每次调用的 `oldText`/`newText` 分散在不同消息里。 | 人工统计容易漏算或把失败的 `edit`（`isError: true`）算进去；`git diff --stat` 给的是行数增减，无法反映 Pi 调用了几次、改过哪些文件。 |

### 1.3 已有等价能力核对

- 查阅 `packages/coding-agent/docs/slash-commands.md`：内置命令中与会话相关的有 `/new`、`/resume`、`/name`、`/session`、`/tree`、`/fork`、`/clone`、`/compact`、`/import`、`/export`、`/share`、`/copy` 等，没有“文件改动汇总”类命令。
- 查阅 `packages/coding-agent/src/core/agent-session.ts` 的 `SessionStats` 与 `getSessionStats()`：只统计消息数、工具调用数、Token、费用和上下文占用，没有文件路径字段；交互界面 `/session` 的输出由 `interactive-mode.ts` 的 `handleSessionCommand()` 渲染，同样不包含文件清单。
- 查阅 `packages/coding-agent/examples/extensions/`：没有现成的改动文件汇总示例。
- 结论：需要在课程版 Pi 上**新增**一个小功能，而不是重新包装已有命令。Pi 已提供扩展接口（`pi.registerCommand`、`ctx.sessionManager.getBranch()`、`ctx.ui.notify`，见 `docs/extensions.md`），适合以扩展方式实现，无需改动 Pi 核心代码。

## 2. 需求描述

### 2.1 谁在什么场景下需要什么结果

- **用户**：使用 Pi 编码的开发者（本课程中为小组成员）。
- **场景**：完成一段较长的编码会话后，准备提交代码、向同伴说明改动或做验收前核对时，用户想立刻知道本次会话让 Pi 动了哪些文件。
- **期望结果**：在 Pi 中运行一个命令，即可看到当前会话通过 `edit`/`write` 成功修改过的文件列表，以及每个文件被调用修改的次数。

### 2.2 功能如何触发、用户会看到什么

- **触发方式**：在 Pi 交互会话的输入框输入 `/changes` 并回车，不需要参数。
- **有改动时**，在终端显示（顺序按文件第一次被修改的先后）：

```text
本会话修改的文件（2 个）
  notes.txt — 2 次
  summary.md — 1 次
```

- **没有任何改动时**，显示：

```text
本会话还没有通过 edit/write 修改过文件。
```

- **执行性质**：命令只读取当前会话记录并在本地显示文本；不调用模型、不向会话追加消息、不修改磁盘文件、不改变原有统计数值。

### 2.3 本次交付范围

**包括：**

- 统计当前会话**当前分支**上成功执行的 `edit`、`write` 工具调用，按文件路径去重并累加次数。
- 排除失败的调用（对应 `toolResult` 的 `isError === true`），排除 `read`、`grep`、`find`、`ls`、`bash`、`powershell` 等非 `edit`/`write` 工具。
- 路径以当前会话工作目录为基准显示为相对路径（统一使用 `/`）；工作目录之外的路径保留绝对路径。
- 提供 `/changes` 命令的扩展源码、运行说明、固定样例与验收记录。

**不包括：**

- 不展示 diff 或文件内容，不做代码审查。
- 不追踪通过 `bash`/`powershell` 间接造成的文件改动（如重定向、脚本写文件）。
- 不跨分支、跨会话聚合，不统计历史会话。
- 不修改 `/session`、`/export` 等原有命令的行为，不新增配置项或快捷键，不生成落盘的汇总文件。

## 3. 初步实现思路

### 3.1 实现方式：通过 Pi 扩展接口新增命令

不修改 Pi 核心代码，新增一个扩展文件（例如 `changes.ts`，放在小组仓库的 `.pi/extensions/` 下随仓库管理）。在小组仓库根目录启动课程版 Pi 并信任项目后，项目级扩展会被自动发现；在其它目录演示时，也可用 `--extension <仓库路径>/.pi/extensions/changes.ts` 加载，或复制到 `~/.pi/agent/extensions/` 后全局生效。

扩展主体逻辑：

1. 调用 `pi.registerCommand("changes", { description, handler })` 注册命令。
2. `handler` 中通过 `ctx.sessionManager.getBranch()` 取出当前分支的全部条目，只处理 `type === "message"` 的条目。
3. 第一遍扫描：收集所有 `role === "toolResult"` 且 `isError === true` 的消息，记录其 `toolCallId` 到失败集合。
4. 第二遍扫描：遍历 `role === "assistant"` 消息的 `content`，找出 `type === "toolCall"`、`name` 为 `edit` 或 `write`、`args.path` 为非空字符串、且 `id` 不在失败集合中的调用。
5. 路径归一化：`path.resolve(cwd, args.path)` 后计算相对 `ctx.sessionManager.getCwd()` 的路径，把 `\` 替换为 `/`；若相对路径以 `..` 开头则显示绝对路径。用 `Map` 按首次出现顺序累计每个文件的成功调用次数。
6. 使用 `ctx.ui.notify(文本, "info")` 显示结果：空集合输出空状态提示，否则输出标题与 `文件 — N 次` 列表。
7. 命令不读写磁盘、不修改会话状态，因此 `/reload` 后也可重复执行；统计逻辑抽成纯函数（输入条目数组、cwd，输出文件计数列表），便于单元测试。

### 3.2 后续分工设想（对应实践 07）

按实践 07 的规则，每位组员至少负责一项可追溯的任务 Issue，并在小组看板上跟踪。可拆分为以下 4 项（按实际组员人数合并或调整，确保评审不由作者本人完成）：

| 任务 | 交付物 | 验收办法 |
| --- | --- | --- |
| T1 实现 `/changes` 扩展 | 扩展源码与注册命令的 PR，关联需求 Issue | 按下方验收条件 1 演示通过 |
| T2 编写验证用例与测试 | 固定样例会话/测试脚本与运行结果，覆盖正常、边界与回归 | 验收条件 2、3 可重复执行并通过 |
| T3 运行说明与演示记录 | 在仓库文档中补充加载方式、使用步骤、演示截图/输出 | 新组员按说明可独立复现 `/changes` |
| T4 交叉评审与验收记录 | 另一位组员在 PR 中留下输入、结果与评审意见 | 至少运行一条验收用例并给出结论，通过后合入 |

## 4. 验收条件

以下条件均在小组仓库 `main` 基线上构建的课程版 Pi 中执行；示例命令可结合交互界面操作。

### 验收条件 1（正常使用）

- **操作/输入**：在示例目录创建新会话，向 Pi 发送：“请把 `notes.txt` 中 milk 一项标记为已完成（把 `[ ]` 改成 `[x]`），只改这一处，不要改其他内容。”等待回答结束后，输入 `/changes`。
- **预期结果**：
  - 输出标题 `本会话修改的文件（1 个）`，且包含一行 `notes.txt — 1 次`；
  - 不列出任何仅被 `read` 的文件；
  - 输入 `/changes` 后终端不新增 `[P4] Agent 即将请求模型` 日志（说明命令不触发模型请求）。

### 验收条件 2（边界情况）

- **操作/输入**：
  1. 新建一个空白会话，不发送任何消息，直接输入 `/changes`；
  2. 在另一个会话中依次：成功 `edit` `notes.txt` 两次；对 `todo.md` 发起一次 `oldText` 不匹配的 `edit`（工具返回 `isError: true`）；用 `write` 新建 `summary.md` 一次；仅用 `read` 查看 `readme.txt`。随后输入 `/changes`。
- **预期结果**：
  - 空白会话显示 `本会话还没有通过 edit/write 修改过文件。`，不报错、不显示任何文件；
  - 第二个会话输出 `notes.txt — 2 次` 与 `summary.md — 1 次`，且不出现 `todo.md`（失败的 `edit` 不计）和 `readme.txt`（只读操作不计）。

### 验收条件 3（相关已有功能回归）

- **操作/输入**：打开基线实测使用的固定样例会话（1 条用户消息、1 次 `read`、1 次 `edit`），先运行 `/session` 记录数值；再运行 `/changes`；随后再次运行 `/session`，并执行 `/export`。
- **预期结果**：
  - `/session` 两次输出一致：`Messages` 的 `Total: 7`、`User: 1`、`Assistant: 3`、`Tools: 2 calls, 2 results`，`Tokens` 的 `Total: 9,792`，`Cost` 的 `Total: $0.001691`，`Context` 为 `3,333 / 1,000,000`；
  - `/changes` 正常列出 `notes.txt — 1 次`，不改变上述统计；会话 JSONL 的条目数与内容哈希在命令前后一致；
  - `/export` 仍能导出包含原消息的会话文件；`/help` 仍列出原有的 `/session`、`/export` 等命令。
