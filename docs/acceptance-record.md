# `/changes` 交叉评审与验收记录

- 任务 Issue：#5（实践课7：[任务] 交叉评审与验收记录）
- 关联需求：#1（实践 06 小组需求）
- 原始作者：洪嘉伟（`kky-112`），分支 `docs/acceptance-record`
- 原始记录日期：2026-12-17
- 2026-12-18 更新：李艺淼（`its-manty`）补充验收条件 1、2 的正式实测、T2/T3 交付与合并状态；保留洪嘉伟的条件 3 原始实测。
- 验收对象：T1 PR <https://github.com/Team-Kawhi/pi-hunnu-2026/pull/3>（分支 `feat/changes-extension`，作者 `quan-gen`，任务 Issue #2，已合入 `main`）

## 1. 验收环境

### 1.1 洪嘉伟的条件 3 原始环境

| 项目 | 值 |
| --- | --- |
| 系统 | Windows 11 专业版 |
| Node.js | v24.16.0 |
| 小组仓库基线提交 | `f19f2ff01d379f2af3192ab2d14b7e9e183fd8f8` |
| 构建来源 | `main` @ `d95c35b5d`（核心代码与基线一致，其后仅文档提交）+ T1 分支扩展文件 `f460fbf2f`（`git diff main...feat/changes-extension` 仅新增 `.pi/extensions/changes.ts`，+82 行） |
| 构建命令 | `npm install --ignore-scripts`、`npm run build:offline` |
| 课程版 Pi 版本 | `node packages/coding-agent/dist/bundle/cli.js --version` → `1.5.2` |
| 演示目录 | `D:\Third\Kaiyuan\p6-demo`（`notes.txt`、`todo.md`、`readme.txt`） |
| 执行方式 | PTY 驱动真实交互界面（`--tui-mode regular`），逐条输入命令并原样捕获终端输出 |

### 1.2 李艺淼的条件 1、2 独立验证环境

| 项目 | 值 |
| --- | --- |
| 系统 | Windows 11 家庭版中文版，Version 10.0.26300，Build 26300 |
| Node.js / npm | v24.14.0 / 11.9.0 |
| 被测实现 | T1 分支 `feat/changes-extension` @ `f460fbf2f850225c5ae39b37c396e748166a1e0b`；与基线相比仅新增 `.pi/extensions/changes.ts` |
| 课程版 Pi | 在基线源码执行 `npm run build:offline` 成功；`--version` 输出 `1.5.2` |
| 执行方式 | 真实课程版 Pi 的 RPC 模式，显式 `--extension` 加载 T1 扩展，`--tools read,edit,write`，独立演示目录与新会话；由真实模型 `deepseek-v4-pro` 执行工具，不是纯函数模拟 |
| 原始记录 | `docs/verification-record.md`（T2 PR #9）；T1 评审评论 <https://github.com/Team-Kawhi/pi-hunnu-2026/pull/3#issuecomment-7840776774> |

实际类型核实：`packages/ai/src/types.ts` 的 `ToolCall` 使用 `arguments`，`ToolResultMessage` 使用 `toolCallId`、`isError`。实现同时兼容 `arguments` 与 `args`；真实会话走 `arguments`，纯函数测试覆盖两种契约。

## 2. 固定样例会话说明

洪嘉伟原记录：本机 `~/.pi/agent/sessions` 中不存在实践 06 的原始固定样例会话文件，按实践 06 的方式重建：新会话中让 Pi 用 `read` 读取 `notes.txt`，再用 `edit` 把 `- [ ] milk` 改为 `- [x] milk`。重建后会话结构为 1 条用户消息、1 次 `read`、1 次 `edit`，与需求第 4 节描述一致。

原记录中的会话文件：`C:\Users\admin\.pi\agent\sessions\--D--Third-Kaiyuan-p6-demo--\2026-12-17T10-23-51-812Z_01a28387-9a04-7652-8c5f-3458eedfe15c.jsonl`

李艺淼另在独立演示目录用真实模型新建正常会话，重建后也是 1 条用户消息、3 条 assistant 消息、2 calls、2 results（Total 7），与需求结构一致。两次重建的 token/cache/费用不是原始实践 06 会话的数值；因此条件 3 以「命令前后统计完全一致、JSONL 条目数与哈希不变」为核心回归断言，并如实记录与需求示例绝对数值的差异。

