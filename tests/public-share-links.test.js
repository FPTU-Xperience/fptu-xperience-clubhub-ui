import assert from 'node:assert/strict';
import test from 'node:test';
import { attendanceQrPayload, readAttendanceQr } from '../src/services/attendance-qr.js';
import { checkInShareLink, checkInSharePayload, publicShareLink } from '../src/services/public-share-links.js';

test('share links use the Mobile routes and a public HTTPS origin', () => {
    assert.equal(publicShareLink('club', 20), 'https://fptux-clubhub-ui.pages.dev/club/20');
    assert.equal(publicShareLink('activity', '101', 'https://club.example.org'), 'https://club.example.org/activity/101');
    assert.equal(publicShareLink('activity', '101', 'http://localhost:5173'), 'https://fptux-clubhub-ui.pages.dev/activity/101');
    for (const [kind, id] of [['club', '00'], ['club', 'abc'], ['activity', '9007199254740992'], ['checkin', 101]]) {
        assert.equal(publicShareLink(kind, id), null);
    }
});

test('signed attendance is stored in the fragment and still validates against the selected session', () => {
    const now = Date.parse('2026-12-02T03:00:00Z');
    const payload = attendanceQrPayload(101, { sessionId: 3, challenge: 'signed+/=?', expiresAt: new Date(now + 30000).toISOString() });
    const link = checkInShareLink(101, payload);
    const url = new URL(link);
    assert.equal(url.pathname, '/checkin');
    assert.equal(url.search, '?activityId=101');
    assert.equal(checkInSharePayload(payload), payload);
    assert.equal(checkInSharePayload(link), payload);
    assert.equal(readAttendanceQr(checkInSharePayload(link), 101, 3, now), 'signed+/=?');
    assert.throws(() => readAttendanceQr(checkInSharePayload(link), 101, 4, now), /không thuộc/);
});
