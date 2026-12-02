export async function questPages(api, path) {
    const items = [];
    for (let page = 1; page <= 1000; page++) {
        const separator = path.includes('?') ? '&' : '?';
        const result = await api.request(`${path}${separator}page=${page}&pageSize=100`);
        // Older campus API revisions return an array even when paging is requested.
        if (page === 1 && path.startsWith('/api/activities/campus') && Array.isArray(result)) return result;
        if (!Array.isArray(result?.items) || result.page !== page || !Number.isInteger(result.totalPages))
            throw new Error('Danh sách nhiệm vụ từ máy chủ không hợp lệ.');
        items.push(...result.items);
        if (page >= result.totalPages) return items;
    }
    throw new Error('Danh sách nhiệm vụ vượt giới hạn.');
}

export async function loadStudentQuests(api) {
    const [catalog, mine] = await Promise.all([
        questPages(api, '/api/v1/quests?recommended=false&status=published'),
        questPages(api, '/api/v1/quests/me'),
    ]);
    const byId = new Map(catalog.map((row) => [row.id, row]));
    for (const participation of mine) {
        if (!byId.has(participation.questId)) {
            const quest = await api.request(`/api/v1/quests/${encodeURIComponent(participation.questId)}`);
            byId.set(quest.id, quest);
        }
    }
    return { catalog: [...byId.values()], mine };
}

export function questAction(api, quest, participation, key) {
    return api.request(`/api/v1/quests/${encodeURIComponent(quest.id)}/${participation ? 'complete' : 'join'}`, {
        method: 'POST',
        headers: { 'Idempotency-Key': key },
        body: JSON.stringify(participation ? { expectedVersion: participation.version } : {}),
    });
}
