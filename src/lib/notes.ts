import { getCollection, type CollectionEntry } from 'astro:content';

export interface NoteItem {
	id: string;
	slug: string;
	title: string;
	rawTitle: string;
	category?: string;
	description?: string;
	date: Date;
	dateStr: string;
	year: number;
	entry: CollectionEntry<'notes'>;
}

const DATE_FIELDS = ['date', 'mp_publish_date', 'created', 'updated'] as const;

const SHANGHAI_FORMATTER = new Intl.DateTimeFormat('en-CA', {
	timeZone: 'Asia/Shanghai',
	year: 'numeric',
	month: '2-digit',
	day: '2-digit',
});

export function fnv1a6(input: string): string {
	const bytes = new TextEncoder().encode(input.normalize('NFC'));
	let hash = 0x811c9dc5;
	for (const byte of bytes) {
		hash ^= byte;
		hash = Math.imul(hash, 0x01000193);
	}
	return (hash >>> 0).toString(36).padStart(6, '0').slice(-6);
}

function formatShanghaiDate(date: Date): { dateStr: string; yyyymmdd: string; year: number } {
	const parts = SHANGHAI_FORMATTER.formatToParts(date);
	const y = parts.find((p) => p.type === 'year')?.value;
	const m = parts.find((p) => p.type === 'month')?.value;
	const d = parts.find((p) => p.type === 'day')?.value;
	if (!y || !m || !d) {
		throw new Error(`Failed to format date in UTC+8: ${date.toISOString()}`);
	}
	return {
		dateStr: `${y}-${m}-${d}`,
		yyyymmdd: `${y}${m}${d}`,
		year: Number(y),
	};
}

function parseDateValue(
	value: unknown,
	field: string,
	entryId: string,
): { date: Date; dateStr: string; yyyymmdd: string; year: number } {
	if (value instanceof Date) {
		if (Number.isNaN(value.getTime())) {
			throw new Error(`Invalid Date in "${field}" for note "${entryId}"`);
		}
		return { date: value, ...formatShanghaiDate(value) };
	}

	if (typeof value !== 'string') {
		throw new Error(
			`Unsupported date value type (${typeof value}) in "${field}" for note "${entryId}"`,
		);
	}

	const trimmed = value.trim();
	const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
	if (dateOnlyMatch) {
		const [, yStr, mStr, dStr] = dateOnlyMatch;
		const y = Number(yStr);
		const m = Number(mStr);
		const d = Number(dStr);
		const check = new Date(Date.UTC(y, m - 1, d));
		if (
			check.getUTCFullYear() !== y ||
			check.getUTCMonth() !== m - 1 ||
			check.getUTCDate() !== d
		) {
			throw new Error(`Invalid calendar date "${trimmed}" in "${field}" for note "${entryId}"`);
		}
		const date = new Date(`${yStr}-${mStr}-${dStr}T00:00:00+08:00`);
		return {
			date,
			dateStr: `${yStr}-${mStr}-${dStr}`,
			yyyymmdd: `${yStr}${mStr}${dStr}`,
			year: y,
		};
	}

	const dateTimeMatch =
		/^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?)(Z|[+-]\d{2}:?\d{2})?$/.exec(
			trimmed,
		);
	if (!dateTimeMatch) {
		throw new Error(`Unparseable date "${trimmed}" in "${field}" for note "${entryId}"`);
	}

	const [, dPart, tPart, tzPart] = dateTimeMatch;
	const isoCandidate = `${dPart}T${tPart}${tzPart ?? '+08:00'}`;
	const parsed = new Date(isoCandidate);
	if (Number.isNaN(parsed.getTime())) {
		throw new Error(`Unparseable date "${trimmed}" in "${field}" for note "${entryId}"`);
	}
	return { date: parsed, ...formatShanghaiDate(parsed) };
}

function resolveNoteDate(
	entry: CollectionEntry<'notes'>,
): { date: Date; dateStr: string; yyyymmdd: string; year: number } {
	const data = entry.data as Record<string, unknown>;
	for (const field of DATE_FIELDS) {
		const value = data[field];
		if (value === undefined || value === null) continue;
		return parseDateValue(value, field, entry.id);
	}
	throw new Error(
		`Missing valid date for note "${entry.id}". Provide at least one of: ${DATE_FIELDS.join(', ')}.`,
	);
}

