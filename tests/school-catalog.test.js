import test from 'node:test';
import assert from 'node:assert/strict';
import { questPages, questAction, loadStudentQuests } from '../src/services/student-quests.js';
import { filterAffairsCatalog } from '../src/pages/v2/affairs-page/affairs-catalog.js';
import { loadActivityCampusRewards } from '../src/services/campus-rewards.js';

test('staff school catalog includes newly created drafts and filters canonical semester independently of publication', () => {
    const rows = [
        { id: 1, title: 'Draft school event', semesterId: 'FALL2026', publicationStatus: 'DRAFT' },
        { id: 2, title: 'Published school event', semesterId: 'FALL2026', publicationStatus: 'PUBLISHED' },
        { id: 3, title: 'Older event', semesterId: 'SUMMER2026', publicationStatus: 'PUBLISHED' },
    ];
    assert.equal(filterAffairsCatalog(rows, { semester: 'FALL2026' }).length, 2);
    assert.deepEqual(
        filterAffairsCatalog(rows, { semester: 'FALL2026', status: 'DRAFT', search: 'school' }).map((row) => row.id),
        [1],
    );
});

test('school catalog reads every page so older activities and other semesters are retained', async () => {
    const paths = [];
    const rows = await questPages(
        {
            request: async (path) => {
                paths.push(path);
                const page = Number(new URL(path, 'https://example.invalid').searchParams.get('page'));
                return { items: [{ id: page }], page, totalPages: 2 };
            },
        },
        '/api/activities/campus',
    );
    assert.deepEqual(rows, [{ id: 1 }, { id: 2 }]);
    assert.equal(paths.length, 2);
});

test('joined quests missing from published catalog retain progress and use participation version on completion', async () => {
    const calls = [];
    const api = {
        request: async (path, options) => {
            calls.push({ path, options });
            if (options) return {};
            if (path.includes('/me?')) return { items: [{ questId: 'paused', version: 'p1' }], page: 1, totalPages: 1 };
            if (path === '/api/v1/quests/paused') return { id: 'paused', status: 'paused' };
            return { items: [], page: 1, totalPages: 0 };
        },
    };
    const result = await loadStudentQuests(api);
    assert.equal(result.catalog[0].id, 'paused');
    await questAction(api, result.catalog[0], result.mine[0], 'retry-key');
    assert.deepEqual(JSON.parse(calls.at(-1).options.body), { expectedVersion: 'p1' });
    assert.equal(calls.at(-1).options.headers['Idempotency-Key'], 'retry-key');
});

test('activity rewards use published, directly attached or eligible-quest rewards across all pages', async () => {
    const reward = (id, fields) => ({ id, label: id, status: 'PUBLISHED', grants: [], canClaim: false, autoAward: true, ...fields });
    const rows = [
        [reward('attendance', { activityId: 12, condition: 'ACTIVITY_ATTENDANCE' }),
            reward('other', { activityId: 99, condition: 'ACTIVITY_ATTENDANCE' }),
            reward('draft', { status: 'DRAFT', activityId: 12, condition: 'ACTIVITY_ATTENDANCE' })],
        [reward('rank', { activityId: 12, condition: 'CONTEST_RANK' }),
            reward('quest', { questId: 'linked', condition: 'QUEST_COMPLETED' }),
            reward('unrelated-quest', { questId: 'other', condition: 'QUEST_COMPLETED' })],
    ];
    const api = { request: async (path) => {
        const url = new URL(path, 'https://example.invalid');
        const page = Number(url.searchParams.get('page'));
        assert.equal(url.searchParams.get('semester'), 'FALL2026');
        assert.equal(url.searchParams.has('manage'), false);
        if (url.pathname === '/api/campus-rewards') return { items: rows[page - 1], page, totalPages: 2 };
        assert.equal(url.searchParams.get('status'), 'published');
        return { items: [{ id: 'linked', title: 'Nhiệm vụ đã liên kết', eligibleActivityIds: [12] },
            { id: 'other', title: 'Nhiệm vụ khác', eligibleActivityIds: [99] }], page: 1, totalPages: 1 };
    } };
    const { rewards } = await loadActivityCampusRewards(api, '12', 'FALL2026');
    assert.deepEqual(rewards.map((row) => row.id), ['attendance', 'rank', 'quest']);
    assert.equal(rewards.at(-1).questTitle, 'Nhiệm vụ đã liên kết');
});

test('tagged campus rewards match visible tags in the activity campus and semester', async () => {
    const calls = [];
    const reward = (id, campusCode, extra = {}) => ({
        id, label: id, campusCode, activityTag: 'THETHAO', status: 'PUBLISHED', condition: 'TAGGED_ATTENDANCE',
        grants: [], canClaim: false, autoAward: true, ...extra,
    });
    const api = { request: async (path) => {
        calls.push(path);
        if (path === '/api/clubs/2') return { campusCode: 'HCM' };
        assert.match(path, /semester=FALL2026/);
        return { page: 1, totalPages: 1, items: [
            reward('hcm', 'HCM'), reward('han', 'HAN'), reward('draft', 'HCM', { status: 'DRAFT' }),
            reward('other-tag', 'HCM', { activityTag: 'anniversary' }),
        ] };
    } };
    const activity = { clubId: 2, status: 'LIVE', discoveryTags: [{ id: 'custom:abc', kind: 'custom', label: 'thethao' }] };
    const value = await loadActivityCampusRewards(api, 5, 'FALL2026', activity);
    assert.deepEqual(value.rewards.map((item) => item.id), ['hcm']);
    assert.equal(calls.filter((path) => path === '/api/clubs/2').length, 1);
    const postponed = await loadActivityCampusRewards(api, 5, 'FALL2026', { ...activity, status: 'POSTPONED' });
    assert.deepEqual(postponed.rewards, []);
});
