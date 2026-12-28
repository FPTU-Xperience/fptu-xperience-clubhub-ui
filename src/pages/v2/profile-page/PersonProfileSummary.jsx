import { useCallback } from 'react';
import PageState from '../../../components/v2/PageState';
import useWorkspaceResource from '../club-workspace-page/tabs/useWorkspaceResource';
import { mapProfileMemberships } from '../profile-data';
import PublicProfileView from './PublicProfileView';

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
            // The member endpoint authorizes this club only.
            clubs: mapProfileMemberships([detail.member]),
        };
    }, [api, clubId, memberId]);
    const profile = useWorkspaceResource(userId, load, `${viewerId}:${clubId ?? ''}:${memberId ?? ''}`);
    const statusCode = profile.error?.status;
    const hasFallback = statusCode === 404 && Boolean(fallbackName);
    const name = profile.data?.fullName || (hasFallback ? fallbackName : '');
    if (!name) {
        const status = statusCode === 404 ? 'empty' : statusCode === 403 ? 'forbidden' : profile.status;
        return (
            <div className="v2-public-content v2-profile-page">
                <PageState status={status} onRetry={profile.retry}
                    title={statusCode === 404 ? 'Hồ sơ không khả dụng' : undefined}
                    description={statusCode === 404 ? 'Máy chủ chưa trả về hồ sơ của tài khoản này.' : undefined} />
            </div>
        );
    }

    const initials = name.trim().split(/\s+/).slice(-2).map((word) => word[0]).join('').toUpperCase();
    return (
        <PublicProfileView
            key={userId}
            profile={{
                displayName: name,
                initials,
                about: profile.data?.about,
                skills: profile.data?.skills,
                interests: profile.data?.interests,
            }}
            academic={{ campus: profile.data?.campusCode }}
            accountName={!clubId ? profile.data?.fullName : undefined}
            memberships={profile.data?.clubs?.length ? { status: 'ready', data: profile.data.clubs } : undefined}
            status={hasFallback && <p className="v2-profile-privacy-banner">Thông tin từ danh sách bạn vừa mở.</p>}
        />
    );
}
