import { useEffect } from 'react';
import { Link, Navigate, useLocation, useParams, useSearchParams } from 'react-router-dom';
import PageState from '../../components/v2/PageState';
import OrganizerAttendanceCode from '../../components/v2/activity-detail/OrganizerAttendanceCode';
import { isAttendanceCode } from '../../services/public-share-links';
import { useClubDirectory } from './discover-data';

export function SharedClubRoute({ api, sessionKey }) {
    const { clubId } = useParams();
    const directory = useClubDirectory(api, sessionKey);
    const club = directory.data?.find((item) => String(item.id) === clubId && item.code);
    if (club) return <Navigate replace to={`/clubs/${encodeURIComponent(club.code)}`} />;
    const status = ['populated', 'empty'].includes(directory.status) ? 'not-found' : directory.status;
    return (
        <div className="v2-public-content">
            <PageState status={status} onRetry={directory.retry} />
        </div>
    );
}

export function SharedActivityRoute() {
    const { activityId } = useParams();
    const { search } = useLocation();
    return <Navigate replace to={`/activities/${encodeURIComponent(activityId)}${search}`} />;
}

export function SharedCheckInRoute({ api }) {
    const [params] = useSearchParams();
    const location = useLocation();
    const { activityId: pathId } = useParams();
    const activityId = pathId ?? params.get('activityId');
    const attendancePage = /^[1-9]\d*$/.test(activityId || '') && Number.isSafeInteger(Number(activityId));
    const codes = params.getAll('code');
    const code = pathId && codes.length === 1 && isAttendanceCode(codes[0]) ? codes[0] : null;
    const sessionId = params.get('sessionId');
    const self = params.get('flow') === 'online';
    const validSession = sessionId == null || /^[1-9]\d*$/.test(sessionId) && Number.isSafeInteger(Number(sessionId));
    useEffect(() => {
        if (!pathId || !codes.length || window.location.pathname !== location.pathname) return;
        const clean = new URL(window.location.href);
        if (clean.searchParams.has('code')) {
            clean.searchParams.delete('code');
            window.history.replaceState(window.history.state, '', clean);
        }
    }, [pathId, codes.length, location.pathname, location.key]);
    return (
        <div className="v2-public-content">
            <h1>Xác nhận điểm danh</h1>
            {(!attendancePage || !validSession || (codes.length > 0 && !code)) &&
                <p role="alert">Liên kết điểm danh không hợp lệ. Hãy quét lại mã cá nhân.</p>}
            {!pathId && location.hash && <p role="alert">Mã dùng chung đã hết hiệu lực. Lấy mã cá nhân trong tab Điểm danh.</p>}
            <Link
                className="v2-button"
                to={attendancePage ? `/activities/${activityId}?tab=attendance` : '/activities'}
            >
                {attendancePage ? 'Đến phần điểm danh' : 'Xem hoạt động'}
            </Link>
            {self && attendancePage && <p>Mở mục Quét QR trên ứng dụng bằng tài khoản đã đăng ký hoạt động.</p>}
            {!self && pathId && attendancePage && validSession && (!codes.length || code) && (
                <div className="v2-activity-profile-panel">
                    <OrganizerAttendanceCode key={location.key} api={api} activityId={Number(activityId)}
                        sessionId={sessionId === null ? undefined : Number(sessionId)} initialCode={code} />
                </div>
            )}
        </div>
    );
}
