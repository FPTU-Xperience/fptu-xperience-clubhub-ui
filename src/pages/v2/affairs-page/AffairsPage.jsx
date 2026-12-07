import CampusRewardCatalog from './CampusRewardCatalog';
import { Outlet, useSearchParams } from 'react-router-dom';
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
        adminHash: '/ctsv/activities?view=school',
    },
    quests: {
        title: 'Nhiệm vụ cấp trường',
        adminHash: '/ctsv/activities?view=quests',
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
    const [params, setParams] = useSearchParams();
    const rewards = section === 'quests' && params.get('view') === 'rewards';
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
            {section === 'quests' && (
                <nav className="v2-tabs" aria-label="Nội dung nhiệm vụ cấp trường">
                    <button type="button" className={!rewards ? 'active' : ''} aria-pressed={!rewards} onClick={() => setParams({})}>Nhiệm vụ</button>
                    <button type="button" className={rewards ? 'active' : ''} aria-pressed={rewards} onClick={() => setParams({ view: 'rewards' })}>Phần thưởng</button>
                </nav>
            )}
            {rewards && <CampusRewardCatalog />}
            {!rewards && section !== 'admin' && (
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
