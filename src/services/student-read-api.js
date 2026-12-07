export async function loadStudentActivityFeed(api, clubId) {
    const items = [];
    let scopeVersion;
    for (let page = 1; ; page++) {
        const query = new URLSearchParams({ page, pageSize: 100, ...(clubId ? { clubId } : {}) });
        const value = await api.request(`/api/v2/activities/feed?${query}`);
        if (
            !Array.isArray(value?.items) ||
            value.page !== page ||
            !Number.isInteger(value.totalPages) ||
            value.totalPages < 0 ||
            value.totalPages > 1000 ||
            typeof value.scopeVersion !== 'string'
        )
            throw new Error('Máy chủ chưa trả feed hoạt động hợp lệ.');
        if (scopeVersion !== undefined && scopeVersion !== value.scopeVersion)
            throw new Error('Quyền xem hoạt động đã thay đổi. Hãy tải lại danh sách.');
        scopeVersion = value.scopeVersion;
        items.push(...value.items);
        if (page >= value.totalPages) return { items };
    }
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
    if (value?.available !== true || !Array.isArray(value.items)) throw new Error('Gợi ý từ máy chủ chưa khả dụng.');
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
        SCORE_POLICY_UNAPPROVED: 'Gợi ý chưa khả dụng vì chưa có chính sách Xperience Point đã được duyệt và có hiệu lực cho phạm vi hiện tại. Vui lòng liên hệ CTSV.',
        SCORE_POLICY_UNSUPPORTED: 'Chính sách Xperience Point hiện tại chưa được hệ thống hỗ trợ để tạo gợi ý.',
        SEMESTER_REQUIRED: 'Chưa xác định được học kỳ hiện tại để tạo gợi ý. Vui lòng liên hệ CTSV.',
        RECOMMENDATION_SOURCE_UNAVAILABLE: 'Chưa tải được nguồn hoạt động đủ điều kiện để tạo gợi ý. Hãy thử lại sau.',
        RECOMMENDATION_SOURCE_CHANGED: 'Điều kiện xem hoạt động vừa thay đổi. Hãy thử tải lại gợi ý.',
    }[error?.code];
}

export async function loadStudentActivitySchedule(api) {
    const items = [];
    for (let page = 1; ; page++) {
        const value = await api.request(`/api/users/me/activity-history?page=${page}&pageSize=100`);
        if (!Array.isArray(value?.items) || value.page !== page ||
            !Number.isInteger(value.totalPages) || value.totalPages < 0 || value.totalPages > 1000)
            throw new Error('Máy chủ chưa trả lịch trình hợp lệ.');
        items.push(...value.items);
        if (page >= value.totalPages) return items;
    }
}