## 3. 三条验收条件逐条记录

### 3.1 验收条件 1（正常使用）— 正式实测：李艺淼

- **输入/操作**：新会话中发送：

  ```text
  请把 notes.txt 中 milk 一项标记为已完成（把 [ ] 改成 [x]），只改这一处，不要改其他内容。
  ```

  等待结束后发送 `/changes`。
- **预期结果**：输出标题 `本会话修改的文件（1 个）` 且含一行 `notes.txt — 1 次`；不列出仅 `read` 的文件；输入 `/changes` 后不新增 `[P4] Agent 即将请求模型` 日志。
- **实际结果**：
  - `get_messages` 中真实工具调用为 `read notes.txt`（`isError: false`）与 `edit notes.txt`（`isError: false`），共 2 calls、2 results；磁盘上的 `notes.txt` 从 `- [ ] milk` 变为 `- [x] milk`，其他内容未改。
  - `/changes` 的真实 `notify` 文本（`notifyType: "info"`）：

    ```text
    本会话修改的文件（1 个）
    notes.txt — 1 次
    ```

  - `prompt` 响应为 `success: true`、`data.disposition: "handled"`，该次只新增 `extension_ui_request` 与 `response`，没有新模型轮次。
  - `get_session_stats` 前后完全一致：`totalMessages 7`、`userMessages 1`、`assistantMessages 3`、`toolCalls 2`、`toolResults 2`、`tokens.total 4970`、`cost 0.003255648`、`contextUsage 1740 / 1000000`。
  - stderr 中 `[P4] Agent 即将请求模型` 前后均为 3 次，没有新增日志。
- **结论**：**通过**。
- **证据**：PR #3 非作者评审评论 <https://github.com/Team-Kawhi/pi-hunnu-2026/pull/3#issuecomment-7840776774>；T2 PR #9 的验证记录。

### 3.2 验收条件 2（边界情况）— 正式实测：李艺淼

- **输入/操作**：
  1. 新建空白会话，不发送任何消息，直接输入 `/changes`；
  2. 在另一个真实会话中依次成功 `edit` `notes.txt` 两次（分别改 milk 与 eggs）；对 `todo.md` 用不存在的 oldText `THIS OLD TEXT DOES NOT EXIST IN todo.md` 调用 `edit`（工具返回 `isError: true`）；用 `write` 新建 `summary.md`；仅用 `read` 读取 `readme.txt`。随后输入 `/changes`。
- **预期结果**：
  - 空白会话显示 `本会话还没有通过 edit/write 修改过文件。`，不报错、不显示文件；
  - 第二个会话显示 `notes.txt — 2 次` 与 `summary.md — 1 次`，不出现 `todo.md` 与 `readme.txt`。
- **实际结果 — 空白会话**：
  - 真实 `notify` 文本（`info`）：

    ```text
    本会话还没有通过 edit/write 修改过文件。
    ```

  - `disposition: "handled"`；`get_session_stats` 前后均为 0 条消息、0 次工具调用、0 tokens、0 cost；模型请求日志 0 → 0。
- **实际结果 — 非空边界会话**：
  - 真实 `get_messages` 记录：模型第一轮先成功 `read notes.txt`（只读，不计），随后成功 `edit notes.txt` ×2、失败 `edit todo.md`（`isError: true`）、成功 `write summary.md`、成功 `read readme.txt`。共 6 calls、6 results。
  - `/changes` 的真实 `notify` 文本（`info`）：

    ```text
    本会话修改的文件（2 个）
    notes.txt — 2 次
    summary.md — 1 次
    ```

  - `todo.md`（失败编辑）与 `readme.txt`（只读）均未出现；`todo.md` 磁盘内容保持原样，`summary.md` 已新建，`notes.txt` 两项均标为 `[x]`。
  - `disposition: "handled"`；`get_session_stats` 前后完全一致：`totalMessages 23`、`userMessages 5`、`assistantMessages 11`、`toolCalls 6`、`toolResults 6`、`tokens.total 21798`、`cost 0.006176544`、`contextUsage 2356 / 1000000`。
  - stderr 中 `[P4] Agent 即将请求模型` 前后均为 11 次，没有新增日志。
