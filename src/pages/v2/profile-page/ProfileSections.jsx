import { useId, useState } from 'react';
import { Award, BookOpenText, ChevronDown, ChevronUp, GraduationCap, LayoutGrid, Settings, Sparkles } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import DetailTabBar from '../../../components/v2/common/DetailTabBar';
import ProfileClubLogo from './ProfileClubLogo';

const VISIBLE_CLUB_COUNT = 5;
const profileTabs = [
    { id: 'overview', label: 'Tổng quan', icon: LayoutGrid },
    { id: 'journey', label: 'Hành trình', icon: BookOpenText },
    { id: 'certificates', label: 'Chứng chỉ', icon: Award },
    { id: 'settings', label: 'Cài đặt', icon: Settings },
];
export function useProfileTabs() {
    const [searchParams, setSearchParams] = useSearchParams();
    const rawTab = searchParams.get('tab');
    const certificatesRequested = searchParams.get('section') === 'certificates';
    const requestedTab = rawTab === 'evidence' ? 'journey' : rawTab ?? (certificatesRequested ? 'certificates' : null);
    const tab = profileTabs.find(({ id }) => id === requestedTab)?.id ?? 'overview';
    const selectTab = (nextTab) => {
        const next = new URLSearchParams(searchParams);
        if (certificatesRequested) next.delete('section');
        if (nextTab === 'overview') next.delete('tab');
        else next.set('tab', nextTab);
        setSearchParams(next, { replace: true });
    };
    return { tab, selectTab };
}

export function ProfileTabs({ tab, selectTab }) {
    return (
        <DetailTabBar className="v2-profile-tab-list" role="tablist" aria-label="Nội dung hồ sơ">
            {profileTabs.map(({ id, label, icon: Icon }) => (
                <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={tab === id}
                    onClick={() => selectTab(id)}
                >
                    <Icon size={17} aria-hidden="true" />
                    {label}
                </button>
            ))}
        </DetailTabBar>
    );
}

export function ProfileStat({ icon: Icon, label, value, note }) {
    return (
        <section className="v2-profile-stat">
            <Icon size={21} aria-hidden="true" />
            <span>{label}</span>
            <strong>{value}</strong>
            <small>{note}</small>
        </section>
    );
}
export function ProfileSidebar({ profile, accountName, memberships }) {
    const clubs = memberships?.data ?? [];
    const [expanded, setExpanded] = useState(false);
    const clubsId = useId();
    const visibleClubs = expanded ? clubs : clubs.slice(0, VISIBLE_CLUB_COUNT);
    const interests = Array.isArray(profile.interests) ? profile.interests : [];
    const skills = Array.isArray(profile.skills) ? profile.skills : [];
    return (
        <aside>
            <section className="v2-profile-panel v2-profile-sidebar-panel">
                <h2><GraduationCap size={17} aria-hidden="true" /> Tên tài khoản từ hệ thống</h2>
                <p className="v2-profile-real-name">{accountName || 'Chưa cập nhật'}</p>
            </section>
            <section className="v2-profile-panel v2-profile-sidebar-panel">
                <h2>Giới thiệu</h2>
                <p>{profile.about || 'Chưa thêm giới thiệu.'}</p>
            </section>
            <section className="v2-profile-panel v2-profile-sidebar-panel">
                <h2><Sparkles size={17} aria-hidden="true" /> Sở thích</h2>
                {interests.length ? (
                    <ul className="v2-profile-tags">
                        {interests.map((interest) => <li key={interest}>{interest}</li>)}
                    </ul>
                ) : <p>Chưa cập nhật sở thích.</p>}
            </section>
            <section className="v2-profile-panel">
                <h2>Kỹ năng & thế mạnh</h2>
                <ul className="v2-profile-tags">
                    {skills.map((skill) => (
                        <li key={skill}>{skill}</li>
                    ))}
                </ul>
                <p className="v2-profile-note">Thông tin do sinh viên tự cập nhật.</p>
            </section>
            <section className="v2-profile-panel">
                <h2>Câu lạc bộ đồng hành</h2>
                {!memberships && <p>Chưa có thông tin câu lạc bộ công khai.</p>}
                {memberships?.status === 'loading' && <p>Đang tải câu lạc bộ…</p>}
                {memberships?.status === 'error' && <p role="alert">Không thể tải câu lạc bộ lúc này.</p>}
                {memberships?.status === 'ready' && !clubs.length && (
                    <p>Chưa tham gia câu lạc bộ nào.</p>
                )}
                <div id={clubsId}>
                    {visibleClubs.map((club) => (
                        <div className="v2-profile-club" key={club.clubId}>
                            <ProfileClubLogo club={club} />
                            <div>
                                <strong>{club.clubName}</strong>
                                <small>{club.role}</small>
                            </div>
                        </div>
                    ))}
                </div>
                {clubs.length > VISIBLE_CLUB_COUNT && (
                    <button className="v2-button v2-profile-club-toggle" type="button" aria-expanded={expanded}
                        aria-controls={clubsId} onClick={() => setExpanded((value) => !value)}>
                        {expanded ? 'Thu gọn' : 'Xem thêm'}
                        {expanded ? <ChevronUp size={15} aria-hidden="true" /> : <ChevronDown size={15} aria-hidden="true" />}
                    </button>
                )}
            </section>
        </aside>
    );
}
