import test from 'node:test';
import assert from 'node:assert/strict';
import { personalClubPoints, clubPointSummary, clubPointStatistics, clubPointPillars } from './club-points.js';
const row = (n, fields = {}) => ({
    id: `11111111-1111-4111-8111-${String(n).padStart(12, '0')}`,
    userId: 20,
    clubId: 1,
    sourceType: 'CLUB',
    title: 'Contribution',
    semesterId: 'FA2026',
    status: 'APPROVED',
    recognitionStatus: 'RECORDED',
    rawPoints: 30,
    ...fields,
});
test('personal points finish pagination, isolate clubs and exclude revoked and legacy points', async () => {
    const rows = [
        row(1),
        row(2, { clubId: 2, rawPoints: 999 }),
        row(3, { status: 'REVOKED', rawPoints: 100 }),
        row(4, { semesterId: 'SU2026', rawPoints: 50 }),
        row(5, { isAuthoritative: false, rawPoints: 800 }),
    ];
    const api = {
        request: async (path) => {
            const page = Number(new URL(path, 'https://test').searchParams.get('page'));
            return { page, total: 5, totalPages: 2, items: page === 1 ? rows.slice(0, 2) : rows.slice(2) };
        },
    };
    const result = clubPointSummary(await personalClubPoints(api, 20, 1), 'FA2026');
    assert.equal(result.periodXp, 30);
    assert.equal(result.lifetimeXp, 80);
    assert.equal(result.approvedCount, 1);
    assert.equal(result.rows.length, 2);
});
test('two approved actions from one closing report count once each for the member and club', async () => {
    const action = {
        activityId: 2526,
        semesterId: 'FALL2026',
        sourceType: 'CLOSING_ACTION',
    };
    const items = [
        row(1, { ...action, title: 'Chủ trì hoạt động', rawPoints: 10 }),
        row(2, { ...action, title: 'Điểm danh QR', rawPoints: 5 }),
        row(3, { ...action, clubId: 2 }),
        row(4, { ...action, sourceType: 'EXTERNAL' }),
        row(5, { ...action, sourceType: 'REAL_WORLD' }),
        row(6, { ...action, isAuthoritative: false }),
    ];
    const api = { request: async () => ({ items, page: 1, total: items.length, totalPages: 1 }) };
    const rows = await personalClubPoints(api, 20, '1');
    assert.deepEqual(clubPointSummary(rows, 'FALL2026'), {
        rows: items.slice(0, 2),
        periodXp: 15,
        lifetimeXp: 15,
        approvedCount: 2,
    });
});
test('closing duties respect semester and retain unawarded history without increasing XP', async () => {
    const duty = { activityId: 42, sourceType: 'CLOSING_DUTY', sourceId: 'HOST' };
    const items = [
        row(1, duty),
        row(2, { ...duty, semesterId: 'SU2026', rawPoints: 10 }),
        row(3, { ...duty, status: 'REVOKED', recognitionStatus: 'REVOKED' }),
        row(4, { ...duty, status: 'SUBMITTED', recognitionStatus: 'NOT_REQUESTED' }),
        row(5, { ...duty, status: 'INVALIDATED', recognitionStatus: 'NOT_REQUESTED' }),
        row(6, { ...duty, status: 'REJECTED', recognitionStatus: 'NOT_REQUESTED' }),
    ];
    const api = { request: async () => ({ items, page: 1, total: items.length, totalPages: 1 }) };
    const result = clubPointSummary(await personalClubPoints(api, 20, 1), 'FA2026');
    assert.equal(result.rows.length, 5);
    assert.equal(result.approvedCount, 1);
    assert.equal(result.periodXp, 30);
    assert.equal(result.lifetimeXp, 40);
});
test('personal points reject another actor, duplicate or partial pagination and unrecognized approvals', async () => {
    for (const items of [[row(1, { userId: 99 })], [row(1), row(1)], [row(1, { recognitionStatus: 'NOT_REQUESTED' })]])
        await assert.rejects(
            personalClubPoints(
                { request: async () => ({ page: 1, total: items.length, totalPages: 1, items }) },
                20,
                1,
            ),
        );
    await assert.rejects(
        personalClubPoints({ request: async () => ({ page: 1, total: 2, totalPages: 1, items: [row(1)] }) }, 20, 1),
    );
});
test('club statistics require the canonical club, semester and verified ledger basis', () => {
    const value = {
        schemaVersion: 1,
        clubId: 1,
        semesterId: 'FA2026',
        ledgerBasis: 'VERIFIED_NET_LEDGER',
        ledgerRevision: 'abc',
        activities: { completedSessionCount: 2 },
        progress: Object.fromEntries(
            ['activities', 'sessions', 'uniqueParticipants'].map((key) => [key, { actual: 0, target: 0 }]),
        ),
        approvedContributionCount: 1,
        netPointsByPillar: Object.fromEntries(clubPointPillars.map(([key]) => [key, 0])),
    };
    assert.equal(clubPointStatistics(value, 1, 'FA2026'), value);
    for (const changes of [
        { clubId: 2 },
        { semesterId: 'SU2026' },
        { ledgerBasis: 'SAMPLE' },
        { netPointsByPillar: {} },
    ])
        assert.throws(() => clubPointStatistics({ ...value, ...changes }, 1, 'FA2026'));
});
