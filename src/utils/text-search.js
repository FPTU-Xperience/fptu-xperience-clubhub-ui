export function normalizeVietnameseText(value) {
    return String(value ?? '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .replace(/Đ/g, 'D')
        .toLowerCase()
        .trim();
}

export function includesIgnoreDiacritics(source, query) {
    const normalizedQuery = normalizeVietnameseText(query);
    if (!normalizedQuery) return true;
    return normalizeVietnameseText(source).includes(normalizedQuery);
}
