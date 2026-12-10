import assert from 'node:assert/strict';
import test from 'node:test';
import { mapClubPublicDetail, safeClubPublicUrl } from '../src/pages/v2/discover-data.js';
import {
    CLUB_PAGE_FIELDS,
    CLUB_PAGE_TABS,
} from '../src/pages/v2/club-workspace-page/tabs/club-page/club-page-fields.js';
test('public club profile retains published rules and joining information without exposing roster data', () => {
    const raw = {
        id: 7,
        name: 'Alpha',
        campusCode: 'HAN',
        tagline: 'Build together',
        rules: '1. Respect members.\n2. Tell the team before an absence.',
        membershipRequirements: 'Beginners welcome.',
        majorEvents: 'Annual showcase',
        schedule: { weekdays: [2, 5], semesterId: 'FA2026', startTime: '18:00', endTime: '20:00', repeatWeekly: true },
        locationLabel: 'Room A',
        websiteUrl: 'https://example.test/club',
        socialUrl: 'https://social.example.test/club',
        members: [{ email: 'private@test.invalid' }],
    };
    const detail = mapClubPublicDetail(raw);
    for (const key of [
        'rules',
        'membershipRequirements',
        'majorEvents',
        'tagline',
        'campusCode',
        'locationLabel',
        'websiteUrl',
        'socialUrl',
    ])
        assert.equal(detail[key], raw[key]);
    assert.deepEqual(detail.schedule, raw.schedule);
    assert.equal('members' in detail, false);
    assert.equal(mapClubPublicDetail({ id: 7, name: 'Alpha' }).rules, '');
    assert.equal(mapClubPublicDetail({ id: 7, name: 'Alpha' }).tagline, '');
});
test('external club links require HTTPS and never contain embedded credentials', () => {
    for (const value of [
        'javascript:alert(1)',
        'http://example.test',
        'https://user:secret@example.test',
        'not a url',
        null,
    ])
        assert.equal(safeClubPublicUrl(value), '');
    assert.equal(safeClubPublicUrl('https://example.test/club'), 'https://example.test/club');
});
test('every new public profile field can be edited with matching server length limits', () => {
    for (const [name, maxLength] of Object.entries({
        tagline: 160,
        membershipRequirements: 3000,
        rules: 12000,
        websiteUrl: 500,
        socialUrl: 500,
    })) {
        assert.equal(CLUB_PAGE_FIELDS.find((x) => x.name === name)?.maxLength, maxLength);
        assert(CLUB_PAGE_TABS.some((x) => x.fields.includes(name)));
    }
});

test('management club responses expose only public leader names and approved-member totals', () => {
    const detail = mapClubPublicDetail({
        id: 7,
        managers: [
            { managerName: 'Current leader', isActive: true },
            { managerName: 'Former leader', isActive: false },
        ],
        members: [
            { fullName: 'Treasurer', role: 'TREASURER', status: 'Approved', email: 'private@test.invalid' },
            { fullName: 'Pending', status: 'Pending' },
        ],
    });
    assert.equal(detail.memberCount, 1);
    assert.deepEqual(detail.publicLeaders, [
        { displayName: 'Current leader', roleLabel: 'Chủ nhiệm' },
        { displayName: 'Treasurer', roleLabel: 'Thủ quỹ' },
    ]);
    assert(!JSON.stringify(detail).includes('private@test.invalid'));
});
