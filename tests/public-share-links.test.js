import assert from 'node:assert/strict';
import test from 'node:test';
import { attendanceQrPayload, readAttendanceQr } from '../src/services/attendance-qr.js';
import { checkInShareCode, checkInShareLink, checkInSharePayload, publicShareLink } from '../src/services/public-share-links.js';

test('share links use the Mobile routes and a public HTTPS origin', () => {
    assert.equal(publicShareLink('club', 20), 'https://fptux-clubhub-ui.pages.dev/club/20');
    assert.equal(publicShareLink('activity', '101', 'https://club.example.org'), 'https://club.example.org/activity/101');
    assert.equal(publicShareLink('activity', '101', 'http://localhost:5173'), 'https://fptux-clubhub-ui.pages.dev/activity/101');
    for (const [kind, id] of [['club', '00'], ['club', 'abc'], ['activity', '9007199254740992'], ['checkin', 101]]) {
        assert.equal(publicShareLink(kind, id), null);
    }
});

test('check-in links carry an opaque code and reject malformed or untrusted URLs', () => {
    const code = 'a'.repeat(43);
    const link = checkInShareLink(101, code);
    assert.equal(link, `https://fptux-clubhub-ui.pages.dev/checkin/101?code=${code}`);
    assert.deepEqual(checkInShareCode(link), { activityId: 101, code });
    assert.throws(() => checkInShareCode(link + '&code=' + code), /không hợp lệ/);
    assert.throws(() => checkInShareCode(link.replace('fptux-clubhub-ui.pages.dev', 'other.example')), /không hợp lệ/);
});

test('legacy QR envelopes can still be read and checked against the selected session', () => {
    const now = Date.parse('2026-12-02T03:00:00Z');
    const payload = attendanceQrPayload(101, { sessionId: 3, challenge: 'signed+/=?', expiresAt: new Date(now + 30000).toISOString() });
    const link = `https://fptux-clubhub-ui.pages.dev/checkin?activityId=101#qr=${encodeURIComponent(payload)}`;
    assert.equal(checkInSharePayload(payload), payload);
    assert.equal(checkInSharePayload(link), payload);
    assert.equal(readAttendanceQr(checkInSharePayload(link), 101, 3, now), 'signed+/=?');
    assert.throws(() => readAttendanceQr(checkInSharePayload(link), 101, 4, now), /không thuộc/);
});
