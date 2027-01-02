import { prioritizeRecommendedItems } from '../../services/student-read-api.js';

export function refineClubDirectory(items, { recruitment = 'ALL', sort = 'recommended' }, recommendedIds = []) {
    const filtered = items.filter((item) => recruitment === 'ALL'
        || (recruitment === 'OPEN' && item.isRecruiting === true)
        || (recruitment === 'CLOSED' && item.isRecruiting === false)
        || (recruitment === 'UNKNOWN' && item.isRecruiting == null));
    if (sort === 'name' || sort === 'name-desc') return [...filtered].sort((a, b) =>
        a.name.localeCompare(b.name, 'vi') * (sort === 'name-desc' ? -1 : 1));
    return prioritizeRecommendedItems(filtered, recommendedIds);
}

// Compare calendar days in Vietnam, independently of the viewer's browser timezone.
function localDay(value) {
    const time = Date.parse(value);
    return Number.isFinite(time) ? new Date(time + 7 * 3600000).toISOString().slice(0, 10) : '';
}

export function refineActivityDirectory(items, filters, recommendedIds = []) {
    const filtered = items.filter((item) => {
        const day = localDay(item.startTime);
        return (filters.isContest == null || filters.isContest === (item.isContest === true))
            && (filters.scope !== 'campus' || !item.clubId || Boolean(item.organizerCampusCode))
            && (filters.scope !== 'club' || Boolean(item.clubId))
            && (filters.scope !== 'internal' || Boolean(item.clubId) && item.isInternal === true)
            && (!filters.organizer || item.clubId === filters.organizer)
            && (filters.registration !== 'open' || item.canRegister === true)
            && (filters.registration !== 'joined' || item.isRegistered === true)
            && (!filters.from || (day && day >= filters.from))
            && (!filters.to || (day && day <= filters.to));
    });
    if (filters.sort === 'soonest' || filters.sort === 'latest') return [...filtered].sort((a, b) => {
        const left = Date.parse(a.startTime), right = Date.parse(b.startTime);
        if (!Number.isFinite(left)) return Number.isFinite(right) ? 1 : 0;
        if (!Number.isFinite(right)) return -1;
        return (left - right) * (filters.sort === 'latest' ? -1 : 1);
    });
    return prioritizeRecommendedItems(filtered, recommendedIds);
}
