// Codes and base points follow ExperienceScoringCalculator.
export const EFFORT_TIERS = [
    ['T1', 'Tối đa 2 giờ', 10],
    ['T2', 'Khoảng nửa ngày', 25],
    ['T3', '8–30 giờ', 60],
    ['T4', '30–100 giờ', 150],
    ['T5', 'Dự án cả học kỳ', 400],
];

export const effortTierOptions = EFFORT_TIERS.map(([id, label, points]) => [id, `${label} · ${points} điểm nền`]);
