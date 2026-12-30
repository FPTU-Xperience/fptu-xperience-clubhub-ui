import assert from 'node:assert/strict';
import test from 'node:test';
import { sessionListError } from '../src/services/activity-sessions.js';

test('session list distinguishes access, availability and registration failures', () => {
    assert.match(sessionListError({ status: 403 }), /không có quyền xem/);
    assert.match(sessionListError({ status: 404 }), /lịch điểm danh.*không khả dụng/i);
    assert.match(sessionListError({ status: 403, code: 'REGISTRATION_REQUIRED' }), /cần đăng ký/);
});

test('session list distinguishes expired login from temporary data failures', () => {
    assert.match(sessionListError({ status: 401 }), /đăng nhập lại/);
    assert.match(sessionListError({ status: 503, code: 'SOURCE_AUTHORITY_UNAVAILABLE' }), /chưa kiểm tra được quyền xem/);
    assert.match(sessionListError({ status: 503, code: 'SOURCE_SNAPSHOT_UNAVAILABLE' }), /dữ liệu điểm danh.*chưa sẵn sàng/i);
    assert.match(sessionListError(new Error('Network error')), /chưa tải được lịch điểm danh/i);
});
