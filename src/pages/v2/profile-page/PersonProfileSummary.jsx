import { useCallback } from 'react';
import PageState from '../../../components/v2/PageState';
import useWorkspaceResource from '../club-workspace-page/tabs/useWorkspaceResource';
import { campusLabel } from '../profile-options';
import ProfileAvatar from './ProfileAvatar';

export default function PersonProfileSummary({ api, userId, viewerId, fallbackName, clubId, memberId }) {
    const load = useCallback(async (id) => {
        if (!clubId || !memberId) return api.request(`/api/users/${id}/profile-summary`);

        const detail = await api.getClubMember(clubId, memberId, { historyPage: 1, historyPageSize: 1 });
        if (String(detail?.member?.userId) !== String(id)) {
            throw Object.assign(new Error('Hồ sơ thành viên không khớp với tài khoản.'), { status: 404 });
        }
        const current = detail.currentProfile?.profile;
        return {
            fullName: detail.member.fullName,
            campusCode: detail.member.campusCode,
            about: current?.about,
            skills: current?.skills,
            interests: current?.interests,
        };
    }, [api, clubId, memberId]);
    const profile = useWorkspaceResource(userId, load, `${viewerId}:${clubId ?? ''}:${memberId ?? ''}`);
    const statusCode = profile.error?.status;
    const hasFallback = statusCode === 404 && Boolean(fallbackName);
    const name = profile.data?.fullName || (hasFallback ? fallbackName : '');
    const campus = campusLabel(profile.data?.campusCode);
    const about = profile.data?.about;
    const topics = [
        ['Kỹ năng', profile.data?.skills],
        ['Sở thích', profile.data?.interests],
    ];

    if (!name) {
        const status = statusCode === 404 ? 'empty' : statusCode === 403 ? 'forbidden' : profile.status;
        return <PageState status={status} onRetry={profile.retry}
            title={statusCode === 404 ? 'Hồ sơ không khả dụng' : undefined}
            description={statusCode === 404 ? 'Máy chủ chưa trả về hồ sơ của tài khoản này.' : undefined} />;
    }

    const initials = name.trim().split(/\s+/).slice(-2).map((word) => word[0]).join('').toUpperCase();
    return (
        <div className="v2-person-profile">
            <header className="v2-page-heading">
                <ProfileAvatar large profile={{ initials }} />
                <h1 className="v2-page-heading-title">{name}</h1>
                {campus && <p>{campus}</p>}
                {hasFallback && <p>Thông tin từ danh sách bạn vừa mở.</p>}
            </header>
            {about && (
                <section className="v2-profile-panel">
                    <h2>Giới thiệu</h2>
                    <p>{about}</p>
                </section>
            )}
            {topics.map(([title, items]) => Array.isArray(items) && items.length > 0 && (
                <section className="v2-profile-panel" key={title}>
                    <h2>{title}</h2>
                    <ul className="v2-profile-tags">{items.map((item, index) => <li key={index}>{item}</li>)}</ul>
                </section>
            ))}
        </div>
    );
}
