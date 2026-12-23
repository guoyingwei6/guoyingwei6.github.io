import fs from 'node:fs';
import path from 'node:path';
import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

function computeNotesManifestStamp(dir, rootDir = dir, items = []) {
	if (!fs.existsSync(dir)) return '';
	for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
		const full = path.join(dir, ent.name);
		if (ent.isDirectory()) computeNotesManifestStamp(full, rootDir, items);
		else if (ent.isFile() && /\.md$/i.test(ent.name)) {
			const rel = path.relative(rootDir, full).split(path.sep).join('/');
			const raw = fs.readFileSync(full, 'utf8');
			const fm = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(raw)?.[1] ?? '';
			items.push(`${rel}:${fm}`);
		}
	}
	return items.sort().join('\n---\n');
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
			const stamp = computeNotesManifestStamp('./src/content/notes');
			return baseNotesLoader.load({
				...ctx,
				generateDigest: (val) => ctx.generateDigest(`${stamp}\n${String(val)}`),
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
