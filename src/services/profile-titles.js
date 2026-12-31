const ROWS = [
  { id: 'Academic', axis: 'Học tập', label: 'Người ham học hỏi' },
  { id: 'Research', axis: 'Nghiên cứu', label: 'Nhà nghiên cứu' },
  { id: 'Global', axis: 'Quốc tế', label: 'Công dân toàn cầu' },
  { id: 'CultureSports', axis: 'Thể thao & văn hóa', label: 'Người sống năng động' },
  { id: 'Community', axis: 'Cộng đồng', label: 'Người của Cộng đồng' },
  { id: 'Entrepreneurship', axis: 'Khởi nghiệp', label: 'Nhà khởi nghiệp' },
];

const ALIASES = {
  'Chưa khám phá': 'Người mới bắt đầu',
  'Người Toàn Diện': 'Người toàn diện',
};

const LABELS = {};
const PILLARS = {};

for (const row of ROWS) {
  LABELS['Thế mạnh ' + row.id] = row.label;
  LABELS['Thế mạnh ' + row.axis] = row.label;
  PILLARS['Thế mạnh ' + row.id] = row.id;
  PILLARS['Thế mạnh ' + row.axis] = row.id;
  PILLARS[row.label] = row.id;
}

export function profileTitleLabel(title) {
  if (typeof title !== 'string') return '';
  const trimmed = title.trim();
  if (trimmed.length === 0) return '';
  if (Object.prototype.hasOwnProperty.call(ALIASES, trimmed)) return ALIASES[trimmed];
  if (Object.prototype.hasOwnProperty.call(LABELS, trimmed)) return LABELS[trimmed];
  return trimmed;
}

export function profileTitlePillar(title) {
  if (typeof title !== 'string') return undefined;
  const trimmed = title.trim();
  if (trimmed.length === 0) return undefined;
  if (Object.prototype.hasOwnProperty.call(ALIASES, trimmed)) return undefined;
  if (Object.prototype.hasOwnProperty.call(PILLARS, trimmed)) return PILLARS[trimmed];
  return undefined;
}
