import { questPages } from './student-quests.js';

export async function loadCampusRewards(api, manage, campusCode, semester) {
    const rows = [];
    for (let page = 1; page <= 1000; page++) {
        const query = new URLSearchParams({
            page: String(page),
            pageSize: '100',
            ...(manage ? { manage: 'true' } : {}),
            ...(campusCode ? { campusCode } : {}),
            ...(semester ? { semester } : {}),
        });
        const value = await api.request(`/api/campus-rewards?${query}`);
        if (
            !Array.isArray(value?.items) ||
            value.page !== page ||
            !Number.isInteger(value.totalPages) ||
            value.items.some(
                (x) => !x.id || !x.label || !Array.isArray(x.grants) || x.canClaim !== false || x.autoAward !== true,
            )
        )
            throw new Error('Danh mục quà chưa có dữ liệu hợp lệ.');
        rows.push(...value.items);
        if (page >= value.totalPages) return rows;
    }
    throw new Error('Danh mục quà vượt giới hạn tải.');
}

const rewardTagKey = (label) => label?.normalize('NFC').trim().replace(/^#\s*/, '').replace(/\s+/gu, ' ').toLowerCase();

export async function loadActivityCampusRewards(api, activityId, semester, activity = {}) {
    const rows = (await loadCampusRewards(api, false, null, semester))
        .filter((reward) => reward.status === 'PUBLISHED');
    const direct = rows.filter((reward) => String(reward.activityId) === String(activityId)
        && ['ACTIVITY_ATTENDANCE', 'CONTEST_RANK'].includes(reward.condition));
    const activityTags = new Set((activity.discoveryTags || [])
        .filter((tag) => ['category', 'experience', 'custom'].includes(tag.kind) && tag.id !== 'activity-category:other')
        .map((tag) => rewardTagKey(tag.label)));
    const tagged = activity.status !== 'CANCELLED' && activity.status !== 'POSTPONED' &&
        !['CANCELLED', 'DRAFT'].includes(activity.publicationStatus)
        ? rows.filter((reward) => reward.condition === 'TAGGED_ATTENDANCE' && reward.activityTag && activityTags.has(rewardTagKey(reward.activityTag)))
        : [];
    let tagUnavailable = false;
    if (tagged.length) {
        try {
            const campusCode = Number(activity.clubId) > 0
                ? (await api.request('/api/clubs/' + encodeURIComponent(activity.clubId))).campusCode
                : activity.organizerCampusCode;
            direct.push(...tagged.filter((reward) => reward.campusCode === campusCode));
        } catch {
            tagUnavailable = true;
        }
    }
    const questRewards = rows.filter((reward) => reward.condition === 'QUEST_COMPLETED' && reward.questId);
    if (!questRewards.length) return { rewards: direct, ...(tagUnavailable && { tagUnavailable }) };
    try {
        const query = new URLSearchParams({ recommended: 'false', status: 'published', ...(semester ? { semester } : {}) });
        const quests = await questPages(api, `/api/v1/quests?${query}`);
        const linked = new Map(quests.filter((quest) => quest.eligibleActivityIds?.some((id) => String(id) === String(activityId)))
            .map((quest) => [quest.id, quest.title]));
        return { ...(tagUnavailable && { tagUnavailable }), rewards: [...direct, ...questRewards.filter((reward) => linked.has(reward.questId))
            .map((reward) => ({ ...reward, questTitle: linked.get(reward.questId) }))] };
    } catch {
        return { rewards: direct, questUnavailable: true, ...(tagUnavailable && { tagUnavailable }) };
    }
}

export async function loadStudentQuestRewards(api) {
    const rewards = await loadCampusRewards(api, false);
    const byQuest = new Map();
    for (const reward of rewards) {
        if (reward.status !== 'PUBLISHED' || reward.condition !== 'QUEST_COMPLETED' || !reward.questId) continue;
        const key = String(reward.questId).toLowerCase();
        const matches = byQuest.get(key) ?? [];
        matches.push(reward);
        byQuest.set(key, matches);
    }
    return byQuest;
}
