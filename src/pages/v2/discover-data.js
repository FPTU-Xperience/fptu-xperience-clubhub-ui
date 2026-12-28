import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { includesIgnoreDiacritics } from '../../utils/text-search.js';
import { usePublicMediaRevision } from '../../services/use-public-media-revision.js';
import { matchesTag, readDiscoveryTags, tagSearchText } from '../../services/discovery-tags.js';
import { loadStudentRecommendations, prioritizeRecommendedItems } from '../../services/student-read-api.js';

const firstDefined = (...values) => values.find((value) => value !== undefined && value !== null);
const rows = (value) => (Array.isArray(value) ? value : value?.items || value?.content || []);
const normalizedClubCode = (value) =>
    String(value || '')
        .trim()
        .toUpperCase();

function notFoundClubCodeError() {
    const error = new Error('Không tìm thấy câu lạc bộ.');
    error.status = 404;
    return error;
}

export function mapClubDirectoryEntry(raw = {}) {
    const recruitmentValue = firstDefined(raw.isRecruiting, raw.recruiting, raw.openForRecruitment);
    const id = String(firstDefined(raw.id, raw.clubId, raw.code, ''));
    const categoryKey = raw.category ? String(raw.category).toUpperCase() : '';
    const categoryLabels = {
        TECHNOLOGY: 'Công nghệ',
        ARTS: 'Nghệ thuật',
        ACADEMIC: 'Học thuật',
        SPORTS: 'Thể thao',
        VOLUNTEER: 'Cộng đồng',
        OTHER: 'Khác',
    };
    const category = categoryLabels[categoryKey] || String(raw.category || '');
    const toneMap = { TECHNOLOGY: 'blue', ARTS: 'pink', ACADEMIC: 'violet', SPORTS: 'orange', VOLUNTEER: 'green' };
    return {
        id,
        name: String(firstDefined(raw.name, raw.fullName, raw.code, 'Câu lạc bộ')),
        code: raw.code ? String(raw.code) : '',
        category,
        description: String(firstDefined(raw.description, raw.purpose, '')),
        logoUrl: raw.logoUrl || '',
        coverImageUrl: firstDefined(raw.coverImageUrl, raw.coverUrl, ''),
        scheduleLabel: firstDefined(raw.scheduleLabel, raw.schedule, raw.expectedSchedule, ''),
        hasRecruitmentStatus: recruitmentValue !== undefined,
        isRecruiting: recruitmentValue === undefined ? null : Boolean(recruitmentValue),
        destination: raw.code ? `/clubs/${encodeURIComponent(String(raw.code))}` : '/clubs',
        fullName: String(firstDefined(raw.fullName, raw.name, raw.code, 'Câu lạc bộ')),
        tagline: String(firstDefined(raw.tagline, '')),
        tags: Array.isArray(raw.tags) ? raw.tags.map(String) : [category, raw.code].filter(Boolean),
        discoveryTags: readDiscoveryTags(raw.discoveryTags),
        mark: String(firstDefined(raw.mark, raw.code, raw.name, 'CLB'))
            .slice(0, 6)
            .toUpperCase(),
        founded: raw.founded ? String(raw.founded) : '',
        tone: raw.tone || toneMap[categoryKey] || 'orange',
        color: raw.color || '#f97316',
    };
}

export function safeClubPublicUrl(value) {
    if (typeof value !== 'string' || !value.trim()) return '';
    try {
        const url = new URL(value);
        return url.protocol === 'https:' && !url.username && !url.password ? url.href : '';
    } catch {
        return '';
    }
}

