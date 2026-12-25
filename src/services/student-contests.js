const concurrentRequests = 4;

async function readParticipation(api, activity, userId) {
    let contest;
    try {
        contest = await api.request(`/api/activities/${activity.activityId}/contest`);
    } catch (error) {
        // Access to an activity may have changed since it appeared in the user's history.
        if ([403, 404].includes(error?.status)) return null;
        throw error;
    }
    if (String(contest?.activityId) !== String(activity.activityId) || typeof contest.enabled !== 'boolean')
        throw new Error('Chưa tải được kết quả cuộc thi.');
    if (!contest.enabled) return null;
    if (!Array.isArray(contest.standings)) throw new Error('Chưa tải được bảng xếp hạng.');
    const ownStanding = contest.standings.find((row) => String(row.userId) === String(userId));
    if (!ownStanding) return null;
    if (!Number.isSafeInteger(ownStanding.rank) || ownStanding.rank < 0 || !Number.isFinite(ownStanding.score))
        throw new Error('Chưa tải được thứ hạng của bạn.');
    return {
        id: activity.activityId,
        title: activity.title,
        clubName: activity.clubName,
        rank: ownStanding.rank || null,
        score: ownStanding.rank > 0 ? ownStanding.score : null,
        finalized: Boolean(contest.finalizedAt),
    };
}

export async function loadMyContestStandings(api, history, userId) {
    const byActivity = new Map();
    for (const entry of history) {
        const id = String(entry.activityId);
        if (/^[1-9]\d*$/.test(id) && !byActivity.has(id)) byActivity.set(id, entry);
    }
    const activities = [...byActivity.values()];
    const contests = [];
    let failed = 0;
    for (let start = 0; start < activities.length; start += concurrentRequests) {
        const batch = activities.slice(start, start + concurrentRequests);
        const results = await Promise.allSettled(batch.map((activity) => readParticipation(api, activity, userId)));
        for (const result of results) {
            if (result.status === 'rejected') failed++;
            else if (result.value) contests.push(result.value);
        }
    }
    return { contests, failed };
}
