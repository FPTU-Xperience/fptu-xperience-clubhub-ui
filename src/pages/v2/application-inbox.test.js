import test from 'node:test';
import assert from 'node:assert/strict';
import { applicationInboxPage, applicationResumeUrl } from './activity-application/application-inbox.js';

test('returned application stays discoverable with its review reason and resume identity', () => {
    const row = { id: 42, clubId: 7, status: 'REVISION_REQUESTED', reviewReason: 'Cập nhật lịch tổ chức' };
    const result = applicationInboxPage({ items: [row], totalItems: 1, totalPages: 1 }, 7);
    assert.equal(result.items[0].reviewReason, row.reviewReason);
    const link = applicationResumeUrl(
        '/v2/my-clubs/TEST/reports/create?template=create-activity&clubId=7&period=SPRING2027',
        row.id,
        'semester-spring-2027',
    );
    const params = new URLSearchParams(link.split('?')[1]);
    assert.equal(params.get('applicationId'), '42');
    assert.equal(params.get('clubId'), '7');
    assert.equal(params.get('period'), 'SPRING2027');
    assert.equal(params.get('semester'), 'semester-spring-2027');
    assert.throws(() => applicationInboxPage({ ...result, items: [{ ...row, clubId: 8 }] }, 7));
    assert.throws(() => applicationInboxPage({ items: [] }, 7));
});
