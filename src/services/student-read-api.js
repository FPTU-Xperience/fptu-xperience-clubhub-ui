import { getActivityStaffing } from './activity-staffing.js';

export async function loadStudentActivityFeed(api, clubId, { recruitmentOnly = false, signal } = {}) {
    if (!recruitmentOnly) return readActivityPages(api, '/api/v2/activities/feed', clubId, signal);
    try {
        return await readActivityPages(api, '/api/activities/recruitment-directory', clubId);
    } catch (error) {
        if (![404, 405, 501].includes(error?.status)) throw error;
        return readRecruitmentFromClubEndpoints(api, clubId);
    }
}

export async function loadClubContests(api, clubId) {
    try {
        return (await readActivityPages(api, '/api/v2/activities/contests', clubId)).items;
    } catch (error) {
        if (error?.status !== 404 && error?.status !== 405) throw error;
    }

    const feed = await readActivityPages(api, '/api/v2/activities/feed', clubId);
    const candidates = feed.items.filter((item) => String(item.clubId) === String(clubId) && item.isInternal !== true);
    const contests = [];
    for (let start = 0; start < candidates.length; start += 4) {
        const group = await Promise.all(candidates.slice(start, start + 4).map(async (item) => {
            try {
                const data = await api.request(`/api/activities/${encodeURIComponent(item.id)}/contest`);
                return data?.enabled === true ? item : null;
            } catch (error) {
                if ([403, 404].includes(error?.status)) return null;
                throw error;
            }
        }));
        contests.push(...group.filter(Boolean));
    }
    return contests;
}

async function readActivityPages(api, path, clubId, signal) {
    const items = [];
    let scopeVersion;
    for (let page = 1; ; page++) {
        const query = new URLSearchParams({ page, pageSize: 100, ...(clubId ? { clubId } : {}) });
        const value = await api.request(`${path}?${query}`, signal ? { signal } : undefined);
        if (
            !Array.isArray(value?.items) ||
            value.page !== page ||
            !Number.isInteger(value.totalPages) ||
            value.totalPages < 0 ||
            value.totalPages > 1000 ||
            typeof value.scopeVersion !== 'string'
        )
            throw new Error('Chưa tải được danh sách hoạt động. Hãy thử lại.');
        if (scopeVersion !== undefined && scopeVersion !== value.scopeVersion)
            throw new Error('Quyền xem hoạt động đã thay đổi. Hãy tải lại danh sách.');
        scopeVersion = value.scopeVersion;
        items.push(...value.items);
        if (page >= value.totalPages) return { items };
    }
}

async function readRecruitmentFromClubEndpoints(api, clubId) {
    const { items } = await readActivityPages(api, '/api/v2/activities/feed', clubId);
    const activities = new Map(items.filter((activity) => Number(activity.clubId) > 0)
        .map((activity) => [String(activity.id), activity]));
    const clubIds = [...new Set([...activities.values()].map((activity) => String(activity.clubId)))];
    const candidates = new Set();

    // Only read staffing for open calls also visible in the student's activity feed.
    for (let start = 0; start < clubIds.length; start += 4) {
        await Promise.all(clubIds.slice(start, start + 4).map(async (id) => {
            for (let page = 1; ; page++) {
                const query = new URLSearchParams({ status: 'OPEN', page, pageSize: 100 });
                const result = await api.request(`/api/clubs/${encodeURIComponent(id)}/activity-recruitments?${query}`);
                if (result?.page !== page || !Array.isArray(result.items) || !Number.isInteger(result.totalPages)
                    || result.totalPages < 0 || result.totalPages > 1000) {
                    throw new Error('Chưa tải được danh sách vị trí tuyển nhân sự. Hãy thử lại.');
                }
                for (const row of result.items) {
                    const activityId = String(row.activityId);
                    if (row.status === 'OPEN' && String(activities.get(activityId)?.clubId) === id) candidates.add(activityId);
                }
                if (page >= result.totalPages) break;
            }
        }));
    }

    const open = new Set();
    const ids = [...candidates];
    for (let start = 0; start < ids.length; start += 4) {
        await Promise.all(ids.slice(start, start + 4).map(async (id) => {
            try {
                const { recruitment, isPublished } = await getActivityStaffing(api, id);
                if (isPublished === true && recruitment?.status === 'OPEN'
                    && recruitment.positions.some((position) => position.canJoin === true)) open.add(id);
            } catch (error) {
                if (![403, 404].includes(error?.status)) throw error;
            }
        }));
    }
    return { items: items.filter((item) => open.has(String(item.id))) };
}