export function mapClubPublicDetail(raw = {}, viewerAccess = []) {
    const entry = mapClubDirectoryEntry(raw);
    const schedule = raw.schedule;
    const access = Array.isArray(viewerAccess)
        ? viewerAccess.find((item) => String(firstDefined(item.clubId, item.id, '')) === entry.id)
        : null;
    // Reduce authorized management responses to the same public projection.
    const approvedMembers = Array.isArray(raw.members)
        ? raw.members.filter((x) => String(x.status || '').toUpperCase() === 'APPROVED')
        : null;
    const publicLeaders = Array.isArray(raw.publicLeaders)
        ? raw.publicLeaders
        : [
              ...(Array.isArray(raw.managers)
                  ? raw.managers
                        .filter((x) => x.isActive)
                        .map((x) => ({ displayName: x.managerName, roleLabel: 'Chủ nhiệm', userId: x.managerUserId }))
                  : []),
              ...(approvedMembers || [])
                  .filter((x) => String(x.role || '').toUpperCase() === 'TREASURER')
                  .map((x) => ({ displayName: x.fullName, roleLabel: 'Thủ quỹ', userId: x.userId })),
          ];
    return {
        ...entry,
        coverImageUrl: firstDefined(raw.coverImageUrl, raw.coverUrl, ''),
        scheduleLabel: typeof entry.scheduleLabel === 'string' ? entry.scheduleLabel : '',
        schedule: Array.isArray(schedule?.weekdays) && typeof schedule.startTime === 'string' && typeof schedule.endTime === 'string'
            ? {
                  weekdays: schedule.weekdays,
                  startTime: schedule.startTime,
                  endTime: schedule.endTime,
                  semesterId: typeof schedule.semesterId === 'string' ? schedule.semesterId : '',
                  repeatWeekly: schedule.repeatWeekly === true,
              }
            : null,
        locationLabel: firstDefined(raw.locationLabel, raw.locationText, raw.location, raw.expectedLocation, ''),
        campusCode: String(raw.campusCode || ''),
        membershipRequirements: typeof raw.membershipRequirements === 'string' ? raw.membershipRequirements : '',
        rules: typeof raw.rules === 'string' ? raw.rules : '',
        majorEvents: typeof raw.majorEvents === 'string' ? raw.majorEvents : '',
        websiteUrl: safeClubPublicUrl(raw.websiteUrl),
        socialUrl: safeClubPublicUrl(raw.socialUrl),
        memberCount: Number.isFinite(raw.memberCount) ? raw.memberCount : (approvedMembers?.length ?? null),
        publicLeaders: Array.isArray(publicLeaders)
            ? publicLeaders.map((leader) => ({
                  ...(leader.userId && { userId: leader.userId }),
                  displayName: String(firstDefined(leader.displayName, leader.name, 'Đang cập nhật')),
                  roleLabel: String(firstDefined(leader.roleLabel, leader.role, 'Ban chủ nhiệm')),
              }))
            : [],
        contact: {
            email: raw.contact?.email || raw.contactEmail || '',
            phone: raw.contact?.phone || raw.contactPhone || '',
        },
        viewerRelationship: access?.isManager
            ? 'MANAGER'
            : access?.isMember || access?.isApprovedMember
              ? 'MEMBER'
              : String(firstDefined(raw.viewerRelationship, 'NONE')).toUpperCase(),
    };
}

export function filterClubDirectory(entries, criteria = {}) {
    const query = String(criteria.query || '').trim();
    const category = criteria.category || 'ALL';
    return entries.filter((entry) => {
        const text = `${entry.name} ${entry.code} ${entry.category} ${entry.description} ${tagSearchText(entry)}`;
        return (
            includesIgnoreDiacritics(text, query) &&
            (category === 'ALL' || entry.category === category) &&
            matchesTag(entry, criteria.tag) &&
            (!criteria.recruitingOnly || entry.isRecruiting === true)
        );
    });
}

// Keep the catch-all category at the end; "Tất cả" is rendered separately as
// the first, fixed filter in DirectoryFilters.
export function orderDirectoryCategories(categories) {
    return [...categories].sort((left, right) => {
        if (left === right) return 0;
        if (left === 'Khác') return 1;
        if (right === 'Khác') return -1;
        return 0;
    });
}

