<p align="center">
  <a href="https://pi.dev">
    <img alt="pi logo" src="https://pi.dev/logo-auto.svg" width="128">
  </a>
</p>
<p align="center">
  <a href="https://discord.com/invite/3cU7Bz4UPx"><img alt="Discord" src="https://img.shields.io/badge/discord-community-5865F2?style=flat-square&logo=discord&logoColor=white" /></a>
  <a href="https://www.npmjs.com/package/@earendil-works/pi-coding-agent"><img alt="npm" src="https://img.shields.io/npm/v/@earendil-works/pi-coding-agent?style=flat-square" /></a>
</p>

> New issues and PRs from new contributors are auto-closed by default. Maintainers review auto-closed issues daily. See [CONTRIBUTING.md](CONTRIBUTING.md).

# Pi

Pi is a minimal, extensible agent harness that you can make your own.

Adapt Pi to your workflows, not the other way around. Customize Pi with [extensions](packages/coding-agent/docs/extensions.md), [skills](packages/coding-agent/docs/skills.md), [prompt templates](packages/coding-agent/docs/prompt-templates.md), and [themes](packages/coding-agent/docs/themes.md). Bundle them as [Pi packages](packages/coding-agent/docs/packages.md) and share via npm or git.

Pi ships with powerful defaults but skips features like sub-agents and plan mode. Ask Pi to build what you want, or install a package that does it your way.

