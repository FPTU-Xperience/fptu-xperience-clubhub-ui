export const CLUB_CATEGORY_LABELS = {
    SPORTS: 'Thể thao',
    ARTS: 'Nghệ thuật',
    ACADEMIC: 'Học thuật',
    VOLUNTEER: 'Tình nguyện',
    TECHNOLOGY: 'Công nghệ',
    OTHER: 'Khác',
};

export const CLUB_PAGE_FIELDS = [
    { name: 'name', label: 'Tên CLB', maxLength: 200, required: true },
    { name: 'category', label: 'Lĩnh vực', options: CLUB_CATEGORY_LABELS },
    { name: 'tagline', label: 'Giới thiệu ngắn', maxLength: 160 },
    { name: 'description', label: 'Giới thiệu CLB', maxLength: 1000, multiline: true },
    { name: 'contactEmail', label: 'Email liên hệ', type: 'email', maxLength: 200 },
    { name: 'contactPhone', label: 'Số điện thoại', type: 'tel', maxLength: 20 },
    {
        name: 'websiteUrl',
        label: 'Website chính thức',
        type: 'url',
        maxLength: 500,
        placeholder: 'https://…',
        hint: 'Liên kết HTTPS công khai của CLB.',
    },
    {
        name: 'socialUrl',
        label: 'Trang mạng xã hội',
        type: 'url',
        maxLength: 500,
        placeholder: 'https://…',
        hint: 'Fanpage hoặc trang cộng đồng chính thức; dùng HTTPS.',
    },
    {
        name: 'membershipRequirements',
        label: 'Điều kiện và cách tham gia',
        maxLength: 3000,
        multiline: true,
        hint: 'Nêu đối tượng, kỹ năng cần có, cam kết thời gian và quy trình gia nhập.',
    },
    {
        name: 'rules',
        label: 'Nội quy CLB',
        maxLength: 12000,
        multiline: true,
        hint: 'Nội quy công khai cho người tìm hiểu và người đăng ký. Viết rõ quyền lợi, trách nhiệm, điểm danh, ứng xử và cách xử lý vi phạm. Có thể đánh số từng mục và xuống dòng.',
    },
    { name: 'scheduleLabel', label: 'Lịch sinh hoạt', maxLength: 500, multiline: true },
    { name: 'expectedLocation', label: 'Địa điểm sinh hoạt', maxLength: 500 },
    { name: 'majorEvents', label: 'Sự kiện lớn dự kiến', maxLength: 2000, multiline: true },
    { name: 'equipmentNeeds', label: 'Thiết bị cần thiết', maxLength: 1000, multiline: true },
    {
        name: 'advisorNeeded',
        label: 'Nhu cầu cố vấn',
        options: { false: 'Chưa cần cố vấn', true: 'Cần cố vấn hoặc người hướng dẫn' },
    },
];

export const CLUB_PAGE_TABS = [
    { id: 'general', label: 'Thông tin chung', fields: ['name', 'category'] },
    { id: 'description', label: 'Giới thiệu', fields: ['tagline', 'description'] },
    { id: 'contact', label: 'Liên hệ', fields: ['contactEmail', 'contactPhone', 'websiteUrl', 'socialUrl'] },
    { id: 'membership', label: 'Tham gia & nội quy', fields: ['membershipRequirements', 'rules'] },
    { id: 'schedule', label: 'Lịch sinh hoạt', fields: ['scheduleLabel'] },
    {
        id: 'additional',
        label: 'Thông tin bổ sung',
        fields: ['expectedLocation', 'majorEvents', 'equipmentNeeds', 'advisorNeeded'],
    },
];
