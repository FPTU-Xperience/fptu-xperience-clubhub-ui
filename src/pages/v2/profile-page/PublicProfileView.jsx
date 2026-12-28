import { Award, BookOpen, Eye, FolderOpen, Sparkles } from 'lucide-react';
import ProfileHeader from './ProfileHeader';
import { ProfileSidebar, ProfileStat, ProfileTabs, useProfileTabs } from './ProfileSections';

const privateTabs = {
    journey: ['Hành trình sinh viên', 'Hành trình chỉ hiển thị trong hồ sơ cá nhân.'],
    certificates: ['Chứng chỉ hoạt động', 'Chứng chỉ chỉ hiển thị trong hồ sơ cá nhân.'],
    settings: [null, 'Cài đặt chỉ hiển thị trong hồ sơ cá nhân.'],
};

function PublicProfileOverview({ memberships, overview }) {
    const unavailable = 'Chưa có dữ liệu công khai';
    return (
        <>
            <div className="v2-profile-stats">
                <ProfileStat icon={Sparkles} label="Chỉ số trải nghiệm (ERI)" value="—"
                    note={overview?.eriNote ?? unavailable} />
                <ProfileStat icon={Award} label="Xperience Point thô" value="—"
                    note={overview?.xpNote ?? unavailable} />
                <ProfileStat icon={BookOpen} label="Lượt điểm danh xác minh"
                    value={overview?.attendance ?? '—'} note={overview?.attendanceNote ?? unavailable} />
                <ProfileStat icon={FolderOpen} label="Câu lạc bộ tham gia"
                    value={overview && memberships?.status === 'ready' ? memberships.data.length : '—'}
                    note={overview ? 'Danh sách đã duyệt từ hệ thống' : unavailable} />
            </div>
            <section className="v2-profile-panel v2-profile-experience">
                <div>
                    <h2>{overview
                        ? 'Hành trình của bạn không chỉ được đo bằng điểm số.'
                        : 'Hành trình sinh viên không chỉ được đo bằng điểm số.'}</h2>
                    <p>{overview?.radarNote ?? 'Radar trải nghiệm chỉ hiển thị trong hồ sơ cá nhân.'}</p>
                </div>
            </section>
        </>
    );
}

export default function PublicProfileView({
    profile, academic, images, appearance, accountName, memberships, overview, actions, status, footer, editing, preview = false,
}) {
    const { tab, selectTab } = useProfileTabs();
    return (
        <div className="v2-public-content v2-personal-page v2-profile-page" data-guide-editing={editing}>
            <ProfileHeader profile={profile} academic={academic} images={images} appearance={appearance}
                actions={actions} showAcademicPlaceholder />
            {status}
            <section className="v2-profile-privacy-banner" role="status">
                <Eye size={18} />
                {preview ? 'Đang xem trước thông tin chia sẻ.' : 'Đang xem hồ sơ công khai.'}
                {' '}Mã sinh viên, điểm chi tiết và lịch sử riêng tư được ẩn.
            </section>
            <div className="v2-profile-columns">
                <ProfileSidebar profile={profile} accountName={accountName} memberships={memberships} />
                <div className="v2-profile-main">
                    <ProfileTabs tab={tab} selectTab={selectTab} />
                    {tab === 'overview' ? (
                        <PublicProfileOverview memberships={memberships} overview={overview} />
                    ) : (
                        <section className="v2-profile-panel">
                            {privateTabs[tab][0] && <h2>{privateTabs[tab][0]}</h2>}
                            <p>{privateTabs[tab][1]}</p>
                        </section>
                    )}
                </div>
            </div>
            {footer}
        </div>
    );
}
