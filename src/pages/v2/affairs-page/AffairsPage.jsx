import CampusRewardCatalog from './CampusRewardCatalog';
import { ArrowUpRight, Gift, Trophy } from 'lucide-react';
import { Outlet, useSearchParams } from 'react-router-dom';
import PageState from '../../../components/v2/PageState';
import DetailTabBar from '../../../components/v2/common/DetailTabBar';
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
    const adminUrl = getAdminSectionUrl(rewards ? '/ctsv/activities?view=rewards' : content.adminHash, {
        override: import.meta.env.VITE_ADMIN_APP_URL,
        development: import.meta.env.DEV,
    });
    return (
        <div className="v2-public-content v2-activities-page v2-affairs-page">
            <header className="v2-page-heading affairs-page-heading">
                <div>
                    <h1 className="v2-page-heading-title">{rewards ? 'Phần thưởng cấp trường' : content.title}</h1>
                    {content.description && <p>{content.description}</p>}
                </div>
                {adminUrl && (rewards || section === 'activities') && (
                    <a className="v2-button affairs-header-link" href={adminUrl} target="_blank" rel="noopener noreferrer">
                        Quản lý ở Admin <ArrowUpRight size={16} aria-hidden="true" />
                    </a>
                )}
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
                <DetailTabBar as="nav" aria-label="Nội dung cấp trường">
                    <button type="button" aria-pressed={!rewards} onClick={() => { if (rewards) setParams({}); }}>
                        <Trophy size={17} aria-hidden="true" /> Nhiệm vụ
                    </button>
                    <button type="button" aria-pressed={rewards} onClick={() => { if (!rewards) setParams({ view: 'rewards' }); }}>
                        <Gift size={17} aria-hidden="true" /> Phần thưởng
                    </button>
                </DetailTabBar>
            )}
            {rewards && <CampusRewardCatalog adminUrl={adminUrl} />}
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
