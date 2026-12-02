import test from 'node:test';
import assert from 'node:assert/strict';
import { questPages, questAction, loadStudentQuests } from '../src/services/student-quests.js';
import { filterAffairsCatalog } from '../src/pages/v2/affairs-page/affairs-catalog.js';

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
