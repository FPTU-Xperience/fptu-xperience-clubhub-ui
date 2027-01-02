import test from 'node:test';
import assert from 'node:assert/strict';
import { refineActivityDirectory, refineClubDirectory } from '../src/pages/v2/directory-options.js';

test('recruitment filters preserve unknown status and explicit name sorting overrides recommendations', () => {
    const clubs = [{ id: '1', name: 'Zebra', isRecruiting: true }, { id: '2', name: 'Alpha', isRecruiting: false }, { id: '3', name: 'Beta', isRecruiting: null }];
    assert.deepEqual(refineClubDirectory(clubs, { recruitment: 'CLOSED' }).map(x => x.id), ['2']);
    assert.deepEqual(refineClubDirectory(clubs, { recruitment: 'UNKNOWN' }).map(x => x.id), ['3']);
    assert.deepEqual(refineClubDirectory(clubs, { sort: 'name' }, ['1']).map(x => x.id), ['2', '3', '1']);
    assert.deepEqual(clubs.map(x => x.id), ['1', '2', '3']);
});

const events = [
    { id: 'school', clubId: '', startTime: '2026-12-01T18:00:00Z', canRegister: true },
    { id: 'club', clubId: '9', isInternal: true, startTime: '2026-12-02T16:59:59Z', isRegistered: true },
    { id: 'next', clubId: '10', startTime: '2026-12-02T17:00:00Z', canRegister: false },
];
test('activity dates include both endpoints in Vietnam time and combine with eligibility and organizer', () => {
    assert.deepEqual(refineActivityDirectory(events, { from: '2026-12-02', to: '2026-12-02' }).map(x => x.id), ['school', 'club']);
    assert.deepEqual(refineActivityDirectory(events, { scope: 'campus', registration: 'open' }).map(x => x.id), ['school']);
    assert.deepEqual(refineActivityDirectory(events, { scope: 'internal' }).map(x => x.id), ['club']);
    assert.deepEqual(refineActivityDirectory(events, { scope: 'club', organizer: '9', registration: 'joined' }).map(x => x.id), ['club']);
    assert.deepEqual(refineActivityDirectory(events, { from: '2026-12-03', to: '2026-12-02' }), []);
});
test('explicit chronological sorting overrides personalized order without mutating the source', () => {
    assert.deepEqual(refineActivityDirectory(events, { sort: 'soonest' }, ['next']).map(x => x.id), ['school', 'club', 'next']);
    assert.deepEqual(refineActivityDirectory(events, { sort: 'latest' }).map(x => x.id), ['next', 'club', 'school']);
    assert.deepEqual(events.map(x => x.id), ['school', 'club', 'next']);
});

test('contest and activity views separate confirmed contests and combine with other filters', () => {
    const mixed = [...events, { ...events[1], id: 'contest', isContest: true }];
    assert.deepEqual(refineActivityDirectory(mixed, { isContest: false }).map(x => x.id), ['school', 'club', 'next']);
    assert.deepEqual(refineActivityDirectory(mixed, { isContest: true, scope: 'internal' }).map(x => x.id), ['contest']);
    assert.deepEqual(refineActivityDirectory(mixed, { isContest: true, scope: 'campus' }), []);
    assert.equal(refineActivityDirectory(mixed, {}).length, mixed.length);
});
