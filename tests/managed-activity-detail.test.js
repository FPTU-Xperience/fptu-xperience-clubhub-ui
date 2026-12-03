import test from 'node:test';
import assert from 'node:assert/strict';
import { loadManagedActivityDetail, loadStudentActivityDetail } from '../src/services/student-read-api.js';

test('CTSV detail uses the authenticated management projection and independently authorized gallery', async () => {
    const calls = [];
    const api = {
        getActivity: async id => { calls.push(`staff:${id}`); return { id, publicationStatus: 'DRAFT' }; },
        request: async path => { calls.push(path); return { items: [{ id: 1, title: 'Plan' }], availability: 'AVAILABLE' }; },
    };
    const row = await loadManagedActivityDetail(api, 1199);
    assert.deepEqual(calls, ['staff:1199', '/api/activities/1199/resources']);
    assert.equal(row.publicationStatus, 'DRAFT');
    assert.equal(row.resources[0].title, 'Plan');
    assert.equal(row.resourceAvailability, 'AVAILABLE');
});

test('student source remains separate; denied galleries never produce resources, and session expiry propagates', async () => {
    const calls = [];
    const api = { request: async path => {
        calls.push(path);
        if (path === '/api/v2/activities/9') return { id: 9, publicationStatus: 'PUBLISHED' };
        throw Object.assign(new Error('Denied'), { status: 403 });
    } };
    const row = await loadStudentActivityDetail(api, 9);
    assert.deepEqual(calls, ['/api/v2/activities/9', '/api/activities/9/resources']);
    assert.equal(row.resources, null);
    assert.equal(row.resourceAvailability, 'ACCESS_DENIED');
    await assert.rejects(() => loadManagedActivityDetail({ getActivity: async () => { throw Object.assign(new Error('Forbidden'), { status: 403 }); }, request: async () => { throw new Error('Must not read gallery'); } }, 9), { status: 403 });
    await assert.rejects(() => loadManagedActivityDetail({ getActivity: async () => ({ id: 9 }), request: async () => { throw Object.assign(new Error('Expired'), { status: 401 }); } }, 9), { status: 401 });
});
