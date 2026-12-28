function registrationOpen(activity, now) {
    const opensAt = Date.parse(activity.registrationOpensAt);
    const closesAt = Date.parse(activity.registrationClosesAt);
    const endsAt = Date.parse(activity.endTime ?? activity.endTimeUtc);
    const status = String(activity.status ?? '').toUpperCase();
    return activity.canRegister === true && !['COMPLETED', 'ENDED', 'CANCELLED', 'POSTPONED'].includes(status)
        && !(opensAt > now || closesAt <= now || endsAt <= now);
}

export function availableMissionActivities(items, now = Date.now()) {
    const byId = new Map();
    const byClub = new Map();
    for (const item of items) {
        if (!registrationOpen(item, now)) continue;
        const activity = { id: item.id, title: item.title };
        byId.set(String(item.id), activity);
        const clubId = Number(item.clubId);
        if (clubId > 0) {
            if (!byClub.has(clubId)) byClub.set(clubId, []);
            byClub.get(clubId).push(activity);
        }
    }
    return { byId, byClub };
}

export function linkedMissionActivities(ids, availability) {
    return (ids ?? []).map((id) => availability?.byId.get(String(id))).filter(Boolean);
}

export function filterAchievementMissions(items, availability) {
    return items.flatMap((mission) => {
        if (mission.kind !== 'ATTENDANCE') return [mission];
        const activities = mission.clubId > 0 && mission.activities.length === 0
            ? availability?.byClub.get(Number(mission.clubId)) || []
            : linkedMissionActivities(mission.activities.map((activity) => activity.id), availability);
        return activities.length ? [{ ...mission, activities }] : [];
    });
}
