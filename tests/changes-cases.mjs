// Zero-dependency verification cases for the /changes extension.
// Run from the repository root with Node.js 22.19+:
//   node tests/changes-cases.mjs
// If the installed Node.js requires the explicit flag, run:
//   node --experimental-strip-types tests/changes-cases.mjs

import assert from "node:assert/strict";
import path from "node:path";

const extensionUrl = new URL("../.pi/extensions/changes.ts", import.meta.url);
const { summarizeChanges, formatChangesSummary } = await import(extensionUrl.href);

const cwd = path.resolve("changes-cases-fixture", "project");
const emptyText = "本会话还没有通过 edit/write 修改过文件。";

let callSequence = 0;

function editCall(filePath, overrides = {}) {
	const id = overrides.id ?? `call-${++callSequence}`;
	return {
		type: "message",
		message: {
			role: "assistant",
			content: [
				{
					type: "toolCall",
					id,
					name: overrides.name ?? "edit",
					args: { path: filePath },
				},
			],
		},
	};
}

function toolResult(toolCallId, isError, name = "edit") {
	return {
		type: "message",
		message: { role: "toolResult", toolCallId, toolName: name, isError },
	};
}

function assertSummary(entries, expected, expectedText) {
	const actual = summarizeChanges(entries, cwd);
	assert.deepEqual(actual, expected);
	if (expectedText !== undefined) {
		assert.equal(formatChangesSummary(actual), expectedText);
	}
}

const cases = [];

function test(name, run) {
	cases.push({ name, run });
}

test("a. 空分支显示空状态提示", () => {
	assertSummary([], [], emptyText);
	assert.equal(formatChangesSummary([]), emptyText);
});

test("b. 仅 read 调用显示空状态提示", () => {
	const entries = [
		editCall("readme.txt", { id: "read-1", name: "read" }),
		toolResult("read-1", false, "read"),
	];
	assertSummary(entries, [], emptyText);
});

test("c. 单次成功 edit 输出严格文案", () => {
	const expected = [{ path: "notes.txt", count: 1 }];
	const expectedText = "本会话修改的文件（1 个）\nnotes.txt — 1 次";
	assertSummary(
		[editCall("notes.txt", { id: "edit-1" }), toolResult("edit-1", false)],
		expected,
		expectedText,
	);
	assert.equal(
		formatChangesSummary(expected),
		"本会话修改的文件（1 个）\nnotes.txt — 1 次",
	);
});

test("d. 两次 edit、失败 edit、write 与 read 混合统计", () => {
	const entries = [
		editCall("notes.txt", { id: "notes-1" }),
		toolResult("notes-1", false),
		editCall("notes.txt", { id: "notes-2" }),
		toolResult("notes-2", false),
		editCall("todo.md", { id: "todo-failed" }),
		toolResult("todo-failed", true),
		editCall("summary.md", { id: "summary-written", name: "write" }),
		toolResult("summary-written", false, "write"),
		editCall("readme.txt", { id: "read-only", name: "read" }),
		toolResult("read-only", false, "read"),
	];
	assertSummary(
		entries,
		[
			{ path: "notes.txt", count: 2 },
			{ path: "summary.md", count: 1 },
		],
		"本会话修改的文件（2 个）\nnotes.txt — 2 次\nsummary.md — 1 次",
	);
});

test("e. 同文件一次失败一次成功只计一次", () => {
	const entries = [
		editCall("notes.txt", { id: "failed-call" }),
		editCall("notes.txt", { id: "successful-call" }),
		toolResult("failed-call", true),
		toolResult("successful-call", false),
	];
	assertSummary(entries, [{ path: "notes.txt", count: 1 }]);
});

