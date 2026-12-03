import CampusRewardCatalog from './CampusRewardCatalog';
import { Outlet } from 'react-router-dom';
import PageState from '../../../components/v2/PageState';
import { getAdminSectionUrl, isAffairsViewer } from '../affairs-access';
import { useAuth } from '../../../context/AuthContext';
import AffairsCatalog from './AffairsCatalog';
import '../../../components/v2/directory-filter/DirectoryFilters.scss';

export function AffairsAccess({ user }) {
    return isAffairsViewer(user) ? (
        <Outlet />
    ) : (
        <div className="v2-public-content">
            <PageState status="forbidden" />
        </div>
    );
}

const sections = {
    activities: {
        title: 'Hoạt động cấp trường',
        description: 'Theo dõi lịch hoạt động, bản nháp và các chương trình dành cho sinh viên tại cơ sở.',
        emptyTitle: 'Mở quản lý hoạt động tại FPTUX Admin',
        emptyDescription:
            'Bạn có thể xem hoạt động đang hiển thị trên ClubHub hoặc chuyển sang FPTUX Admin để điều phối hoạt động.',
        adminHash: '/ctsv/activities?view=school',
        adminLabel: 'Quản lý hoạt động ↗',
        link: '/activities?scope=campus',
        linkLabel: 'Xem hoạt động cấp trường',
    },
    rewards: {
        title: 'Phần thưởng cấp trường',
        description: 'Khám phá nhiệm vụ, theo dõi lượt tham gia và những đóng góp đã được xác minh.',
        emptyTitle: 'Mở quản lý phần thưởng tại FPTUX Admin',
        emptyDescription: 'Danh mục nhiệm vụ, chiến dịch và chính sách thưởng được quản trị tập trung tại FPTUX Admin.',
        adminHash: '/ctsv/activities?view=quests',
        adminLabel: 'Quản lý nhiệm vụ & phần thưởng ↗',
        link: '/quests',
        linkLabel: 'Xem nhiệm vụ và tiến độ tham gia',
    },
    admin: {
        title: 'Trang quản trị',
        description: 'Xét duyệt hồ sơ và thực hiện nghiệp vụ quản lý tại FPTUX Admin.',
        emptyTitle: 'Liên kết trang quản trị chưa khả dụng',
        emptyDescription: 'Bạn có thể tiếp tục truy cập FPTUX Admin bằng địa chỉ do nhà trường cung cấp.',
        adminHash: '',
        adminLabel: 'Mở FPTUX Admin ↗',
    },
};

export default function AffairsPage({ section }) {
    const { api, user } = useAuth();
    const content = sections[section];
    const adminUrl = getAdminSectionUrl(content.adminHash, {
        override: import.meta.env.VITE_ADMIN_APP_URL,
        development: import.meta.env.DEV,
    });
    return (
        <div className="v2-public-content v2-activities-page v2-affairs-page">
            <header className="v2-page-heading">
                <h1 className="v2-page-heading-title">{content.title}</h1>
                {section === 'admin' && <p>{content.description}</p>}
            </header>
            {section === 'admin' && (
                <div className="affairs-page-actions">
                    {adminUrl ? (
                        <a className="v2-button primary" href={adminUrl} target="_blank" rel="noopener noreferrer">
                            {content.adminLabel}
                        </a>
                    ) : (
                        <PageState status="empty" title={content.emptyTitle} description={content.emptyDescription} />
                    )}
                </div>
            )}
            {section === 'rewards' && <CampusRewardCatalog />}
            {section === 'activities' && (
                <AffairsCatalog
                    key={`${user?.id}:${section}`}
                    api={api}
                    sessionKey={user?.id}
                    section={section}
                    adminUrl={adminUrl}
                    campusCode={user?.campusCode}
                />
            )}
        </div>
    );
}
