export async function loadProfileActivityStats(api, signal) {
    if (typeof api.getMyActivityHistory !== 'function' || signal?.aborted) return null;

    const activities = new Set();
    const clubs = new Map();
    const query = { pageSize: 100, verificationStatus: 'VERIFIED' };
    const read = (page) => api.getMyActivityHistory({ ...query, page }, { signal });

    try {
        const first = await read(1);
        const totalPages = first?.totalPages;
        if (!Number.isSafeInteger(totalPages) || totalPages < 0) return null;
        for (let page = 1; page <= totalPages && !signal?.aborted; page++) {
            const result = page === 1 ? first : await read(page);
            if (!Array.isArray(result?.items)) return null;
            for (const row of result.items) {
                if (row.verificationStatus !== 'VERIFIED' || !row.activityId) continue;
                const activityId = String(row.activityId);
                activities.add(activityId);
                if (!row.clubId) continue;
                const clubId = String(row.clubId);
                if (!clubs.has(clubId)) clubs.set(clubId, { activities: new Set(), latest: 0 });
                const club = clubs.get(clubId);
                club.activities.add(activityId);
                const date = Date.parse(row.checkedInAt || row.startTime);
                if (Number.isFinite(date)) club.latest = Math.max(club.latest, date);
            }
        }
    } catch {
        return null;
    }

    return signal?.aborted ? null : { activityCount: activities.size, clubs };
}

export function rankProfileClubs(clubs, stats) {
    if (!stats || clubs.length < 2) return clubs;
    return [...clubs].sort((left, right) => {
        const a = stats.clubs.get(String(left.clubId));
        const b = stats.clubs.get(String(right.clubId));
        return (b?.activities.size ?? 0) - (a?.activities.size ?? 0) || (b?.latest ?? 0) - (a?.latest ?? 0);
    });
}