test("f. 路径归一化：相对、绝对、反斜杠与工作目录之外", () => {
	const insideAbsolute = path.resolve(cwd, "notes.txt");
	const outsideAbsolute = path.resolve(cwd, "../outside.txt").replace(/\\/g, "/");
	const cases = [
		["./notes.txt", "notes.txt"],
		["./sub/a.txt", "sub/a.txt"],
		[insideAbsolute, "notes.txt"],
		["sub\\a.txt", "sub/a.txt"],
		["../outside.txt", outsideAbsolute],
	];
	for (const [inputPath, expectedPath] of cases) {
		assertSummary(
			[
				editCall(inputPath, { id: "path-call" }),
				toolResult("path-call", false),
			],
			[{ path: expectedPath, count: 1 }],
		);
		assert.ok(!expectedPath.includes("\\"), `${inputPath} should use forward slashes`);
	}
	assert.ok(path.isAbsolute(outsideAbsolute.replace(/\//g, path.sep)));
});

test("g. 输出顺序按文件首次修改顺序确定", () => {
	const entries = [
		editCall("summary.md", { id: "write-first", name: "write" }),
		editCall("notes.txt", { id: "edit-second" }),
		editCall("summary.md", { id: "write-third", name: "write" }),
		toolResult("write-first", false, "write"),
		toolResult("edit-second", false),
		toolResult("write-third", false, "write"),
	];
	assertSummary(
		entries,
		[
			{ path: "summary.md", count: 2 },
			{ path: "notes.txt", count: 1 },
		],
		"本会话修改的文件（2 个）\nsummary.md — 2 次\nnotes.txt — 1 次",
	);
});

test("h. 畸形数据不抛异常且不产生伪统计", () => {
	const malformed = [
		null,
		undefined,
		0,
		"message",
		[],
		{},
		{ type: "custom", message: { role: "assistant", content: "not-an-array" } },
		{ type: "message" },
		{ type: "message", message: null },
		{ type: "message", message: { role: "assistant" } },
		{ type: "message", message: { role: "assistant", content: "not-an-array" } },
		{ type: "message", message: { role: "assistant", content: [null, "x", 1, {}, { type: "toolCall" }] } },
		{ type: "message", message: { role: "assistant", content: [{ type: "toolCall", id: "bad-name", name: "read", args: { path: "x" } }] } },
		{ type: "message", message: { role: "assistant", content: [{ type: "toolCall", id: "no-args", name: "edit" }] } },
		{ type: "message", message: { role: "assistant", content: [{ type: "toolCall", id: "args-null", name: "edit", args: null }] } },
		{ type: "message", message: { role: "assistant", content: [{ type: "toolCall", id: "args-string", name: "write", args: "x" }] } },
		{ type: "message", message: { role: "assistant", content: [{ type: "toolCall", id: "args-array", name: "edit", args: [] }] } },
		{ type: "message", message: { role: "assistant", content: [{ type: "toolCall", id: "path-number", name: "edit", args: { path: 1 } }] } },
		{ type: "message", message: { role: "assistant", content: [{ type: "toolCall", id: "path-null", name: "write", args: { path: null } }] } },
		{ type: "message", message: { role: "assistant", content: [{ type: "toolCall", id: "path-empty", name: "edit", args: { path: "" } }] } },
		{ type: "message", message: { role: "assistant", content: [{ type: "toolCall", id: "path-spaces", name: "edit", args: { path: "   " } }] } },
		{ type: "message", message: { role: "toolResult", isError: true, toolCallId: null } },
		{ type: "message", message: { role: "toolResult", isError: false, toolCallId: "only-a-result" } },
	];
	assert.doesNotThrow(() => summarizeChanges(malformed, cwd));
	assertSummary(malformed, [], emptyText);

	const withValid = [...malformed, editCall("valid.txt", { id: "valid-id" }), toolResult("valid-id", false)];
	assertSummary(withValid, [{ path: "valid.txt", count: 1 }]);
});

test("i. 真实会话的 arguments 字段与 args 契约均可用", () => {
	const entries = [
		{
			type: "message",
			message: {
				role: "assistant",
				content: [
					{
						type: "toolCall",
						id: "runtime-shape",
						name: "edit",
						arguments: { path: "./notes.txt" },
					},
				],
			},
		},
		toolResult("runtime-shape", false),
	];
	assertSummary(entries, [{ path: "notes.txt", count: 1 }]);
});

test("j. 不同路径写法指向同一文件时合并计数", () => {
	const entries = [
		editCall("./notes.txt", { id: "alias-1" }),
		editCall(path.resolve(cwd, "sub", "..", "notes.txt"), { id: "alias-2" }),
		editCall("sub/../notes.txt", { id: "alias-3" }),
		toolResult("alias-1", false),
		toolResult("alias-2", false),
		toolResult("alias-3", false),
	];
	assertSummary(entries, [{ path: "notes.txt", count: 3 }]);
});

let passed = 0;
let failed = 0;
for (const { name, run } of cases) {
	try {
		await run();
		passed++;
		console.log(`PASS ${name}`);
	} catch (error) {
		failed++;
		console.log(`FAIL ${name}`);
		console.error(error);
		process.exitCode = 1;
	}
}
console.log(`通过 ${passed}，失败 ${failed}，共 ${cases.length} 个用例`);
