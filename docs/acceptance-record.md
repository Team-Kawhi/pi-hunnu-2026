# `/changes` 交叉评审与验收记录

- 任务 Issue：#5（实践课7：[任务] 交叉评审与验收记录）
- 关联需求：#1（实践 06 小组需求）
- 作者：洪嘉伟（`kky-112`），分支 `docs/acceptance-record`
- 记录日期：2026-12-17
- 验收对象：T1 PR <https://github.com/Team-Kawhi/pi-hunnu-2026/pull/3>（分支 `feat/changes-extension`，作者 `quan-gen`，任务 Issue #2）

## 1. 验收环境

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

## 2. 固定样例会话说明

本机 `~/.pi/agent/sessions` 中不存在实践 06 的原始固定样例会话文件，按实践 06 的方式重建：新会话中让 Pi 用 `read` 读取 `notes.txt`，再用 `edit` 把 `- [ ] milk` 改为 `- [x] milk`。重建后会话结构为 1 条用户消息、1 次 `read`、1 次 `edit`，与需求第 4 节描述一致。

会话文件：`C:\Users\admin\.pi\agent\sessions\--D--Third-Kaiyuan-p6-demo--\2026-12-17T10-23-51-812Z_01a28387-9a04-7652-8c5f-3458eedfe15c.jsonl`

由于是重建会话，绝对数值与需求文档引用的原会话略有差异（见 3.3），验收以「`/changes` 前后两次 `/session` 完全一致、JSONL 条目数与哈希不变」为核心断言。

## 3. 三条验收条件逐条记录

### 3.1 验收条件 1（正常使用）

- **输入/操作**：新会话中发送「请把 `notes.txt` 的 milk 一项标记为已完成（把 `[ ]` 改成 `[x]`），只改这一处，不要改其他内容」，等待结束后输入 `/changes`。
- **预期结果**：输出标题 `本会话修改的文件（1 个）` 且含一行 `notes.txt — 1 次`；不列出仅 `read` 的文件；输入 `/changes` 后终端不新增 `[P4] Agent 即将请求模型` 日志。
- **正式结论**：**未验证**——按分工该条件由李艺淼（`its-manty`）在 T1 PR 中评论提供，截至本记录提交时 PR #3 尚无该评论（仅有本人的条件 3 评论），需其补充。
- **本人补充实测（参考，非替代正式验证）**：
  - 实际输出（2026-12-17，方式 2 加载）：

    ```text
    本会话修改的文件（1 个）
    notes.txt — 1 次
    ```

  - 会话内 1 次 `read`（`notes.txt`）与 1 次 `edit`（成功），`read` 的文件未被列出；
  - `/changes` 输出前后终端均无 `[P4] Agent 即将请求模型`（同会话模型轮次中该日志出现 5 次，可对照）。
  - 与预期一致。
- **证据**：PR #3 评审评论 <https://github.com/Team-Kawhi/pi-hunnu-2026/pull/3#issuecomment-7803610157>（补充实测部分）；正式证据待 `its-manty` 补充。

### 3.2 验收条件 2（边界情况）

- **输入/操作**：(1) 空白会话直接输入 `/changes`；(2) 另一会话中依次成功 `edit` `notes.txt` 两次、对 `todo.md` 发起 `oldText` 不匹配的 `edit`（`isError: true`）、`write` 新建 `summary.md`、仅 `read` 查看 `readme.txt`，随后输入 `/changes`。
- **预期结果**：空白会话显示 `本会话还没有通过 edit/write 修改过文件。`；第二会话显示 `notes.txt — 2 次` 与 `summary.md — 1 次`，不出现 `todo.md` 与 `readme.txt`。
- **正式结论**：**未验证**——按分工该条件同样由 `its-manty` 在 T1 PR 中评论提供，尚缺。
- **本人补充实测（参考）**：
  - 空白会话实际输出：

    ```text
    本会话还没有通过 edit/write 修改过文件。
    ```

  - 边界会话实际执行序列为：`edit notes.txt`（成功）、`edit todo.md`（`isError: true`）、`write summary.md`（成功）、`read readme.txt`（成功）；因演示目录操作数与需求示例（两次成功 edit）不同，实际输出为：

    ```text
    本会话修改的文件（2 个）
    notes.txt — 1 次
    summary.md — 1 次
    ```

    失败的 `todo.md` 与只读的 `readme.txt` 均未出现，排除逻辑与预期一致；「同文件 2 次成功 edit」的计数场景由 `its-manty` 的测试脚本（任务 #3）覆盖。
- **证据**：PR #3 评审评论（补充实测部分）；正式证据待 `its-manty` 补充。