Use Pi [interactively](packages/coding-agent/docs/usage.md), automate it in [print or JSON mode](packages/coding-agent/docs/cli.md), control it over [RPC](packages/coding-agent/docs/rpc.md), or build apps with the [Pi TypeScript SDK](packages/coding-agent/docs/sdk.md). See [OpenClaw](https://github.com/OpenClaw/OpenClaw) for a real-world integration.

## Getting started

Install the command-line interface:

```bash
curl -fsSL https://pi.dev/install.sh | sh
```

On Windows:

```shell
powershell -c "irm https://pi.dev/install.ps1 | iex"
```

The installer pins all dependencies and updates Pi with `pi update`. Alternatively, install directly with npm, which does not pin transitive dependencies:

```bash
npm install -g --ignore-scripts @earendil-works/pi-coding-agent
```

Pi requires Node.js 22.19 or newer. The macOS, Linux, and Windows installers can install it if needed. Pi does not require dependency lifecycle scripts for a normal npm installation.

Start Pi in the directory where you want it to work:

```bash
cd /path/to/project
pi
```

For a built-in AI provider, run `/login` inside Pi to connect a subscription or API key. Then give Pi a task.

See the [documentation](https://pi.dev/docs/latest) for full setup and usage instructions, or [visit pi.dev](https://pi.dev) for demos.

## Run with Nix

```bash
nix run github:earendil-works/pi/stable
```

`stable` points at the latest release. Install it with `nix profile add github:earendil-works/pi/stable` and update with `nix profile upgrade pi`. Use a release tag such as `github:earendil-works/pi/v1.0.0` to pin a version, or `github:earendil-works/pi` for unreleased changes on `main`. Nix builds Pi from source.

Supports ARM64 and x86-64 on Linux and macOS. Use `nix build .` or `nix run .` to build or run your checkout.

Nix builds are offline, so the bundled model data comes from a pi.dev model catalog revision pinned in `nix/model-catalog.json`. At runtime, Pi still overlays newer catalog data from pi.dev as usual. The Nix workflow replaces the pin on `main` when it no longer matches the checkout, for example after a provider is added or gains a new model type. To refresh it by hand:

```bash
npm run update:model-catalog-pin
```

## Packages

This monorepo contains the Pi CLI and its supporting libraries.

| Package | Description |
|---------|-------------|
| **[@earendil-works/chord](packages/chord)** | Object runtime for apps across processes: contracts, documents, a store, links, plugins with hot reload, HTTP, workers, web and terminal clients |
| **[@earendil-works/pi-telemetry](packages/telemetry)** | Vendor-neutral telemetry contracts, reference adapter, conformance tests, and typed schemas |
| **[@earendil-works/pi-ai](packages/ai)** | Unified multi-provider LLM API (OpenAI, Anthropic, Google, etc.) |
| **[@earendil-works/pi-durable](packages/durable)** | Durable conversation, task, and document runtime |
| **[@earendil-works/pi-agent-core](packages/agent)** | Agent runtime with tool calling and state management |
| **[@earendil-works/pi-coding-agent](packages/coding-agent)** | Interactive coding agent CLI |
| **[@earendil-works/pi-tui](packages/tui)** | Terminal UI library with differential rendering |

For Slack/chat automation and workflows see [earendil-works/pi-chat](https://github.com/earendil-works/pi-chat).

## Permissions & Containerization

Pi does not include a built-in permission system for restricting filesystem, process, network, or credential access. By default, it runs with the permissions of the user and process that launched it.

If you need stronger boundaries, containerize or sandbox Pi. See [packages/coding-agent/docs/containerization.md](packages/coding-agent/docs/containerization.md) for three patterns:

- **Gondolin extension**: keep `pi` and provider auth on the host while routing built-in tools and `!` commands into a local Linux micro-VM.
- **Plain Docker**: run the whole `pi` process in a local container for simple isolation.
- **OpenShell**: run the whole `pi` process in a policy-controlled sandbox.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for contribution guidelines and [AGENTS.md](AGENTS.md) for project-specific rules (for both humans and agents).  Longer term plans for Pi can also be found in [RFCs](https://rfc.earendil.com/keyword/pi).

## Development

```bash
npm install --ignore-scripts  # Install all dependencies without running lifecycle scripts
npm run build         # Refresh model data, then build all packages
npm run build:offline # Rebuild using existing model data without network access
npm run check         # Lint, format, and type check
./test.sh            # Run tests (skips LLM-dependent tests without API keys)
./pi-test.sh         # Run pi from sources (can be run from any directory)
```

### Using local packages outside the monorepo

Build every public package into one coherent local artifact set:

```bash
npm run pack:packages -- --out .artifacts/pi-packages
```

This refreshes model data before building `pi-ai`. To avoid network access when
model data is already hydrated, pass `--offline-model-data`.

Then configure an external project to consume one package and resolve all of
its Pi dependencies from the same artifact set. npm is the default:

```bash
node scripts/use-local-packages.mjs \
  --manifest .artifacts/pi-packages/manifest.json \
  --consumer ../my-project \
  --package @earendil-works/pi-durable \
  --package @earendil-works/pi-agent-core
cd ../my-project
npm install --ignore-scripts
```

For a pnpm project, point `--consumer` at the workspace root:

```bash
node scripts/use-local-packages.mjs \
  --manifest .artifacts/pi-packages/manifest.json \
  --consumer ../my-project \
  --package @earendil-works/pi-agent-core \
  --package-manager pnpm
cd ../my-project
pnpm install --ignore-scripts
```

Repeat `--package` for each direct dependency. The command updates the
consumer's `package.json` with content-addressed local `file:` references. It
writes transitive overrides to `package.json` for npm or `pnpm-workspace.yaml`
for pnpm. Keep the artifact directory available while installing or updating
the consumer. Re-run both commands after changing Pi source.

## Building standalone binaries from release source

GitHub releases include a versioned source archive covered by the release's `SHA256SUMS` file. Extract it and run the same build script used for the official standalone binaries:

```bash
VERSION="<release-version>"
tar -xzf "pi-${VERSION}-source.tar.gz"
cd "pi-${VERSION}"
./scripts/build-binaries.sh --offline-model-data --platform linux-x64 --out "$PWD/out"
```

The archive includes release model data and native prebuilds. `--offline-model-data` uses that model data without refreshing provider catalogs. The script installs dependencies and builds the executable with its runtime assets; pass `--skip-install` if dependencies are already provided.

## Supply-chain hardening

We treat npm dependency changes as reviewed code changes.

- Direct external dependencies are pinned to exact versions. Internal workspace packages remain version-ranged.
- `.npmrc` sets `save-exact=true` and `min-release-age=2` to avoid same-day dependency releases during npm resolution.
- `package-lock.json` is the dependency ground truth. Pre-commit blocks accidental lockfile commits unless `PI_ALLOW_LOCKFILE_CHANGE=1` is set.
- `npm run check` verifies pinned direct deps, native TypeScript import compatibility, and the generated coding-agent install lock.
- The pi.dev installer installs from `packages/coding-agent/install-lock/`, generated from the root lockfile, to pin transitive deps. The npm package does not pin transitive deps.
- Local release smoke tests and npm publication use the same tarball packer; npm publishes the validated tarballs rather than repacking workspace directories.
- Local release installs, documented npm installs, and `pi update --self` use `--ignore-scripts` where supported.
- CI installs with `npm ci --ignore-scripts`, and a scheduled GitHub workflow runs `npm audit --omit=dev` plus `npm audit signatures --omit=dev`.
- Install lock generation has an explicit allowlist for dependency lifecycle scripts; new lifecycle-script deps fail checks until reviewed.

## Share your OSS coding agent sessions

If you use Pi or other coding agents for open source work, please share your sessions.

Public OSS session data helps improve coding agents with real-world tasks, tool use, failures, and fixes instead of toy benchmarks.

For the full explanation, see [this post on X](https://x.com/badlogicgames/status/2037811643774652911).

To publish sessions, use [`badlogic/pi-share-hf`](https://github.com/badlogic/pi-share-hf). Read its README.md for setup instructions. All you need is a Hugging Face account, the Hugging Face CLI, and `pi-share-hf`.

You can also watch [this video](https://x.com/badlogicgames/status/2041151967695634619), where I show how I publish my `pi-mono` sessions.

I regularly publish my own `pi-mono` work sessions here:

- [badlogicgames/pi-mono on Hugging Face](https://huggingface.co/datasets/badlogicgames/pi-mono)

## License

MIT

<p align="center">
  <a href="https://pi.dev">pi.dev</a> domain graciously donated by
  <br /><br />
  <a href="https://exe.dev"><img src="packages/coding-agent/docs/images/exy.png" alt="Exy mascot" width="48" /><br />exe.dev</a>
</p>

## 第 18 组交付：`/changes` 扩展

- 小组仓库：<https://github.com/Team-Kawhi/pi-hunnu-2026>
- 需求 Issue：<https://github.com/Team-Kawhi/pi-hunnu-2026/issues/1>
- 需求文档：[practice06-requirements.md](practice06-requirements.md)
- 课程版基线提交：`f19f2ff01d379f2af3192ab2d14b7e9e183fd8f8`
- 固定交付版本：tag `v1-changes`（指向包含本节说明与验收记录的交付提交；`git rev-parse v1-changes` 可查完整提交号，相对基线的差异见 [docs/practice08-acceptance.md](docs/practice08-acceptance.md)）
- 集成验收记录：[docs/practice08-acceptance.md](docs/practice08-acceptance.md)
- 其他文档：[docs/changes-command.md](docs/changes-command.md)（运行说明与演示）、[docs/verification-record.md](docs/verification-record.md)（T2 验证用例与测试记录）、[docs/acceptance-record.md](docs/acceptance-record.md)（实践 07 验收记录）

`/changes` 汇总**当前会话当前分支**中通过成功执行的 `edit`/`write` 工具调用修改过的文件，以及每个文件被成功修改的次数，按文件首次修改顺序输出。它只读取会话记录并在本地显示：不调用模型、不向会话追加消息、不改磁盘文件，也不改变 `/session` 的统计数值。

### 所需环境

| 项目 | 要求 |
| --- | --- |
| Node.js | ≥ 22.19（本次集成验收实测 v22.23.4；需求分析、T2 验证另在 v24.x 实测通过） |
| 系统 | Windows 11（本次验收）；Linux / macOS 命令等价，把 `\` 换成 `/` 即可 |
| 网络 | `npm install --ignore-scripts` 与首次 `npm run hydrate:model-data` 需要网络；真实模型任务需要可用的模型凭据（在 Pi 中执行 `/login`，或配置 `~/.pi/agent/auth.json`） |
| Git | 任意较新版本即可 |

### 安装与构建

```powershell
git clone https://github.com/Team-Kawhi/pi-hunnu-2026.git
cd pi-hunnu-2026
git checkout v1-changes
npm install --ignore-scripts
npm run hydrate:model-data   # 首次检出时补齐 packages/ai 的模型目录数据（需联网；已有数据可跳过）
npm run build:offline        # 或 npm run build（会先生成/刷新模型数据再完整构建）
node .\packages\coding-agent\dist\bundle\cli.js --version   # 预期输出：1.5.2
```

> 全新检出直接执行 `npm run build:offline` 可能提示 `Model data is missing or stale. Run npm run hydrate:model-data from the repository root.`，按上面的顺序先执行 `npm run hydrate:model-data` 即可。

### 启动与扩展加载方式

**方式 1（推荐）：在仓库根目录启动，项目级扩展自动发现**

```powershell
cd pi-hunnu-2026
node .\packages\coding-agent\dist\bundle\cli.js --tui-mode regular
```

`.pi/extensions/changes.ts` 位于项目级扩展目录。首次在该目录启动若提示信任项目，选择信任（或启动时加 `--approve`）；信任后 `/` 命令菜单中应出现 `changes  汇总当前会话通过 edit/write 修改过的文件`。

**方式 2：在其他演示目录启动，用 `--extension` 显式加载**

```powershell
cd <演示目录>
node <仓库路径>\packages\coding-agent\dist\bundle\cli.js --approve --offline --extension <仓库路径>\.pi\extensions\changes.ts --tui-mode regular
```

`--approve` 表示本次启动信任演示目录中的项目文件，`--offline` 跳过启动时的联网操作（可省略）。

**方式 3：复制到全局扩展目录（对所有项目生效）**

```powershell
Copy-Item <仓库路径>\.pi\extensions\changes.ts $env:USERPROFILE\.pi\agent\extensions\changes.ts
# Linux / macOS: cp <仓库路径>/.pi/extensions/changes.ts ~/.pi/agent/extensions/changes.ts
```

### 示例输入与预期结果

在任意空目录（如 `p8-demo`）准备三个文件：

```text
notes.txt
shopping list
- [ ] milk
- [ ] eggs

todo.md
todo list
- [ ] wash dishes
- [ ] call mom

readme.txt
read-only reference
Do not edit this file.
```

1. 在该目录按“方式 2”启动 Pi（首次信任目录；需要已配置模型，或使用已登录的 Pi 配置）。
2. 输入下面的任务，等待 Pi 完成：

   ```text
   请把 notes.txt 中 milk 一项标记为已完成（把 [ ] 改成 [x]），只改这一处，不要改其他内容。
   ```

   Pi 会先 `read` 再 `edit` `notes.txt`，磁盘上的 `notes.txt` 变为 `- [x] milk`。
3. 输入 `/changes` 并回车，预期输出：

   ```text
   本会话修改的文件（1 个）
   notes.txt — 1 次
   ```

4. 边界验证：新建一个空白会话（`/new`，或启动时加 `--no-session` 后不发送任何消息），直接输入 `/changes`，预期输出：

   ```text
   本会话还没有通过 edit/write 修改过文件。
   ```

   若同一会话里先成功 `edit` `notes.txt` 两次（例如 `notes.txt` 与 `./notes.txt`），再对 `todo.md` 发起一次 `oldText` 不匹配的失败 `edit`，用 `write` 新建 `summary.md`，仅用 `read` 查看 `readme.txt`，则 `/changes` 预期输出：

   ```text
   本会话修改的文件（2 个）
   notes.txt — 2 次
   summary.md — 1 次
   ```

   失败的 `edit`（`todo.md`）与只读的 `readme.txt` 都不应出现。

### 自动化复验

在仓库根目录、构建完成后执行：

```powershell
node tests/changes-cases.mjs          # 10 项纯函数用例，预期：通过 10，失败 0
node tests/practice08-acceptance.mjs  # 26 项离线 RPC 验收（原版 vs 小组版、边界、回归），不调用模型
node tests/practice08-real-model.mjs  # 可选：真实模型对照复验（需要可用模型凭据，会调用少量模型额度）
```

`tests/practice08-acceptance.mjs` 用固定样例会话分别启动原版与小组版 Pi（RPC 模式），验证命令注册、正常使用、空白会话、失败编辑/只读/路径写法边界，以及 `/session` 统计、会话 JSONL 哈希、`/export` 回归；`tests/practice08-real-model.mjs` 用真实模型跑同一个任务并对比两版差异。详细结果、环境与原始输出见 [docs/practice08-acceptance.md](docs/practice08-acceptance.md)。

### 已知范围与限制

- 只统计当前会话当前分支上成功执行的 `edit`、`write`；不统计 `read`、`bash`、`powershell` 等工具，也不追踪 shell 间接造成的文件改动。
- 不展示 diff 或文件内容，不跨分支、跨会话聚合。
- 相对路径以会话工作目录为基准（统一 `/`）；工作目录之外的路径显示绝对路径。
- 不修改 Pi 核心源码、`package.json` 或依赖；`/changes` 行为与 `/session`、`/export` 等原有命令互不影响。
