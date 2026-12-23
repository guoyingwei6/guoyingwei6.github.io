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
			title: z.string().optional(),
			slug: z.string().optional(),
			date: z.union([z.string(), z.date()]).optional(),
			mp_publish_date: z.union([z.string(), z.date()]).optional(),
			created: z.union([z.string(), z.date()]).optional(),
			updated: z.union([z.string(), z.date()]).optional(),
			mp_status: z.string().optional(),
			site_publish: z.union([z.boolean(), z.string()]).optional(),
			description: z.string().optional(),
		})
		.passthrough(),
});

export const collections = { notes };
