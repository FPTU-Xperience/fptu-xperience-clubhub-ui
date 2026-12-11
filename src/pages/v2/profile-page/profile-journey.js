const terms = {
    SPRING: ['Xuân', 1], SP: ['Xuân', 1],
    SUMMER: ['Hè', 2], SU: ['Hè', 2],
    FALL: ['Thu', 3], FA: ['Thu', 3],
};
const vietnamYear = new Intl.DateTimeFormat('en', { year: 'numeric', timeZone: 'Asia/Ho_Chi_Minh' });

const pageSize = 5;
const sortDate = (entry) => Date.parse(entry.date) || 0;

export function createJourneyFeed(readers) {
    const sources = readers.map((read) => ({ read, page: 1, done: false, entries: [] }));
    const seen = new Set();
    const batch = [];
    let pending;

    async function refill(source) {
        while (!source.done && !source.entries.length) {
            const result = await source.read({ page: source.page, pageSize });
            if (!Array.isArray(result?.items) || !Number.isSafeInteger(result.totalPages) || result.totalPages < 0)
                throw new Error('Dữ liệu hành trình không hợp lệ.');
            source.done = source.page >= result.totalPages;
            source.page += 1;
            source.entries = result.items.sort((left, right) => sortDate(right) - sortDate(left));
        }
    }

    async function readNext() {
        while (batch.length < pageSize) {
            const results = await Promise.allSettled(sources.map(refill));
            const failure = results.find((result) => result.status === 'rejected');
            if (failure) throw failure.reason;

            const next = sources.filter((source) => source.entries.length)
                .sort((left, right) => sortDate(right.entries[0]) - sortDate(left.entries[0]))[0];
            if (!next) break;
            const entry = next.entries.shift();
            if (seen.has(entry.id)) continue;
            seen.add(entry.id);
            batch.push(entry);
        }
        return {
            items: batch.splice(0),
            hasMore: sources.some((source) => source.entries.length || !source.done),
        };
    }

    return {
        next() {
            pending ??= readNext().finally(() => { pending = undefined; });
            return pending;
        },
    };
}

export function groupJourney(entries) {
    const years = new Map();
    const sorted = entries.map((entry) => ({ ...entry, timestamp: Date.parse(entry.date) }))
        .sort((left, right) => (right.timestamp || 0) - (left.timestamp || 0));

    for (const entry of sorted) {
        const code = entry.semesterId?.trim() || '';
        const match = /^(SPRING|SUMMER|FALL|SP|SU|FA)[ -]?(\d{4})$/i.exec(code);
        const term = match && terms[match[1].toUpperCase()];
        const year = match?.[2] || (Number.isFinite(entry.timestamp) ? vietnamYear.format(entry.timestamp) : '');
        const id = term ? `term:${term[1]}` : `code:${code}`;
        if (!years.has(year)) years.set(year, new Map());
        const chapters = years.get(year);
        if (!chapters.has(id)) {
            chapters.set(id, {
                id,
                rank: term?.[1] ?? 0,
                label: term ? `Học kỳ ${term[0]} ${year}` : code || 'Chưa gán học kỳ',
                entries: [],
            });
        }
        chapters.get(id).entries.push(entry);
    }

    return [...years].sort(([left], [right]) => right.localeCompare(left))
        .map(([year, chapters]) => ({
            year,
            chapters: [...chapters.values()].sort((left, right) => right.rank - left.rank),
        }));
}
