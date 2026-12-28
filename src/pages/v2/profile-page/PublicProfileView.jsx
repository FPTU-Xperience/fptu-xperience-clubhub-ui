import { Eye } from 'lucide-react';
import ProfileHeader from './ProfileHeader';
import { ProfileOverviewStats, ProfileSidebar, ProfileTabs, useProfileTabs } from './ProfileSections';

const privateTabs = {
    journey: ['Hành trình sinh viên', 'Hành trình chỉ hiển thị trong hồ sơ cá nhân.'],
    certificates: ['Chứng chỉ hoạt động', 'Chứng chỉ chỉ hiển thị trong hồ sơ cá nhân.'],
};

function PublicProfileOverview({ overview }) {
    return (
        <>
            <ProfileOverviewStats eriNote={overview?.eriNote} clubCount={overview?.clubCount}
                clubNote={overview?.clubNote} activityCount={overview?.activityCount} activityNote={overview?.activityNote} />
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
    const { tabs, tab, selectTab } = useProfileTabs({ publicView: true });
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
                    <ProfileTabs tabs={tabs} tab={tab} selectTab={selectTab} />
                    {tab === 'overview' ? (
                        <PublicProfileOverview overview={overview} />
                    ) : (
                        <section className="v2-profile-panel">
                            <h2>{privateTabs[tab][0]}</h2>
                            <p>{privateTabs[tab][1]}</p>
                        </section>
                    )}
                </div>
            </div>
            {footer}
        </div>
    );
}