export async function loadStudentActivityDetail(api, activityId) {
    const detail = await api.request(`/api/v2/activities/${encodeURIComponent(activityId)}`);
    return withActivityResources(api, activityId, detail);
}

export async function loadManagedActivityDetail(api, activityId) {
    const detail = await api.getActivity(activityId);
    return withActivityResources(api, activityId, detail);
}

async function withActivityResources(api, activityId, detail) {
    try {
        const gallery = await api.request(`/api/activities/${encodeURIComponent(activityId)}/resources`);
        if (!Array.isArray(gallery?.items) || gallery.availability !== 'AVAILABLE')
            throw new Error('Gallery unavailable');
        return {
            ...detail,
            resources: gallery.items,
            resourceCapabilities: gallery.resourceCapabilities,
            resourceAvailability: gallery.availability,
        };
    } catch (error) {
        if (error.status === 401) throw error;
        return {
            ...detail,
            resources: null,
            resourceAvailability: error.status === 403 ? 'ACCESS_DENIED' : 'AUTHORITY_UNAVAILABLE',
        };
    }
}

export async function loadStudentRecommendations(api, kind = 'activities') {
    const path = kind === 'clubs' ? 'clubs' : 'activities';
    const value = await api.request(`/api/v2/recommendations/${path}?limit=6&scope=PERIOD`);
    if (value?.available !== true || !Array.isArray(value.items)) throw new Error('Chưa tải được gợi ý dành cho bạn. Hãy thử lại sau.');
    return value;
}

export function prioritizeRecommendedItems(items, recommendedIds) {
    if (!recommendedIds?.length) return items;

    const rank = new Map([...new Set(recommendedIds)].map((id, index) => [id, index]));
    const unranked = rank.size;
    return [...items].sort((left, right) =>
        (rank.get(left.id) ?? unranked) - (rank.get(right.id) ?? unranked));
}

export function recommendationFailureDescription(error) {
    return {
        SCORE_POLICY_UNAPPROVED: 'Chưa có gợi ý vì chính sách Xperience Point áp dụng cho bạn chưa có hiệu lực. Hãy liên hệ CTSV nếu cần hỗ trợ.',
        SCORE_POLICY_UNSUPPORTED: 'Chính sách Xperience Point hiện tại chưa được hệ thống hỗ trợ để tạo gợi ý.',
        SEMESTER_REQUIRED: 'Chưa xác định được học kỳ hiện tại để tạo gợi ý. Vui lòng liên hệ CTSV.',
        RECOMMENDATION_SOURCE_UNAVAILABLE: 'Chưa tải được hoạt động để tạo gợi ý. Hãy thử lại sau.',
        RECOMMENDATION_SOURCE_CHANGED: 'Danh sách hoạt động bạn có thể xem vừa thay đổi. Hãy tải lại gợi ý.',
    }[error?.code];
}

export async function loadStudentActivitySchedule(api) {
    const items = [];
    for (let page = 1; ; page++) {
        const value = await api.request(`/api/users/me/activity-history?page=${page}&pageSize=100`);
        if (!Array.isArray(value?.items) || value.page !== page ||
            !Number.isInteger(value.totalPages) || value.totalPages < 0 || value.totalPages > 1000)
            throw new Error('Chưa tải được lịch hoạt động của bạn. Hãy thử lại.');
        items.push(...value.items);
        if (page >= value.totalPages) return items;
    }
}
