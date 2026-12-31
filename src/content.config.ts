import fs from 'node:fs';
import path from 'node:path';
import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const FRONTMATTER_READ_BYTES = 8192;

function readFrontmatterSlice(filePath: string): string {
	const fd = fs.openSync(filePath, 'r');
	try {
		const buf = Buffer.allocUnsafe(FRONTMATTER_READ_BYTES);
		const bytesRead = fs.readSync(fd, buf, 0, FRONTMATTER_READ_BYTES, 0);
		return buf.toString('utf8', 0, bytesRead);
	} finally {
		fs.closeSync(fd);
	}
}

function computeNotesManifestStamp(dir, rootDir = dir, items = []) {
	if (!fs.existsSync(dir)) return '';
	for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
		const full = path.join(dir, ent.name);
		if (ent.isDirectory()) computeNotesManifestStamp(full, rootDir, items);
		else if (ent.isFile() && /\.md$/i.test(ent.name)) {
			const rel = path.relative(rootDir, full).split(path.sep).join('/');
			const raw = readFrontmatterSlice(full);
			const fm = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(raw)?.[1] ?? '';
			items.push(`${rel}:${fm}`);
		}
	}
	return items.sort().join('\n---\n');
}

const LOCAL_IMAGE_EXT_RE = /\.(?:png|jpg|jpeg|webp|avif|gif|svg|tiff)$/i;

function computeImagesManifestStamp(dir: string, label: string, rootDir = dir, items: string[] = []): string {
	if (!fs.existsSync(dir)) return '';
	for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
		const full = path.join(dir, ent.name);
		if (ent.isDirectory()) computeImagesManifestStamp(full, label, rootDir, items);
		else if (ent.isFile() && LOCAL_IMAGE_EXT_RE.test(ent.name)) {
			const rel = path.relative(rootDir, full).split(path.sep).join('/');
			const stat = fs.statSync(full);
			items.push(`${label}:${rel}:${stat.size}:${stat.mtimeMs}`);
		}
	}
	return items.sort().join('\n');
}

const baseNotesLoader = glob({
	pattern: '**/*.md',
	base: './src/content/notes',
	generateId: ({ entry }) => entry.replace(/\.md$/i, ''),
});

const notes = defineCollection({
	loader: {
		name: 'notes-with-wikilink-manifest',
		load: (ctx) => {
			const stamp = [
				computeNotesManifestStamp('./src/content/notes'),
				computeImagesManifestStamp('./src/content/notes', 'notes'),
				computeImagesManifestStamp('./src/assets', 'assets'),
			].join('\n===\n');
			return baseNotesLoader.load({
				...ctx,
				generateDigest: (val) => ctx.generateDigest(`v3\n${stamp}\n${String(val)}`),
			});
		},
	},
	schema: z
		.object({
			title: z.string().nullable().optional(),
			slug: z.string().nullable().optional(),
			date: z.union([z.string(), z.date()]).nullable().optional(),
			mp_publish_date: z.union([z.string(), z.date()]).nullable().optional(),
			created: z.union([z.string(), z.date()]).nullable().optional(),
			updated: z.union([z.string(), z.date()]).nullable().optional(),
			mp_status: z.string().nullable().optional(),
			site_publish: z.union([z.boolean(), z.string()]).nullable().optional(),
			description: z.string().nullable().optional(),
		})
		.passthrough(),
});

export const collections = { notes };