- **补充自动验证**：`node tests/changes-cases.mjs` 共 10 个用例全部 PASS、退出码 0；包含空分支、仅 read、单次 edit 严格文案、两次 edit + 失败 edit + write + read、按 `toolCallId` 排除同文件失败调用、相对/绝对/反斜杠/工作目录之外路径、首次修改顺序、畸形数据容错、真实 `arguments` 字段、路径别名合并。故意改错断言的临时副本退出码为 1。T1 合入 `main` 后，测试分支同步 `c446c4103` 并在仓库根目录再次直接运行，仍为 10 PASS、退出码 0。
- **结论**：**通过**。
- **证据**：PR #3 非作者评审评论 <https://github.com/Team-Kawhi/pi-hunnu-2026/pull/3#issuecomment-7840776774>；T2 PR <https://github.com/Team-Kawhi/pi-hunnu-2026/pull/9> 与 `docs/verification-record.md`。

### 3.3 验收条件 3（相关已有功能回归）— 原始实测：洪嘉伟

- **输入/操作**：打开重建的固定样例会话 → `/session` → `/changes` → 再次 `/session` → `/export` → 检查命令列表。
- **预期结果**：两次 `/session` 输出一致；`/changes` 列出 `notes.txt — 1 次` 且不改变统计；会话 JSONL 条目数与哈希不变；`/export` 仍能导出包含原消息的会话；`/help` 仍列出原有命令。
- **实际结果**（2026-12-17，洪嘉伟 PTY 原始记录）：
  1. 第一次 `/session`：

     ```text
     Messages
       Total: 7
       User: 1
       Assistant: 3
       Tools: 2 calls, 2 results
     Tokens
       Input: 9,520
        Cached: 9,216 (96.8%)
        Uncached: 304
       Output: 214
       Total: 9,734
     Cost
       Total: $0.002
     ```

  2. `/changes` 实际输出：

     ```text
     本会话修改的文件（1 个）
     notes.txt — 1 次
     ```

  3. 第二次 `/session`：与第 1 步逐项一致。RPC `get_session_stats` 同一会话返回 `totalMessages 7`、`userMessages 1`、`assistantMessages 3`、`toolCalls 2`、`toolResults 2`、`tokens.total 9734`、`cost 0.001654224`、`contextUsage 3321 / 1000000`（与 `/session` 同源统计；界面 `$0.002` 为显示舍入）。
  4. 会话 JSONL 条目数与 SHA-256：

     ```text
     /session 前 : entries=10 sha256=dcac64a6e8612ad98524886e2cf1d414b83ace4b1dba5b23a790d022b56626c7
     /session 后 : entries=10 sha256=dcac64a6e8612ad98524886e2cf1d414b83ace4b1dba5b23a790d022b56626c7
     /changes 后 : entries=10 sha256=dcac64a6e8612ad98524886e2cf1d414b83ace4b1dba5b23a790d022b56626c7
     ```

     即 `/changes` 前后条目数与内容哈希不变。

  5. `/changes` 前后终端未新增 `[P4] Agent 即将请求模型` 日志（同会话模型轮次出现 5 次，可对照），说明命令未触发模型请求。
  6. `/export D:/Third/Kaiyuan/p6-demo/session-export.html` 实际输出：

     ```text
     Session exported to: D:/Third/Kaiyuan/p6-demo/session-export.html
     ```

     导出文件 317,648 字节，解码内嵌 `session-data` 段确认包含原消息（用户提示、`milk`、`notes.txt`）。
  7. `/help`：本基线版本 1.5.2 **没有内置 `/help` 命令**（`packages/coding-agent/docs/slash-commands.md` 命令表无此项；输入 `/help` 时命令菜单无匹配）。等价检查：输入 `/` 打开命令菜单（共 33 个命令），其中

     ```text
     session     Show session info and stats
     export      Export session (HTML default, or specify path: .html/.jsonl)
     ```

     均正常列出且可执行。该情况在基线即存在，不是本次改动引入的回归；记录不把 `/help` 写成成功执行。
  8. 与需求引用原会话的数值差异（重建会话的缓存/上下文状态不同）：`Tokens Total 9,734`（需求引用 9,792）、`Cost $0.001654` 的 RPC 原始值（需求引用 $0.001691）、`Context 3,321 / 1,000,000`（需求引用 3,333 / 1,000,000）；消息结构 `Total 7 / User 1 / Assistant 3 / Tools 2 calls, 2 results` 与需求一致，且命令前后不变。
