import assert from 'node:assert/strict';
import test from 'node:test';
import { unavailableRegistrationMessage } from './activity-registration-feedback.js';

test('registration feedback shows confirmed blockers and omits unconfirmed eligibility', () => {
    const registrationBlockers = ['REGISTRATION_ELIGIBILITY_UNCONFIRMED', 'ACTIVITY_FULL', 'REGISTRATION_NOT_OPEN'];
    assert.equal(unavailableRegistrationMessage({ registrationBlockers, registrationOpensAt: '2026-12-12T03:00:00Z' }),
        'Đăng ký sẽ mở lúc 10:00 12/12/26.');
    assert.equal(unavailableRegistrationMessage({ registrationBlockers: ['ACTIVITY_FULL'] }), '');
    assert.equal(unavailableRegistrationMessage({ registrationBlockers: [registrationBlockers[0]] }), '');
});

test('registration feedback uses available schedule data on older responses', () => {
    const now = Date.parse('2026-12-12T03:00:00Z');
    assert.equal(unavailableRegistrationMessage({ status: 'POSTPONED' }, now), 'Hoạt động đang tạm hoãn.');
    assert.equal(unavailableRegistrationMessage({ isEligible: false, status: 'UPCOMING' }, now), '');
    assert.equal(unavailableRegistrationMessage({ status: 'LIVE', startTime: '2026-12-12T01:00:00Z' }, now),
        'Hoạt động đã bắt đầu và không còn nhận đăng ký.');
});
