import { useCallback } from 'react';
import PageState from '../../../components/v2/PageState';
import useWorkspaceResource from '../club-workspace-page/tabs/useWorkspaceResource';
import { campusLabel } from '../profile-options';
import ProfileAvatar from './ProfileAvatar';

export default function PersonProfileSummary({ api, userId, viewerId, fallbackName }) {
    const load = useCallback((id) => api.request(`/api/users/${id}/profile-summary`), [api]);
    const profile = useWorkspaceResource(userId, load, viewerId);
    const statusCode = profile.error?.status;
    const hasFallback = statusCode === 404 && Boolean(fallbackName);
    const name = profile.data?.fullName || (hasFallback ? fallbackName : '');
    const campus = campusLabel(profile.data?.campusCode);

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
        </div>
    );
}
