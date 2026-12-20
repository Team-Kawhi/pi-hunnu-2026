#!/usr/bin/env node
/**
 * 实践 08 离线集成验收脚本（确定性，不调用模型）。
 *
 * 用法（在仓库根目录、完成 `npm run build` 之后执行）：
 *   node tests/practice08-acceptance.mjs
 *
 * 可选环境变量：
 *   PI_CLI=<path>   指定已构建的 CLI 文件，默认 packages/coding-agent/dist/bundle/cli.js
 *
 * 脚本会用课程版 Pi 的 RPC 模式，分别在“原版（不加载扩展）”和“小组版（加载 .pi/extensions/changes.ts）”
 * 下运行固定样例会话，输出逐项 PASS/FAIL，并打印原版与小组版的实际差异。
 * 所有会话都是临时生成的固定样例；原版不发送 `/changes`，因此不会产生任何模型请求。
 */
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const cliPath = process.env.PI_CLI
	? path.resolve(process.env.PI_CLI)
	: path.join(repoRoot, "packages", "coding-agent", "dist", "bundle", "cli.js");
const extPath = path.join(repoRoot, ".pi", "extensions", "changes.ts");
const keepTemp = process.argv.includes("--keep");
const P4_MARK = "[P4] Agent 即将请求模型";

const EXPECTED = {
	empty: "本会话还没有通过 edit/write 修改过文件。",
	single: "本会话修改的文件（1 个）\nnotes.txt — 1 次",
	boundary: "本会话修改的文件（2 个）\nnotes.txt — 2 次\nsummary.md — 1 次",
	description: "汇总当前会话通过 edit/write 修改过的文件",
};

