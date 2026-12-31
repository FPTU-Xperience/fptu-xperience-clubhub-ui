import test from 'node:test';
import assert from 'node:assert/strict';
import { profileTitleLabel, profileTitlePillar, PROFILE_PILLAR_LABELS } from './profile-experience.js';

test('Personal titles preserve radar strength identity for canonical, localized and displayed values', () => {
    const rows = [
        ['Academic', 'Học tập', 'Người ham học hỏi'],
        ['Research', 'Nghiên cứu', 'Nhà nghiên cứu'],
        ['Global', 'Quốc tế', 'Công dân toàn cầu'],
        ['CultureSports', 'Thể thao & văn hóa', 'Người sống năng động'],
        ['Community', 'Cộng đồng', 'Người của Cộng đồng'],
        ['Entrepreneurship', 'Khởi nghiệp', 'Nhà khởi nghiệp'],
    ];
    for (const [id, axis, title] of rows) {
        assert.equal(PROFILE_PILLAR_LABELS[id], axis);
        for (const input of [`Thế mạnh ${id}`, `Thế mạnh ${axis}`, title]) {
            assert.equal(profileTitleLabel(`  ${input}  `), title);
            assert.equal(profileTitlePillar(`  ${input}  `), id);
        }
    }
});

test('Generic titles remain distinct from missing data and do not acquire a radar strength', () => {
    for (const [input, expected] of [
        ['Chưa khám phá', 'Người mới bắt đầu'], ['Người Toàn Diện', 'Người toàn diện'],
        [' Academic ', 'Academic'], ['Community', 'Community'], ['  Tiên phong  ', 'Tiên phong'],
        ['Thế mạnh Unknown', 'Thế mạnh Unknown'], ['Thế mạnh __proto__', 'Thế mạnh __proto__'],
        ['Thế mạnh constructor', 'Thế mạnh constructor'], [null, ''], [undefined, ''], [42, ''], ['  ', ''],
    ]) {
        assert.equal(profileTitleLabel(input), expected);
        assert.equal(profileTitlePillar(input), undefined);
    }
});
