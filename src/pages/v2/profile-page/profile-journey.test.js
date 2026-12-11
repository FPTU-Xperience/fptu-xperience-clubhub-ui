import assert from 'node:assert/strict';
import test from 'node:test';
import { groupJourney, loadJourneyPages } from './profile-journey.js';

test('journey merges semester aliases and groups older and undated history', () => {
    const years = groupJourney([
        { id: 1, semesterId: 'FA2026', date: '2026-10-01' },
        { id: 2, semesterId: 'Fall2026', date: '2026-11-01' },
        { id: 3, semesterId: 'SPRING2025', date: '2025-02-01' },
        { id: 4, date: '2025-12-31T18:00:00Z' },
        { id: 5 },
    ]);
    assert.deepEqual(years.map(({ year }) => year), ['2026', '2025', '']);
    assert.deepEqual(years[0].chapters.map(({ label }) => label), ['Học kỳ Thu 2026', 'Chưa gán học kỳ']);
    assert.deepEqual(years[0].chapters[0].entries.map(({ id }) => id), [2, 1]);
    assert.equal(years[0].chapters[1].entries[0].id, 4);
});

test('journey reads older records across pages', async () => {
    const pages = [];
    const result = await loadJourneyPages(async ({ page, pageSize }) => {
        pages.push([page, pageSize]);
        return { items: [page], totalPages: 2 };
    }, () => true);
    assert.deepEqual(pages, [[1, 100], [2, 100]]);
    assert.deepEqual(result, [1, 2]);
});
