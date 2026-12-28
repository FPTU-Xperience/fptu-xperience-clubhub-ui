import { useCallback } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import PageState from '../../../components/v2/PageState';
import { isProfileUserId } from '../../../components/v2/PersonProfileLink';
import useWorkspaceResource from '../club-workspace-page/tabs/useWorkspaceResource';
import { campusLabel } from '../profile-options';
import ProfileAvatar from './ProfileAvatar';

function PersonProfileSummary({ api, userId, viewerId }) {
    const load = useCallback((id) => api.request(`/api/users/${id}/profile-summary`), [api]);
    const profile = useWorkspaceResource(userId, load, viewerId);
    const unavailable = profile.error?.status === 404 || profile.error?.status === 403;
    const name = profile.data?.fullName;
    const campus = campusLabel(profile.data?.campusCode);
    const initials = name?.trim().split(/\s+/).slice(-2).map((word) => word[0]).join('').toUpperCase();

    return (
        <div className="v2-public-content v2-person-profile">
            <PageState status={unavailable ? 'empty' : profile.status === 'ready' ? 'populated' : profile.status}
                onRetry={profile.retry} title={unavailable ? 'Hồ sơ không khả dụng' : undefined}
                description={unavailable ? 'Tài khoản không tồn tại hoặc không còn hoạt động.' : undefined}>
                {profile.status === 'ready' && (
                    <header className="v2-page-heading">
                        <ProfileAvatar large profile={{ initials }} />
                        <h1 className="v2-page-heading-title">{name}</h1>
                        {campus && <p>{campus}</p>}
                    </header>
                )}
            </PageState>
        </div>
    );
}

export default function PersonProfilePage({ api, viewerId }) {
    const { userId } = useParams();
    if (!isProfileUserId(userId)) {
        return <div className="v2-public-content"><PageState status="empty" title="Hồ sơ không khả dụng" /></div>;
    }
    if (String(viewerId) === userId) return <Navigate replace to="/profile" />;

    return <PersonProfileSummary api={api} userId={userId} viewerId={viewerId} />;
}
