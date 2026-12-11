import assert from 'node:assert/strict';
import test from 'node:test';
import { readClubRuleItems, writeClubRuleItems } from './club-rule-items.js';

test('club rules preserve legacy paragraphs and round-trip titled items', () => {
    const legacy = 'Tham dự đúng giờ.\n\nThông báo trước nếu vắng.';
    const original = [{ title: '', description: legacy }];
    assert.deepEqual(readClubRuleItems(legacy), original);
    assert.equal(writeClubRuleItems(original), legacy);
    const items = [...original, { title: 'Ứng xử', description: 'Tôn trọng các thành viên.\n## Ví dụ ghi chú' }];
    assert.deepEqual(readClubRuleItems(writeClubRuleItems(items)), items);
    assert.equal(writeClubRuleItems([{ title: ' ', description: '' }]), '');
});