### 3.3 验收条件 3（相关已有功能回归）— 本人执行

- **输入/操作**：打开重建的固定样例会话 → `/session` → `/changes` → 再次 `/session` → `/export` → 检查命令列表。
- **预期结果**：两次 `/session` 输出一致；`/changes` 列出 `notes.txt — 1 次` 且不改变统计；会话 JSONL 条目数与哈希不变；`/export` 仍能导出包含原消息的会话；`/help` 仍列出原有命令。
- **实际结果**：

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

  3. 第二次 `/session`：与第 1 步逐项一致。RPC `get_session_stats` 同一会话返回 `totalMessages 7`、`userMessages 1`、`assistantMessages 3`、`toolCalls 2`、`toolResults 2`、`tokens.total 9734`、`cost 0.001654224`、`contextUsage 3321 / 1000000`（与 `/session` 同源统计）。

  4. 会话 JSONL 条目数与 SHA-256：

     ```text
     /session 前 : entries=10 sha256=dcac64a6e8612ad98524886e2cf1d414b83ace4b1dba5b23a790d022b56626c7
     /session 后 : entries=10 sha256=dcac64a6e8612ad98524886e2cf1d414b83ace4b1dba5b23a790d022b56626c7
     /changes 后 : entries=10 sha256=dcac64a6e8612ad98524886e2cf1d414b83ace4b1dba5b23a790d022b56626c7
     ```

  5. `/changes` 前后终端无 `[P4] Agent 即将请求模型` 日志（同会话模型轮次出现 5 次，可对照），命令未触发模型请求。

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

     均正常列出且可执行。该情况在基线上即存在，非本次改动引入的回归。

  8. 与需求文档引用的原会话数值差异（重建会话的缓存/上下文状态不同，属预期）：`Tokens Total 9,734`（需求引用 9,792）、`Cost $0.001654`（需求引用 $0.001691）、`Context 3,321 / 1,000,000`（需求引用 3,333 / 1,000,000）；消息结构 `Total 7 / User 1 / Assistant 3 / Tools 2 calls, 2 results` 与需求一致。
- **结论**：**通过**。
- **证据**：PR #3 评审评论 <https://github.com/Team-Kawhi/pi-hunnu-2026/pull/3#issuecomment-7803610157>

## 4. PR 与评审评论链接表

| 任务 | 任务 Issue | PR | 作者 | 非作者评审评论 |
| --- | --- | --- | --- | --- |
| T1 实现 `/changes` 扩展 | [#2](https://github.com/Team-Kawhi/pi-hunnu-2026/issues/2) | [#3](https://github.com/Team-Kawhi/pi-hunnu-2026/pull/3) | `quan-gen` | 洪嘉伟（条件 3，通过）：[评论](https://github.com/Team-Kawhi/pi-hunnu-2026/pull/3#issuecomment-7803610157)；李艺淼（条件 1、2）：**待补** |
| T2 验证用例与测试脚本 | 尚未创建（分工文档预设的 #3 号已被 PR #3 占用，实际编号顺延） | 未创建 | `its-manty` | 待补 |
| T3 运行说明与演示记录 | [#4](https://github.com/Team-Kawhi/pi-hunnu-2026/issues/4) | [#6](https://github.com/Team-Kawhi/pi-hunnu-2026/pull/6) | `kky-112` | 待 `quan-gen` 照文档复现评审 |
| T4 交叉评审与验收记录 | [#5](https://github.com/Team-Kawhi/pi-hunnu-2026/issues/5) | 本 PR | `kky-112` | 待 `its-manty` 评审 |

## 5. 未决问题

1. 验收条件 1、2 的正式验证待李艺淼（`its-manty`）在 PR #3 评论补充；补充前需求 Issue #1 不关闭。
2. T1（PR #3）尚未合并，需条件 1、2 评论到位且另一位组员复核后由作者合并；T2、T3 的 PR 尚未创建/评审。
3. 实践 06 原始固定样例会话不在本机，已按原方式重建并注明；绝对数值差异见 3.3 第 8 点。
4. 基线版本无 `/help` 内置命令，已用命令菜单（`/`）作等价检查并在 PR #3 评论中说明。

## 6. 最终验收结论

- 验收条件 3：**通过**（本人实测，证据见第 3.3 节与 PR #3 评论）。
- 验收条件 1、2：**未验证**，待 `its-manty` 补充；本人补充实测结果与预期一致，可作参考。
- T1 实现评审意见：无阻塞问题，`args`/`arguments` 双写兼容处理得当；建议条件 1、2 到位后合并 PR #3。
- 需求 Issue #1 的整体关闭条件：三条验收条件均有正式结论且 T1～T4 全部合并后，由组内执行。
