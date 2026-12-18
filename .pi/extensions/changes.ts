import * as path from "node:path";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

export interface ChangedFile {
	path: string;
	count: number;
}

type UnknownRecord = Record<string, unknown>;

function isRecord(value: unknown): value is UnknownRecord {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function toDisplayPath(rawPath: string, cwd: string): string {
	const absolute = path.resolve(cwd, rawPath);
	const relative = path.relative(cwd, absolute);
	if (relative === "" || relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
		return absolute.replace(/\\/g, "/");
	}
	return relative.replace(/\\/g, "/");
}

function getToolCallArgs(block: UnknownRecord): UnknownRecord | undefined {
	if (isRecord(block.arguments)) return block.arguments;
	if (isRecord(block.args)) return block.args;
	return undefined;
}

/**
 * 统计当前会话分支中成功执行的 edit/write 调用，按文件首次出现顺序返回修改次数。
 * entries 为 sessionManager.getBranch() 返回的条目数组；cwd 为会话工作目录。
 */
export function summarizeChanges(entries: unknown[], cwd: string): ChangedFile[] {
	const failedCallIds = new Set<string>();
	for (const entry of entries) {
		if (!isRecord(entry) || entry.type !== "message") continue;
		const message = entry.message;
		if (!isRecord(message) || message.role !== "toolResult" || message.isError !== true) continue;
		if (typeof message.toolCallId === "string") failedCallIds.add(message.toolCallId);
	}

	const counts = new Map<string, number>();
	for (const entry of entries) {
		if (!isRecord(entry) || entry.type !== "message") continue;
		const message = entry.message;
		if (!isRecord(message) || message.role !== "assistant" || !Array.isArray(message.content)) continue;
		for (const block of message.content) {
			if (!isRecord(block) || block.type !== "toolCall") continue;
			if (block.name !== "edit" && block.name !== "write") continue;
			if (typeof block.id !== "string" || failedCallIds.has(block.id)) continue;
			const args = getToolCallArgs(block);
			if (!args || typeof args.path !== "string" || args.path.trim() === "") continue;
			const displayPath = toDisplayPath(args.path, cwd);
			counts.set(displayPath, (counts.get(displayPath) ?? 0) + 1);
		}
	}

	return Array.from(counts, ([filePath, count]) => ({ path: filePath, count }));
}

/** 将统计结果格式化为 /changes 命令的展示文本。 */
export function formatChangesSummary(files: ChangedFile[]): string {
	if (files.length === 0) {
		return "本会话还没有通过 edit/write 修改过文件。";
	}
	const lines = [`本会话修改的文件（${files.length} 个）`];
	for (const file of files) {
		lines.push(`${file.path} — ${file.count} 次`);
	}
	return lines.join("\n");
}

export default function (pi: ExtensionAPI) {
	pi.registerCommand("changes", {
		description: "汇总当前会话通过 edit/write 修改过的文件",
		handler: async (_args, ctx) => {
			const files = summarizeChanges(ctx.sessionManager.getBranch(), ctx.sessionManager.getCwd());
			ctx.ui.notify(formatChangesSummary(files), "info");
		},
	});
}
