import assert from 'node:assert/strict';
import test from 'node:test';
import { createJourneyFeed, groupJourney } from './profile-journey.js';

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

test('journey requests five rows per page and yields five merged entries at a time', async () => {
    const pages = [];
    const source = (ids) => async ({ page, pageSize }) => {
        pages.push([ids[0], page, pageSize]);
        return {
            items: ids.slice((page - 1) * pageSize, page * pageSize)
                .map((id) => ({ id, date: new Date(Date.UTC(2026, 0, id)).toISOString() })),
            totalPages: Math.ceil(ids.length / pageSize),
        };
    };
    const feed = createJourneyFeed([source([12, 10, 8, 6, 4, 2]), source([11, 9, 7, 5, 3, 1])]);
    const first = feed.next();
    assert.equal(feed.next(), first);
    assert.deepEqual((await first).items.map(({ id }) => id), [12, 11, 10, 9, 8]);
    assert.deepEqual(pages, [[12, 1, 5], [11, 1, 5]]);
    assert.deepEqual((await feed.next()).items.map(({ id }) => id), [7, 6, 5, 4, 3]);
    const last = await feed.next();
    assert.deepEqual(last.items.map(({ id }) => id), [2, 1]);
    assert.equal(last.hasMore, false);
});

test('journey retries a failed page without repeating or dropping records', async () => {
    let shouldFail = true;
    const feed = createJourneyFeed([async ({ page }) => {
        if (page === 2 && shouldFail) {
            shouldFail = false;
            throw new Error('Temporary error');
        }
        return { items: page === 1 ? [{ id: 'one' }, { id: 'two' }] : [{ id: 'two' }, { id: 'three' }], totalPages: 2 };
    }]);
    await assert.rejects(feed.next(), /Temporary error/);
    const recovered = await feed.next();
    assert.deepEqual(recovered.items.map(({ id }) => id), ['one', 'two', 'three']);
    assert.equal(recovered.hasMore, false);
});
