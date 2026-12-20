#!/usr/bin/env node
/**
 * 实践 08 真实模型对照复验脚本（可选，需要本机已配置可用模型）。
 *
 * 用法（在仓库根目录、完成构建之后执行）：
 *   node tests/practice08-real-model.mjs
 *
 * 流程：在临时目录分别以“原版（不加载扩展）”与“小组版（加载 .pi/extensions/changes.ts）”启动
 * 课程版 Pi 的 RPC 模式，向两个版本发送完全相同的任务提示；任务完成后：
 *   - 原版：发送 `/changes`，记录它被当作普通消息交给模型的实际结果；
 *   - 小组版：发送 `/changes`，记录扩展实际输出、disposition 与统计变化。
 * 两个版本都使用 `--no-session`（会话不落盘），只允许 read/edit/write 三个工具，不加载其他扩展。
 *
 * 可选环境变量：PI_CLI=<已构建的 CLI 路径>
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const cliPath = process.env.PI_CLI
	? path.resolve(process.env.PI_CLI)
	: path.join(repoRoot, "packages", "coding-agent", "dist", "bundle", "cli.js");
const extPath = path.join(repoRoot, ".pi", "extensions", "changes.ts");
const TASK = "请把 notes.txt 中 milk 一项标记为已完成（把 [ ] 改成 [x]），只改这一处，不要改其他内容。";
const NOTES_INITIAL = "shopping list\n- [ ] milk\n- [ ] eggs\n";
const EXPECTED_CHANGE_TEXT = "本会话修改的文件（1 个）\nnotes.txt — 1 次";

if (!fs.existsSync(cliPath)) {
	console.error(`未找到构建产物：${cliPath}\n请先执行 npm install --ignore-scripts、npm run hydrate:model-data 与 npm run build:offline。`);
	process.exit(2);
}
if (!fs.existsSync(extPath)) {
	console.error(`未找到扩展文件：${extPath}`);
	process.exit(2);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const countP4 = (text) => (text.match(/\[P4\] Agent 即将请求模型/g) ?? []).length;
const notifyTexts = (events) =>
	events
		.filter((event) => event.type === "extension_ui_request" && event.method === "notify")
		.map((event) => event.message);
const clip = (text, max = 240) => {
	const normalized = (text ?? "").replace(/\s+/g, " ").trim();
	return normalized.length > max ? `${normalized.slice(0, max)}…` : normalized;
};
const shortStats = (stats) => ({
	userMessages: stats.userMessages,
	assistantMessages: stats.assistantMessages,
	toolCalls: stats.toolCalls,
	toolResults: stats.toolResults,
	totalMessages: stats.totalMessages,
	tokensTotal: stats.tokens?.total,
	cost: stats.cost,
});

class RpcClient {
	constructor(args, cwd) {
		this.child = spawn(
			process.execPath,
			[cliPath, "--mode", "rpc", "--approve", "--offline", "--no-extensions", ...args],
			{ cwd, stdio: ["pipe", "pipe", "pipe"], windowsHide: true },
		);
		this.events = [];
		this.stderr = "";
		this.seq = 0;
		this.waiters = [];
		let buffer = "";
		this.child.stdout.on("data", (chunk) => {
			buffer += chunk.toString("utf8");
			let index;
			while ((index = buffer.indexOf("\n")) >= 0) {
				const line = buffer.slice(0, index).trim();
				buffer = buffer.slice(index + 1);
				if (!line) continue;
				let event;
				try {
					event = JSON.parse(line);
				} catch {
					event = { type: "__raw__", line };
				}
				this.events.push(event);
				const currentIndex = this.events.length - 1;
				for (const waiter of [...this.waiters]) {
					if (currentIndex >= waiter.from && waiter.pred(event)) {
						this.waiters.splice(this.waiters.indexOf(waiter), 1);
						clearTimeout(waiter.timer);
						waiter.resolve(event);
					}
				}
			}
		});
		this.child.stderr.on("data", (chunk) => {
			this.stderr += chunk.toString("utf8");
		});
		this.exited = new Promise((resolve) => this.child.on("exit", () => resolve()));
	}

	waitFor(pred, from, timeoutMs, label) {
		const existing = this.events.slice(from).find(pred);
		if (existing) return Promise.resolve(existing);
		return new Promise((resolve, reject) => {
			const waiter = { pred, from, resolve, timer: null };
			waiter.timer = setTimeout(() => {
				const index = this.waiters.indexOf(waiter);
				if (index >= 0) this.waiters.splice(index, 1);
				reject(new Error(`等待 ${label} 超时（${timeoutMs}ms）；最近事件：${JSON.stringify(this.events.slice(-3)).slice(0, 400)}`));
			}, timeoutMs);
			this.waiters.push(waiter);
		});
	}

	async request(command, timeoutMs = 30000) {
		const id = `req-${++this.seq}`;
		const from = this.events.length;
		this.child.stdin.write(`${JSON.stringify({ ...command, id })}\n`);
		return this.waitFor((event) => event.type === "response" && event.id === id, from, timeoutMs, `响应 ${command.type}`);
	}

	async stats() {
		const response = await this.request({ type: "get_session_stats" });
		if (!response.success) throw new Error(`get_session_stats 失败：${JSON.stringify(response.error)}`);
		return response.data;
	}

	async commands() {
		const response = await this.request({ type: "get_commands" });
		if (!response.success) throw new Error(`get_commands 失败：${JSON.stringify(response.error)}`);
		return response.data?.commands ?? [];
	}

	async lastAssistantText() {
		const response = await this.request({ type: "get_last_assistant_text" });
		return response.success ? (response.data?.text ?? "") : "";
	}

	p4Count() {
		return countP4(this.stderr);
	}

	async prompt(message, settleTimeoutMs = 240000) {
		const from = this.events.length;
		const response = await this.request({ type: "prompt", message }, 30000);
		if (!response.success) throw new Error(`prompt 失败：${JSON.stringify(response.error)}`);
		const disposition = response.data?.disposition ?? null;
		if (disposition === "started") {
			await this.waitFor((event) => event.type === "agent_settled", from, settleTimeoutMs, "agent_settled");
		}
		await sleep(100);
		return { response, disposition, events: this.events.slice(from) };
	}

	async close() {
		try {
			this.child.stdin.end();
		} catch {}
		try {
			this.child.kill();
		} catch {}
		await Promise.race([this.exited, sleep(3000)]);
	}
}

function summarizeTools(events) {
	const starts = new Map();
	for (const event of events) {
		if (event.type === "tool_execution_start") {
			starts.set(event.toolCallId, { tool: event.toolName, path: event.args?.path ?? null, isError: null });
		} else if (event.type === "tool_execution_end" && starts.has(event.toolCallId)) {
			starts.get(event.toolCallId).isError = event.isError === true;
		}
	}
	return [...starts.values()];
}

async function runVersion(label, isTeam) {
	const dir = path.join(workDir, isTeam ? "team" : "baseline");
	fs.mkdirSync(dir, { recursive: true });
	fs.writeFileSync(path.join(dir, "notes.txt"), NOTES_INITIAL);
	fs.writeFileSync(path.join(dir, "readme.txt"), "read-only reference\nDo not edit this file.\n");

	const args = ["--no-session", "--tools", "read,edit,write"];
	if (isTeam) args.push("-e", extPath);
	const client = new RpcClient(args, dir);
	await sleep(1200);
	const commands = await client.commands();
	const statsInitial = await client.stats();
	const p4Initial = client.p4Count();

	const taskStartedAt = Date.now();
	const taskRun = await client.prompt(TASK, 240000);
	const taskDurationMs = Date.now() - taskStartedAt;
	const statsAfterTask = await client.stats();
	const p4AfterTask = client.p4Count();
	const tools = summarizeTools(taskRun.events);
	const notesAfterTask = fs.readFileSync(path.join(dir, "notes.txt"), "utf8");
	const taskReply = clip(await client.lastAssistantText(), 300);

	const changesStartedAt = Date.now();
	const changesRun = await client.prompt("/changes", 180000);
	const changesDurationMs = Date.now() - changesStartedAt;
	const statsAfterChanges = await client.stats();
	const p4AfterChanges = client.p4Count();
	const notifies = notifyTexts(changesRun.events);
	const agentEvents = changesRun.events
		.filter((event) => ["agent_start", "agent_end", "agent_settled"].includes(event.type))
		.map((event) => event.type);
	const changesReply = clip(await client.lastAssistantText(), 400);
	await client.close();

	return {
		label,
		isTeam,
		commands: commands.map((command) => `${command.name} [${command.source}] ${command.description ?? ""}`.trim()),
		statsInitial,
		p4Initial,
		taskRun,
		taskDurationMs,
		statsAfterTask,
		p4AfterTask,
		tools,
		notesAfterTask,
		taskReply,
		changesRun,
		changesDurationMs,
		statsAfterChanges,
		p4AfterChanges,
		notifies,
		agentEvents,
		changesReply,
	};
}

const workDir = fs.mkdtempSync(path.join(os.tmpdir(), "pi-p8-real-model-"));
let pass = 0;
let fail = 0;
const failures = [];
function check(name, condition, detail = "") {
	if (condition) {
		pass++;
		console.log(`PASS ${name}`);
	} else {
		fail++;
		failures.push(name);
		console.log(`FAIL ${name}${detail ? `\n     实际：${detail}` : ""}`);
	}
}

try {
	console.log("== 实践 08 真实模型对照复验 ==");
	console.log(`仓库：${repoRoot}`);
	console.log(`CLI：${cliPath}`);
	console.log(`环境：Node ${process.version} / ${process.platform} ${process.arch}`);
	console.log(`任务提示（两版相同）：${TASK}`);
	console.log("");

	const baseline = await runVersion("原版（不加载扩展）", false);
	const team = await runVersion("小组版（加载 .pi/extensions/changes.ts）", true);

	const printVersion = (result) => {
		console.log(`-- ${result.label} --`);
		console.log(`  扩展命令列表：${JSON.stringify(result.commands)}`);
		console.log(`  任务提示 → disposition=${result.taskRun.disposition}，用时 ${(result.taskDurationMs / 1000).toFixed(1)}s`);
		console.log(
			`  实际工具调用：${result.tools.map((tool) => `${tool.tool} ${tool.path ?? ""} isError=${tool.isError}`).join("; ") || "(无)"}`,
		);
		console.log(`  任务后 notes.txt：${JSON.stringify(result.notesAfterTask)}`);
		console.log(`  任务后 /session 统计：${JSON.stringify(shortStats(result.statsAfterTask))}`);
		console.log(
			`  发送 /changes → disposition=${result.changesRun.disposition}，用时 ${(result.changesDurationMs / 1000).toFixed(1)}s；agent 事件：${JSON.stringify(result.agentEvents)}`,
		);
		console.log(
			`  /changes 前后 [P4] 模型请求日志：${result.p4AfterTask} -> ${result.p4AfterChanges}；/changes 通知：${JSON.stringify(result.notifies)}`,
		);
		console.log(`  /changes 后 /session 统计：${JSON.stringify(shortStats(result.statsAfterChanges))}`);
		console.log(`  最后一条助手文本（截取）：${JSON.stringify(result.changesReply || result.taskReply)}`);
		console.log("");
	};
	printVersion(baseline);
	printVersion(team);

	console.log("-- 检查项 --");
	const taskToolsOk = (result) => {
		const edit = result.tools.find((tool) => tool.tool === "edit" && String(tool.path ?? "").replace(/\\/g, "/").endsWith("notes.txt"));
		const notesOk = result.notesAfterTask.includes("- [x] milk") && result.notesAfterTask.includes("- [ ] eggs") && result.notesAfterTask.includes("shopping list");
		return Boolean(edit) && edit.isError === false && notesOk;
	};
	check("R1 原版与小组版收到同一任务并成功修改 notes.txt", taskToolsOk(baseline) && taskToolsOk(team), `原版：${JSON.stringify(baseline.tools)}；小组版：${JSON.stringify(team.tools)}`);
	check("R2 原版命令列表不含 changes", !baseline.commands.some((command) => command.startsWith("changes ")), JSON.stringify(baseline.commands));
	check(
		"R3 原版把 /changes 当作普通消息交给模型（disposition=started，出现 agent 事件与新增 [P4] 日志）",
		baseline.changesRun.disposition === "started" &&
			baseline.agentEvents.includes("agent_start") &&
			baseline.p4AfterChanges > baseline.p4AfterTask,
		`disposition=${baseline.changesRun.disposition} events=${JSON.stringify(baseline.agentEvents)} P4=${baseline.p4AfterTask}->${baseline.p4AfterChanges}`,
	);
	check(
		"R4 原版 /changes 没有产生文件改动汇总，且会话消息数增加",
		baseline.notifies.length === 0 && baseline.statsAfterChanges.totalMessages > baseline.statsAfterTask.totalMessages,
		`notifies=${JSON.stringify(baseline.notifies)} totalMessages=${baseline.statsAfterTask.totalMessages}->${baseline.statsAfterChanges.totalMessages}`,
	);
	const teamCommand = team.commands.find((command) => command.startsWith("changes "));
	check("R5 小组版命令列表包含 changes 扩展命令", Boolean(teamCommand) && teamCommand.includes("[extension]"), JSON.stringify(team.commands));
	check("R6 小组版 /changes 输出预期统计文案", team.notifies[0] === EXPECTED_CHANGE_TEXT, JSON.stringify(team.notifies));
	check(
		"R7 小组版 /changes 的 disposition=handled 且没有 agent 事件",
		team.changesRun.disposition === "handled" && team.agentEvents.length === 0,
		`disposition=${team.changesRun.disposition} events=${JSON.stringify(team.agentEvents)}`,
	);
	check(
		"R8 小组版 /changes 前后 /session 统计完全一致",
		JSON.stringify(team.statsAfterChanges) === JSON.stringify(team.statsAfterTask),
		`前：${JSON.stringify(shortStats(team.statsAfterTask))} 后：${JSON.stringify(shortStats(team.statsAfterChanges))}`,
	);
	check(
		"R9 小组版 /changes 前后 [P4] 模型请求日志次数不变",
		team.p4AfterChanges === team.p4AfterTask,
		`${team.p4AfterTask} -> ${team.p4AfterChanges}`,
	);
	console.log("");
	console.log("== 汇总 ==");
	console.log(`通过 ${pass}，失败 ${fail}，共 ${pass + fail} 项检查`);
	if (fail > 0) {
		console.log(`失败项：${failures.join("；")}`);
		process.exitCode = 1;
	}
} finally {
	try {
		fs.rmSync(workDir, { recursive: true, force: true });
	} catch {}
}