export function createCuratedClubSet(entries, limit = 3, recommendedIds) {
    const alphabetical = [...entries].sort((left, right) => left.name.localeCompare(right.name, 'vi'));
    return prioritizeRecommendedItems(alphabetical, recommendedIds).slice(0, limit);
}

export function paginateClubDirectory(entries, requestedPage = 1, pageSize = 6) {
    const totalPages = Math.max(1, Math.ceil(entries.length / pageSize));
    const currentPage = Math.min(Math.max(Number(requestedPage) || 1, 1), totalPages);
    const start = (currentPage - 1) * pageSize;
    return {
        items: entries.slice(start, start + pageSize),
        currentPage,
        totalPages,
        totalItems: entries.length,
    };
}

export function createRequestGate() {
    let current = 0;
    return {
        next() {
            current += 1;
            return current;
        },
        isCurrent(id) {
            return id === current;
        },
        invalidate() {
            current += 1;
        },
    };
}

export function classifyApiError(error) {
    if (error?.status === 403) return 'forbidden';
    if (error?.status === 404) return 'not-found';
    if (error?.status === 401) return 'unauthorized';
    return 'error';
}

function useRequest(loader, mapper, dependencies) {
    const mediaRevision = usePublicMediaRevision('club');
    const gateRef = useRef(null);
    if (!gateRef.current) gateRef.current = createRequestGate();
    const [version, setVersion] = useState(0);
    const [result, setResult] = useState({ status: 'loading', data: null, error: null });

    useEffect(() => {
        const requestId = gateRef.current.next();
        setResult({ status: 'loading', data: null, error: null });
        Promise.resolve()
            .then(loader)
            .then((value) => {
                if (!gateRef.current.isCurrent(requestId)) return;
                const data = mapper(value);
                setResult({
                    status: Array.isArray(data) && data.length === 0 ? 'empty' : 'populated',
                    data,
                    error: null,
                });
            })
            .catch((error) => {
                if (!gateRef.current.isCurrent(requestId)) return;
                setResult({ status: classifyApiError(error), data: null, error });
            });
        return () => gateRef.current.invalidate();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [...dependencies, version, mediaRevision]);

    const retry = useCallback(() => setVersion((current) => current + 1), []);
    return useMemo(() => ({ ...result, retry }), [result, retry]);
}

export function useClubDirectory(api, sessionKey) {
    return useRequest(
        () => api.getClubs(),
        (value) =>
            rows(value)
                .map(mapClubDirectoryEntry)
                .filter((club) => club.id),
        [api, sessionKey],
    );
}

export function useRecommendedClubIds(api, sessionKey) {
    return useRequest(
        () => loadStudentRecommendations(api, 'clubs'),
        (value) =>
            value.items
                .filter((item) => Number.isInteger(item.rank) && item.rank > 0 && item.club?.clubId > 0)
                .sort((left, right) => left.rank - right.rank)
                .map((item) => String(item.club.clubId)),
        [api, sessionKey],
    );
}

export function findClubIdByCode(value, clubCode) {
    const requestedCode = normalizedClubCode(clubCode);
    if (!requestedCode) return null;
    const club = rows(value).find((item) => normalizedClubCode(item?.code) === requestedCode);
    const clubId = Number(firstDefined(club?.id, club?.clubId));
    return Number.isSafeInteger(clubId) && clubId > 0 ? clubId : null;
}

export function canJoinClub(club) {
    return club?.isRecruiting === true && !['MEMBER', 'MANAGER'].includes(club.viewerRelationship);
}

export function useClubDetail(api, clubCode, viewerAccess, sessionKey) {
    return useRequest(
        async () => {
            const directory = await api.getClubs();
            const clubId = findClubIdByCode(directory, clubCode);
            if (clubId === null) throw notFoundClubCodeError();
            return api.getClub(clubId);
        },
        (value) => mapClubPublicDetail(value, viewerAccess),
        [api, clubCode, sessionKey],
    );
}
