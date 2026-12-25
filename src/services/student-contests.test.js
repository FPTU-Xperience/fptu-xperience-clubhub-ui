import assert from 'node:assert/strict';
import test from 'node:test';
import { loadMyContestStandings } from './student-contests.js';
import { loadStudentQuestRewards } from './campus-rewards.js';

test('personal contests deduplicate sessions and keep only the signed-in user’s verified standing', async () => {
    const requests = [];
    const api = { request: async (path) => {
        const activityId = Number(path.split('/')[3]);
        requests.push(activityId);
        if (activityId === 6) throw Object.assign(new Error('Unavailable'), { status: 503 });
        if (activityId === 7) throw Object.assign(new Error('Forbidden'), { status: 403 });
        if (activityId === 4) return { activityId, enabled: false };
        return {
            activityId,
            enabled: true,
            finalizedAt: activityId === 1 ? '2026-12-20T20:00:00Z' : null,
            standings: [{ userId: 20, rank: 1, score: 15 }, ...(activityId < 3 ? [
                activityId === 1 ? { userId: 15, rank: 2, score: 9 } : { userId: 15, rank: 0, score: 0 },
            ] : [])],
        };
    } };
    const history = [1, 1, 2, 3, 4, 6, 7].map((activityId) => ({ activityId, title: `Giải ${activityId}` }));
    const { contests, failed } = await loadMyContestStandings(api, history, '15');
    assert.deepEqual(requests, [1, 2, 3, 4, 6, 7]);
    assert.equal(failed, 1);
    assert.deepEqual(contests.map(({ id, rank, score, finalized }) => ({ id, rank, score, finalized })), [
        { id: 1, rank: 2, score: 9, finalized: true },
        { id: 2, rank: null, score: null, finalized: false },
    ]);
});

test('mission rewards use published quest grants and preserve stock and ownership', async () => {
    const reward = { id: 'reward', label: 'Bảng màu', status: 'PUBLISHED', condition: 'QUEST_COMPLETED',
        questId: 'QUEST-1', owned: true, remaining: 0, grants: [], canClaim: false, autoAward: true };
    const result = await loadStudentQuestRewards({ request: async (path) => ({
        page: Number(new URL(path, 'http://localhost').searchParams.get('page')),
        totalPages: 1,
        items: [reward, { ...reward, id: 'draft', status: 'DRAFT' }, { ...reward, id: 'attendance', condition: 'ACTIVITY_ATTENDANCE' }],
    }) });
    assert.deepEqual(result, new Map([['quest-1', [reward]]]));
});