function resolveTitleAndCategory(entry: CollectionEntry<'notes'>, basenameWithoutExt: string): {
	rawTitle: string;
	title: string;
	category?: string;
} {
	const rawTitle =
		typeof entry.data.title === 'string' && entry.data.title.trim().length > 0
			? entry.data.title.trim()
			: basenameWithoutExt.normalize('NFC').trim();

	const sepIndex = rawTitle.indexOf('｜');
	if (sepIndex >= 0) {
		const category = rawTitle.slice(0, sepIndex).trim() || undefined;
		const title = rawTitle.slice(sepIndex + 1).trim();
		if (!title) {
			throw new Error(`Empty display title after "｜" for note "${entry.id}"`);
		}
		return { rawTitle, title, category };
	}

	return { rawTitle, title: rawTitle };
}

function resolveSlug(
	entry: CollectionEntry<'notes'>,
	yyyymmdd: string,
	basenameWithoutExt: string,
): string {
	if (entry.data.slug !== undefined) {
		const candidate = entry.data.slug.trim();
		if (candidate.length > 0) {
			if (candidate === '.' || candidate.includes('..') || !/^[a-zA-Z0-9._-]+$/.test(candidate)) {
				throw new Error(
					`Invalid frontmatter slug "${candidate}" for note "${entry.id}": only letters, digits, ".", "_", and "-" are allowed (no "..", "?", "#", "/", or spaces).`,
				);
			}
			return candidate;
		}
	}
	return `${yyyymmdd}-${fnv1a6(basenameWithoutExt)}`;
}

export async function getAllNotes(): Promise<NoteItem[]> {
	const entries = await getCollection('notes');
	const seenIds = new Set<string>();
	const seenSlugs = new Map<string, string>();
	const items: NoteItem[] = [];

	for (const entry of entries) {
		if (seenIds.has(entry.id)) {
			throw new Error(`Duplicate note entry.id detected: "${entry.id}"`);
		}
		seenIds.add(entry.id);

		const basenameWithoutExt = entry.id.split('/').pop() ?? entry.id;
		const { date, dateStr, yyyymmdd, year } = resolveNoteDate(entry);
		const { rawTitle, title, category } = resolveTitleAndCategory(entry, basenameWithoutExt);
		const slug = resolveSlug(entry, yyyymmdd, basenameWithoutExt);

		const prevId = seenSlugs.get(slug);
		if (prevId !== undefined) {
			throw new Error(
				`Duplicate note slug "${slug}" collision between "${prevId}" and "${entry.id}"`,
			);
		}
		seenSlugs.set(slug, entry.id);

		const description =
			typeof entry.data.description === 'string' && entry.data.description.trim().length > 0
				? entry.data.description.trim()
				: undefined;

		items.push({
			id: entry.id,
			slug,
			title,
			rawTitle,
			category,
			description,
			date,
			dateStr,
			year,
			entry,
		});
	}

	return items.sort((a, b) => {
		const diff = b.date.getTime() - a.date.getTime();
		if (diff !== 0) return diff;
		return b.slug.localeCompare(a.slug);
	});
}

export function groupNotesByYear(notes: NoteItem[]): Array<{ year: number; notes: NoteItem[] }> {
	const groups = new Map<number, NoteItem[]>();
	for (const note of notes) {
		const existing = groups.get(note.year);
		if (existing) {
			existing.push(note);
		} else {
			groups.set(note.year, [note]);
		}
	}
	return Array.from(groups.entries())
		.sort(([a], [b]) => b - a)
		.map(([year, groupNotes]) => ({ year, notes: groupNotes }));
}

export function getNoteCategories(notes: NoteItem[]): string[] {
	const categories = new Set<string>();
	for (const note of notes) {
		if (note.category) categories.add(note.category);
	}
	return Array.from(categories).sort((a, b) => a.localeCompare(b, 'zh-CN'));
}
