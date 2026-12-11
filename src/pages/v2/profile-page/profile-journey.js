const terms = {
    SPRING: ['Xuân', 1], SP: ['Xuân', 1],
    SUMMER: ['Hè', 2], SU: ['Hè', 2],
    FALL: ['Thu', 3], FA: ['Thu', 3],
};
const vietnamYear = new Intl.DateTimeFormat('en', { year: 'numeric', timeZone: 'Asia/Ho_Chi_Minh' });

export async function loadJourneyPages(read, isActive) {
    const items = [];
    let totalPages = 1;
    for (let page = 1; page <= totalPages && isActive(); page += 1) {
        const result = await read({ page, pageSize: 100 });
        if (!Array.isArray(result?.items) || !Number.isSafeInteger(result.totalPages) || result.totalPages < 0)
            throw new Error('Dữ liệu hành trình không hợp lệ.');
        totalPages = result.totalPages;
        items.push(...result.items);
    }
    return items;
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
