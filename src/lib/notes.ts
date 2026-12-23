import { getCollection, type CollectionEntry } from 'astro:content';

export interface NoteItem {
	id: string;
	slug: string;
	title: string;
	rawTitle: string;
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

function isValidCalendarDate(yStr: string, mStr: string, dStr: string): boolean {
	const y = Number(yStr);
	const m = Number(mStr);
	const d = Number(dStr);
	const check = new Date(Date.UTC(y, m - 1, d));
	return (
		check.getUTCFullYear() === y &&
		check.getUTCMonth() === m - 1 &&
		check.getUTCDate() === d
	);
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
		if (!isValidCalendarDate(yStr, mStr, dStr)) {
			throw new Error(`Invalid calendar date "${trimmed}" in "${field}" for note "${entryId}"`);
		}
		const date = new Date(`${yStr}-${mStr}-${dStr}T00:00:00+08:00`);
		return {
			date,
			dateStr: `${yStr}-${mStr}-${dStr}`,
			yyyymmdd: `${yStr}${mStr}${dStr}`,
			year: Number(yStr),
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
	const [yStr, mStr, dStr] = dPart.split('-');
	if (!isValidCalendarDate(yStr, mStr, dStr)) {
		throw new Error(`Invalid calendar date "${trimmed}" in "${field}" for note "${entryId}"`);
	}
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
	const errors: string[] = [];
	for (const field of DATE_FIELDS) {
		const value = data[field];
		if (value === undefined || value === null) continue;
		if (typeof value === 'string' && value.trim().length === 0) continue;
		try {
			return parseDateValue(value, field, entry.id);
		} catch (err) {
			errors.push(err instanceof Error ? err.message : String(err));
		}
	}
	const detail = errors.length > 0 ? ` Errors: ${errors.join('; ')}` : '';
	throw new Error(
		`Missing valid date for note "${entry.id}". Provide at least one valid value in: ${DATE_FIELDS.join(', ')}.${detail}`,
	);
}

function resolveTitle(entry: CollectionEntry<'notes'>, basenameWithoutExt: string): {
	rawTitle: string;
	title: string;
} {
	const rawTitle =
		typeof entry.data.title === 'string' && entry.data.title.trim().length > 0
			? entry.data.title.trim()
			: basenameWithoutExt.normalize('NFC').trim();

	const sepIndex = rawTitle.indexOf('｜');
	if (sepIndex >= 0) {
		const title = rawTitle.slice(sepIndex + 1).trim();
		if (!title) {
			throw new Error(`Empty display title after "｜" for note "${entry.id}"`);
		}
		return { rawTitle, title };
	}

	return { rawTitle, title: rawTitle };
}

function resolveSlug(
	entry: CollectionEntry<'notes'>,
	yyyymmdd: string,
	basenameWithoutExt: string,
): { slug: string; isCustom: boolean } {
	if (typeof entry.data.slug === 'string') {
		const candidate = entry.data.slug.trim();
		if (candidate.length > 0) {
			if (candidate === '.' || candidate.includes('..') || !/^[a-zA-Z0-9._-]+$/.test(candidate)) {
				throw new Error(
					`Invalid frontmatter slug "${candidate}" for note "${entry.id}": only letters, digits, ".", "_", and "-" are allowed (no "..", "?", "#", "/", or spaces).`,
				);
			}
			return { slug: candidate, isCustom: true };
		}
	}
	return { slug: `${yyyymmdd}-${fnv1a6(basenameWithoutExt)}`, isCustom: false };
}

export async function getAllNotes(): Promise<NoteItem[]> {
	const entries = await getCollection('notes');
	const sortedEntries = [...entries].sort((a, b) => a.id.localeCompare(b.id));
	const seenIds = new Set<string>();
	const seenSlugs = new Map<string, string>();
	const items: NoteItem[] = [];

	for (const entry of sortedEntries) {
		if (seenIds.has(entry.id)) {
			throw new Error(`Duplicate note entry.id detected: "${entry.id}"`);
		}
		seenIds.add(entry.id);

		const publishFlag = entry.data.site_publish;
		if (publishFlag === false || (typeof publishFlag === 'string' && publishFlag.trim().toLowerCase() === 'false')) {
			continue;
		}

		const basenameWithoutExt = entry.id.split('/').pop() ?? entry.id;
		const { date, dateStr, yyyymmdd, year } = resolveNoteDate(entry);
		const { rawTitle, title } = resolveTitle(entry, basenameWithoutExt);
		let { slug, isCustom } = resolveSlug(entry, yyyymmdd, basenameWithoutExt);

		if (!isCustom && seenSlugs.has(slug)) {
			slug = `${yyyymmdd}-${fnv1a6(entry.id)}`;
		}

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
