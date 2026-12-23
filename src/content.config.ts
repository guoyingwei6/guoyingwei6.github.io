import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const notes = defineCollection({
	loader: glob({
		pattern: '**/*.md',
		base: './src/content/notes',
		generateId: ({ entry }) => entry.replace(/\.md$/i, ''),
	}),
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
