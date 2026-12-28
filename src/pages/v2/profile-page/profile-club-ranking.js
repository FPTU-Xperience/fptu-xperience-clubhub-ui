export async function rankProfileClubs(clubs, api, signal) {
    if (clubs.length < 2 || typeof api.getMyActivityHistory !== 'function') return clubs;

    const interactions = new Map(clubs.map(({ clubId }) => [String(clubId), { activities: new Set(), latest: 0 }]));
    const query = { pageSize: 100, verificationStatus: 'VERIFIED' };
    const read = (page) => api.getMyActivityHistory({ ...query, page }, { signal });

    try {
        const first = await read(1);
        const totalPages = first?.totalPages;
        if (!Number.isSafeInteger(totalPages) || totalPages < 0) return clubs;
        for (let page = 1; page <= totalPages && !signal?.aborted; page++) {
            const result = page === 1 ? first : await read(page);
            if (!Array.isArray(result?.items)) return clubs;
            for (const row of result.items) {
                const club = interactions.get(String(row.clubId));
                if (!club || row.verificationStatus !== 'VERIFIED' || !row.activityId) continue;
                club.activities.add(String(row.activityId));
                const date = Date.parse(row.checkedInAt || row.startTime);
                if (Number.isFinite(date)) club.latest = Math.max(club.latest, date);
            }
        }
    } catch {
        // Keep the approved club list available when the history service fails.
        return clubs;
    }

    if (signal?.aborted) return clubs;
    return [...clubs].sort((left, right) => {
        const a = interactions.get(String(left.clubId));
        const b = interactions.get(String(right.clubId));
        return b.activities.size - a.activities.size || b.latest - a.latest;
    });
}
