import '../../src/pages/v2/club-workspace-page/ClubWorkspacePage.scss';
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import ClubPagePreview from '../../src/pages/v2/club-workspace-page/tabs/club-page/ClubPagePreview';
import ClubPageInfoModal from '../../src/pages/v2/club-workspace-page/tabs/club-page/ClubPageInfoModal';
import '../../src/styles/index.scss';
import '../../src/pages/v2/V2App.scss';
import '../../src/pages/v2/club-workspace-page/tabs/ClubPageTab.scss';
const sample = {
    id: 99999,
    name: 'CLB kiểm thử giao diện',
    code: 'QA-PROFILE',
    category: 'TECHNOLOGY',
    campusCode: 'HAN',
    description:
        'Dữ liệu mẫu để kiểm tra cách hiển thị thông tin CLB và trình chỉnh sửa. Trang này không kết nối hoặc ghi vào API.',
    tagline: 'Cùng thực hành, chia sẻ và xây dựng sản phẩm.',
    membershipRequirements:
        'Dành cho sinh viên quan tâm đến công nghệ.\nKhông yêu cầu kinh nghiệm trước khi tham gia.\nĐăng ký hồ sơ và tham gia buổi làm quen cùng CLB.',
    rules: '1. Tôn trọng các thành viên và giữ thái độ hợp tác.\n\n2. Chủ động thông báo khi không thể tham gia buổi sinh hoạt.\n\n3. Tôn trọng bản quyền và bảo vệ thông tin của thành viên.\n\n4. Trao đổi với ban chủ nhiệm khi cần hỗ trợ hoặc phản ánh vấn đề.',
    websiteUrl: 'https://example.test/club',
    socialUrl: 'https://social.example.test/club',
    contactEmail: 'club@example.test',
    contactPhone: '',
    scheduleLabel: 'Thứ bảy · 09:00–11:00',
    expectedLocation: 'Phòng sinh hoạt CLB',
    majorEvents: 'Workshop thực hành và ngày giới thiệu sản phẩm.',
    advisorNeeded: false,
};
function Fixture() {
    const [club, setClub] = useState(sample);
    const [open, setOpen] = useState(false);
    return (
        <main
            className="v2-app v2-app--workspace v2-production-workspace v2-workspace-section v2-club-page-editor"
            style={{ display: 'block', padding: 24, maxWidth: 1180, margin: 'auto' }}
        >
            <p role="note">Kiểm thử UI với dữ liệu mẫu · không ghi dữ liệu vào API</p>
            <ClubPagePreview club={club} manager canMedia={false} onEdit={() => setOpen(true)} />
            {open && (
                <ClubPageInfoModal
                    club={club}
                    saving={false}
                    onClose={() => setOpen(false)}
                    onPreview={(draft) => {
                        setClub({ ...club, ...draft });
                        setOpen(false);
                    }}
                />
            )}
        </main>
    );
}
createRoot(document.getElementById('root')).render(<Fixture />);