if (!fs.existsSync(cliPath)) {
	console.error(`未找到构建产物：${cliPath}\n请先在仓库根目录执行 npm install --ignore-scripts 与 npm run build。`);
	process.exit(2);
}
if (!fs.existsSync(extPath)) {
	console.error(`未找到扩展文件：${extPath}`);
	process.exit(2);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const sha256 = (file) => crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
const lineCount = (file) => fs.readFileSync(file, "utf8").split("\n").filter((line) => line.length > 0).length;
const countP4 = (text) => (text.match(/\[P4\] Agent 即将请求模型/g) ?? []).length;
const notifyTexts = (events) =>
	events
		.filter((event) => event.type === "extension_ui_request" && event.method === "notify")
		.map((event) => event.message);

function shortStats(stats) {
	return {
		userMessages: stats.userMessages,
		assistantMessages: stats.assistantMessages,
		toolCalls: stats.toolCalls,
		toolResults: stats.toolResults,
		totalMessages: stats.totalMessages,
		tokensTotal: stats.tokens?.total,
		cost: stats.cost,
	};
}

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
				reject(
					new Error(
						`等待 ${label} 超时（${timeoutMs}ms）；最近事件：${JSON.stringify(this.events.slice(-3)).slice(0, 400)}`,
					),
				);
			}, timeoutMs);
			this.waiters.push(waiter);
		});
	}

	async request(command, timeoutMs = 20000) {
		const id = `req-${++this.seq}`;
		const from = this.events.length;
		this.child.stdin.write(`${JSON.stringify({ ...command, id })}\n`);
		const response = await this.waitFor(
			(event) => event.type === "response" && event.id === id,
			from,
			timeoutMs,
			`响应 ${command.type}`,
		);
		return response;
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

	p4Count() {
		return countP4(this.stderr);
	}

	async prompt(message, { settle = true, settleTimeoutMs = 240000 } = {}) {
		const from = this.events.length;
		const response = await this.request({ type: "prompt", message }, 30000);
		if (!response.success) throw new Error(`prompt 失败：${JSON.stringify(response.error)}`);
		const disposition = response.data?.disposition ?? null;
		if (settle && disposition === "started") {
			await this.waitFor((event) => event.type === "agent_settled", from, settleTimeoutMs, "agent_settled");
		}
		await sleep(150);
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

// ---------- 固定样例会话 ----------
function createSessionFile(filePath, cwd, sessionId, buildMessages) {
	const timestamp = "2026-12-20T02:00:00.000Z";
	const ts = Date.parse(timestamp);
	const base = {
		api: "openai-completions",
		provider: "openai",
		model: "test-model",
		usage: {
			input: 0,
			output: 0,
			cacheRead: 0,
			cacheWrite: 0,
			totalTokens: 0,
			cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
		},
		timestamp: ts,
	};
	const lines = [{ type: "session", version: 3, id: sessionId, timestamp, cwd }];
	let parentId = null;
	let seq = 0;
	const push = (message) => {
		const id = `e${++seq}`;
		lines.push({ type: "message", id, parentId, timestamp, message });
		parentId = id;
	};
	const helpers = {
		base,
		ts,
		user: (text) => push({ role: "user", content: [{ type: "text", text }], timestamp: ts }),
		assistantText: (text) =>
			push({ role: "assistant", content: [{ type: "text", text }], ...base, stopReason: "stop" }),
		assistantToolCall: (id, name, args) =>
			push({
				role: "assistant",
				content: [{ type: "toolCall", id, name, arguments: args }],
				...base,
				stopReason: "toolUse",
			}),
		toolResult: (toolCallId, toolName, isError = false, text = "ok") =>
			push({
				role: "toolResult",
				toolCallId,
				toolName,
				content: [{ type: "text", text }],
				isError,
				timestamp: ts,
			}),
	};
	buildMessages(helpers);
	fs.writeFileSync(filePath, `${lines.map((line) => JSON.stringify(line)).join("\n")}\n`);
}

function buildSampleSession(filePath, cwd) {
	// 1 条用户消息、1 次 read、1 次 edit：与需求文档的固定样例结构一致。
	createSessionFile(filePath, cwd, "11111111-1111-4111-8111-111111111111", ({ user, assistantToolCall, toolResult, assistantText }) => {
		user("请把 notes.txt 中 milk 标记为已完成");
		assistantToolCall("call_read_1", "read", { path: "notes.txt" });
		toolResult("call_read_1", "read", false, "shopping list\n- [ ] milk\n- [ ] eggs");
		assistantToolCall("call_edit_1", "edit", {
			path: "notes.txt",
			edits: [{ oldText: "- [ ] milk", newText: "- [x] milk" }],
		});
		toolResult("call_edit_1", "edit", false, "ok");
		assistantText("已完成，notes.txt 中 milk 一项已标记为完成。");
	});
}

function buildBoundarySession(filePath, cwd) {
	// 成功 edit notes.txt 两次（第二种写法 ./notes.txt）、失败 edit todo.md、write summary.md、只读 readme.txt。
	createSessionFile(filePath, cwd, "22222222-2222-4222-8222-222222222222", ({ user, assistantToolCall, toolResult, assistantText }) => {
		user("边界会话：两条成功编辑、一条失败编辑、一次新建、一次只读");
		assistantToolCall("b_edit_1", "edit", { path: "notes.txt", edits: [{ oldText: "- [ ] milk", newText: "- [x] milk" }] });
		toolResult("b_edit_1", "edit");
		assistantToolCall("b_edit_2", "edit", { path: "./notes.txt", edits: [{ oldText: "- [ ] eggs", newText: "- [x] eggs" }] });
		toolResult("b_edit_2", "edit");
		assistantToolCall("b_edit_3", "edit", { path: "todo.md", edits: [{ oldText: "NOT FOUND", newText: "unused" }] });
		toolResult("b_edit_3", "edit", true, "oldText not found in file");
		assistantToolCall("b_write_1", "write", { path: "summary.md", content: "# Session summary\n\n- verified changes\n" });
		toolResult("b_write_1", "write");
		assistantToolCall("b_read_1", "read", { path: "readme.txt" });
		toolResult("b_read_1", "read", false, "read-only reference");
		assistantText("边界会话完成。");
	});
}

// ---------- 主流程 ----------
const workDir = fs.mkdtempSync(path.join(os.tmpdir(), "pi-p8-acceptance-"));
const demoDir = path.join(workDir, "demo");
const fixtureDir = path.join(workDir, "fixtures");
fs.mkdirSync(demoDir, { recursive: true });
fs.mkdirSync(fixtureDir, { recursive: true });
fs.writeFileSync(path.join(demoDir, "notes.txt"), "shopping list\n- [ ] milk\n- [ ] eggs\n");
fs.writeFileSync(path.join(demoDir, "readme.txt"), "read-only reference\nDo not edit this file.\n");
fs.writeFileSync(path.join(demoDir, "todo.md"), "todo list\n- [ ] wash dishes\n- [ ] call mom\n");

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

function copyFixture(source, name) {
	const dest = path.join(fixtureDir, name);
	fs.copyFileSync(source, dest);
	return dest;
}

const sampleFixture = path.join(fixtureDir, "sample.jsonl");
const boundaryFixture = path.join(fixtureDir, "boundary.jsonl");
buildSampleSession(sampleFixture, demoDir);
buildBoundarySession(boundaryFixture, demoDir);

console.log("== 实践 08 离线验收（不调用模型） ==");
console.log(`仓库：${repoRoot}`);
console.log(`CLI：${cliPath}`);
console.log(`扩展：${extPath}`);
console.log(`环境：Node ${process.version} / ${process.platform} ${process.arch}`);
console.log("");

try {
	// A. 命令列表对比
	console.log("-- A. 命令注册对比 --");
	const baseSession = copyFixture(sampleFixture, "A-baseline.jsonl");
	const baseClient = new RpcClient(["--session", baseSession], demoDir);
	await sleep(600);
	const baseCommands = await baseClient.commands();
	const baseStats = await baseClient.stats();
	const baseStatsText = JSON.stringify(baseStats);
	await baseClient.close();
	check("A1 原版命令列表中没有 changes 命令", !baseCommands.some((command) => command.name === "changes"));
	check(
		"A2 原版 /session 统计只有工具调用总数，不含任何文件路径",
		baseStats.toolCalls === 2 && baseStats.toolResults === 2 && !baseStatsText.includes("notes.txt"),
		baseStatsText,
	);

	const teamProbe = new RpcClient(["--no-session", "-e", extPath], demoDir);
	const teamCommands = await teamProbe.commands();
	await teamProbe.close();
	const changesCommand = teamCommands.find((command) => command.name === "changes");
	check("A3 小组版命令列表包含 changes", Boolean(changesCommand));
	check("A4 changes 来源为 extension", changesCommand?.source === "extension", JSON.stringify(changesCommand));
	check(
		"A5 changes 描述与实现一致",
		changesCommand?.description === EXPECTED.description,
		JSON.stringify(changesCommand),
	);
	console.log(`     原版命令：${JSON.stringify(baseCommands.map((command) => command.name))}`);
	console.log(`     小组版命令：${JSON.stringify(teamCommands.map((command) => `${command.name} [${command.source}]`))}`);
	console.log(`     原版 /session 统计：${JSON.stringify(shortStats(baseStats))}`);
	console.log("");

	// B. 正常使用：固定样例会话（read + edit）
	console.log("-- B. 正常使用（固定样例会话：1 次 read + 1 次 edit） --");
	const teamNormalFile = copyFixture(sampleFixture, "B-team-normal.jsonl");
	const teamNormal = new RpcClient(["--session", teamNormalFile, "-e", extPath], demoDir);
	await sleep(600);
	const normalBeforeStats = await teamNormal.stats();
	const normalBeforeHash = sha256(teamNormalFile);
	const normalBeforeLines = lineCount(teamNormalFile);
	const normalBeforeP4 = teamNormal.p4Count();
	const normalPrompt = await teamNormal.prompt("/changes");
	const normalNotifies = notifyTexts(normalPrompt.events);
	const normalAfterStats = await teamNormal.stats();
	const normalAfterHash = sha256(teamNormalFile);
	const normalAfterLines = lineCount(teamNormalFile);
	await teamNormal.close();

	check("B1 小组版 /changes 输出标题与文件计数", normalNotifies[0] === EXPECTED.single, JSON.stringify(normalNotifies));
	const normalNotifyEvents = normalPrompt.events.filter(
		(event) => event.type === "extension_ui_request" && event.method === "notify",
	);
	check(
		"B2 只输出一条通知且级别为 info",
		normalNotifyEvents.length === 1 && normalNotifyEvents[0].notifyType === "info",
		JSON.stringify(normalNotifyEvents.map((event) => event.notifyType)),
	);
	check("B3 prompt 的 disposition 为 handled", normalPrompt.disposition === "handled", String(normalPrompt.disposition));
	check(
		"B4 /changes 期间没有 agent_start / agent_end / agent_settled",
		!normalPrompt.events.some((event) => ["agent_start", "agent_end", "agent_settled"].includes(event.type)),
		JSON.stringify(normalPrompt.events.map((event) => event.type)),
	);
	check(
		"B5 /changes 前后 get_session_stats 完全一致",
		JSON.stringify(normalAfterStats) === JSON.stringify(normalBeforeStats),
		`前：${JSON.stringify(shortStats(normalBeforeStats))} 后：${JSON.stringify(shortStats(normalAfterStats))}`,
	);
	check(
		"B6 /changes 未新增 [P4] 模型请求日志",
		normalAfterStats && normalBeforeP4 === 0 && teamNormal.p4Count() === normalBeforeP4,
		`前：${normalBeforeP4} 后：${teamNormal.p4Count()}`,
	);
	check(
		"B7 /changes 前后会话 JSONL 条目数与 SHA-256 不变",
		normalBeforeHash === normalAfterHash && normalBeforeLines === normalAfterLines,
		`前：${normalBeforeLines} 行 ${normalBeforeHash.slice(0, 12)} 后：${normalAfterLines} 行 ${normalAfterHash.slice(0, 12)}`,
	);
	console.log(`     原版可看到的信息：${JSON.stringify(shortStats(baseStats))}（无文件名）`);
	console.log(`     小组版 /changes 实际输出：${JSON.stringify(normalNotifies[0])}`);
	console.log(`     小组版 /session 统计前后：${JSON.stringify(shortStats(normalBeforeStats))} -> ${JSON.stringify(shortStats(normalAfterStats))}`);
	console.log("");

	// C1. 边界：空白会话
	console.log("-- C. 边界情况 --");
	const emptyClient = new RpcClient(["--no-session", "-e", extPath], demoDir);
	const emptyBefore = await emptyClient.stats();
	const emptyPrompt = await emptyClient.prompt("/changes");
	const emptyNotifies = notifyTexts(emptyPrompt.events);
	const emptyAfter = await emptyClient.stats();
	const emptyP4 = emptyClient.p4Count();
	await emptyClient.close();
	check("C1 空白会话输出空状态提示", emptyNotifies[0] === EXPECTED.empty, JSON.stringify(emptyNotifies));
	check("C2 空白会话 disposition 为 handled", emptyPrompt.disposition === "handled", String(emptyPrompt.disposition));
	check(
		"C3 空白会话前后统计为全零且一致",
		JSON.stringify(emptyAfter) === JSON.stringify(emptyBefore) &&
			emptyAfter.totalMessages === 0 &&
			emptyAfter.toolCalls === 0 &&
			(emptyAfter.tokens?.total ?? 0) === 0,
		JSON.stringify(shortStats(emptyAfter)),
	);
	check(
		"C4 空白会话 /changes 未触发 agent_start 与模型日志",
		!emptyPrompt.events.some((event) => event.type === "agent_start") && emptyP4 === 0,
		`P4=${emptyP4}`,
	);
	console.log(`     空白会话实际输出：${JSON.stringify(emptyNotifies[0])}`);

	// C2. 边界：失败 edit / 只读 / 同文件两种写法 / write 新建
	const boundaryFile = copyFixture(boundaryFixture, "C-team-boundary.jsonl");
	const boundaryClient = new RpcClient(["--session", boundaryFile, "-e", extPath], demoDir);
	await sleep(600);
	const boundaryBefore = await boundaryClient.stats();
	const boundaryBeforeHash = sha256(boundaryFile);
	const boundaryBeforeLines = lineCount(boundaryFile);
	const boundaryPrompt = await boundaryClient.prompt("/changes");
	const boundaryNotifies = notifyTexts(boundaryPrompt.events);
	const boundaryAfter = await boundaryClient.stats();
	const boundaryAfterHash = sha256(boundaryFile);
	await boundaryClient.close();
	const boundaryText = boundaryNotifies[0] ?? "";
	check("C5 边界会话输出两个文件及次数", boundaryText === EXPECTED.boundary, JSON.stringify(boundaryNotifies));
	check("C6 失败的 edit（todo.md）不计入", !boundaryText.includes("todo.md"), boundaryText);
	check("C7 只读的 readme.txt 不计入", !boundaryText.includes("readme.txt"), boundaryText);
	check("C8 边界会话 disposition 为 handled", boundaryPrompt.disposition === "handled", String(boundaryPrompt.disposition));
	check(
		"C9 边界会话统计与 JSONL 未被 /changes 改变",
		JSON.stringify(boundaryAfter) === JSON.stringify(boundaryBefore) &&
			sha256(boundaryFile) === boundaryBeforeHash &&
			lineCount(boundaryFile) === boundaryBeforeLines,
		JSON.stringify(shortStats(boundaryBefore)),
	);
	console.log(`     边界会话实际输出：${JSON.stringify(boundaryText)}`);
	console.log(`     边界会话 /session 统计：${JSON.stringify(shortStats(boundaryBefore))}`);
	console.log("");

	// D. 回归：/session 统计、会话文件、/export
	console.log("-- D. 回归验证（/session、会话文件、/export） --");
	const regressionFile = copyFixture(sampleFixture, "D-team-regression.jsonl");
	const regressionClient = new RpcClient(["--session", regressionFile, "-e", extPath], demoDir);
	await sleep(600);
	const regressionBefore = await regressionClient.stats();
	const regressionBeforeHash = sha256(regressionFile);
	const regressionBeforeLines = lineCount(regressionFile);
	const regressionPrompt = await regressionClient.prompt("/changes");
	const regressionAfter = await regressionClient.stats();
	const regressionAfterHash = sha256(regressionFile);
	const exportPath = path.join(workDir, "exported-session.html");
	const exportResponse = await regressionClient.request({ type: "export_html", outputPath: exportPath }, 30000);
	await regressionClient.close();
	check("D1 /changes 前后 /session 统计完全一致", JSON.stringify(regressionAfter) === JSON.stringify(regressionBefore));
	check(
		"D2 /changes 前后会话 JSONL 条目数与 SHA-256 不变",
		regressionAfterHash === regressionBeforeHash && regressionBeforeLines === lineCount(regressionFile),
		`${regressionBeforeLines} 行 ${regressionBeforeHash.slice(0, 12)} -> ${lineCount(regressionFile)} 行 ${regressionAfterHash.slice(0, 12)}`,
	);
	const exportedHtml = fs.existsSync(exportPath) ? fs.readFileSync(exportPath, "utf8") : "";
	const sessionDataMatch = exportedHtml.match(/<script[^>]*id=["']session-data["'][^>]*>([\s\S]*?)<\/script>/i);
	let decodedSessionData = "";
	try {
		decodedSessionData = sessionDataMatch ? Buffer.from(sessionDataMatch[1].trim(), "base64").toString("utf8") : "";
	} catch {}
	check(
		"D3 /export（export_html）成功生成导出文件",
		exportResponse.success === true && fs.existsSync(exportPath) && fs.statSync(exportPath).size > 0,
		JSON.stringify(exportResponse).slice(0, 300),
	);
	check(
		"D4 导出文件内嵌会话数据包含原消息（notes.txt 与 milk）",
		decodedSessionData.includes("notes.txt") && decodedSessionData.includes("milk"),
		`HTML ${exportedHtml.length} 字符，解码后会话数据 ${decodedSessionData.length} 字符`,
	);
	check("D5 导出前 /changes 本身正常输出", notifyTexts(regressionPrompt.events)[0] === EXPECTED.single);
	console.log(`     导出文件：${exportPath}（${exportedHtml.length} 字符），包含 notes.txt 与 milk；测试后随临时目录删除`);
	console.log(`     回归统计：${JSON.stringify(shortStats(regressionBefore))}`);
	console.log("");
} finally {
	if (!keepTemp) {
		try {
			fs.rmSync(workDir, { recursive: true, force: true });
		} catch {}
	} else {
		console.log(`临时目录保留在：${workDir}`);
	}
}

console.log("== 汇总 ==");
console.log(`通过 ${pass}，失败 ${fail}，共 ${pass + fail} 项检查`);
if (fail > 0) {
	console.log(`失败项：${failures.join("；")}`);
	process.exitCode = 1;
}