- **结论**：**通过（基线差异已披露）**。`/changes` 前后会话统计、JSONL 条目数与哈希均一致，`/export` 与命令菜单正常；`/help` 的验收表述按基线实际以命令菜单等价核对。
- **证据**：PR #3 非作者评审评论 <https://github.com/Team-Kawhi/pi-hunnu-2026/pull/3#issuecomment-7803610157>。该组数据是洪嘉伟在本人环境的原始实测；李艺淼未声称为自己独立重放同一会话哈希，条件 1、2 的独立实测见 3.1、3.2。

## 4. PR 与评审评论链接表

| 任务 | 任务 Issue | PR | 作者 | 状态与合并提交 | 非作者评审评论 |
| --- | --- | --- | --- | --- | --- |
| T1 实现 `/changes` 扩展 | [#2](https://github.com/Team-Kawhi/pi-hunnu-2026/issues/2) | [#3](https://github.com/Team-Kawhi/pi-hunnu-2026/pull/3) | `quan-gen` | 已合入 `main`，`c446c4103` | 洪嘉伟（条件 3）：[评论](https://github.com/Team-Kawhi/pi-hunnu-2026/pull/3#issuecomment-7803610157)；李艺淼（条件 1、2）：[评论](https://github.com/Team-Kawhi/pi-hunnu-2026/pull/3#issuecomment-7840776774) |
| T2 验证用例与测试脚本 | [#8](https://github.com/Team-Kawhi/pi-hunnu-2026/issues/8) | [#9](https://github.com/Team-Kawhi/pi-hunnu-2026/pull/9) | `its-manty` | OPEN；已请求 `quan-gen` 评审 | 待非作者评审 |
| T3 运行说明与演示记录 | [#4](https://github.com/Team-Kawhi/pi-hunnu-2026/issues/4) | [#6](https://github.com/Team-Kawhi/pi-hunnu-2026/pull/6) | `kky-112` | 已合入 `main`，`b28050757` | 李艺淼（非作者复核并修正文档）：[评论](https://github.com/Team-Kawhi/pi-hunnu-2026/pull/6#issuecomment-7840832350) |
| T4 交叉评审与验收记录 | [#5](https://github.com/Team-Kawhi/pi-hunnu-2026/issues/5) | [#7](https://github.com/Team-Kawhi/pi-hunnu-2026/pull/7) | `kky-112` | 本 PR；非作者复核通过，待合入 | 李艺淼复核并更新正式证据：[评论](https://github.com/Team-Kawhi/pi-hunnu-2026/pull/7#issuecomment-7840886284) |

## 5. 未决问题

1. T2 PR #9 已推送测试脚本、验证记录及在合入后的最新 `main` 直接复跑的结果，但截至本记录更新尚无另一位组员的评审评论；已向 `quan-gen` 发评审请求。未完成非作者复核与合并前，不关闭任务 Issue #8 或整体需求 Issue #1。
2. 本 PR #7 已由李艺淼完成非作者复核并通过，待合入后由 GitHub 自动关闭任务 Issue #5；合入前不提前标记 T4 为已完成。
3. 原始实践 06 固定样例会话不在两位实测者本机，已分别重建并注明；绝对 token/cost/context 与需求引用值不同，不作伪造对齐。三条验收条件的核心输出与不改变会话/统计的断言均已有实际结果。
4. 基线版本没有 `/help`，已用实际命令菜单等价检查并在条件 3 保留偏差披露。

## 6. 最终验收结论

- 验收条件 1：**通过**（李艺淼独立真实会话实测，实际输出与预期一致，未新增模型请求日志或改变统计）。
- 验收条件 2：**通过**（李艺淼独立空白会话与真实边界会话实测；脚本 10/10 PASS，失败退出码 1）。
- 验收条件 3：**通过（基线差异已披露）**（洪嘉伟非作者原始实测，`/changes` 前后统计与 JSONL 不变，`/export`、命令菜单正常）。
- **功能验收结论：三条验收条件均有实际输出与明确通过结论，`/changes` 功能验收通过。**
- **协作闭环状态：尚未完全关闭。** T1、T3 已合入；T4 本记录已通过非作者复核、待合入；T2 PR #9 仍待非作者复核与合并。上述流程完成后由组内更新本结论并关闭需求 Issue #1；当前不提前标记整体 Done。
