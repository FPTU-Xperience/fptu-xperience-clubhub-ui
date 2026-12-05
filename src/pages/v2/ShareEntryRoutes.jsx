import { Link, Navigate, useLocation, useParams, useSearchParams } from 'react-router-dom';
import PageState from '../../components/v2/PageState';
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

export function SharedCheckInRoute() {
    const [params] = useSearchParams();
    const activityId = params.get('activityId');
    const attendancePage = /^[1-9]\d*$/.test(activityId || '') && Number.isSafeInteger(Number(activityId));
    return (
        <div className="v2-public-content">
            <h1>Điểm danh hoạt động</h1>
            <p>Mở mục Quét QR trong ứng dụng FPTU Xperience để quét mã điểm danh của ban tổ chức.</p>
            <Link className="v2-button" to={attendancePage ? `/activities/${activityId}?tab=attendance` : '/activities'}>
                {attendancePage ? 'Đến phần điểm danh' : 'Xem hoạt động'}
            </Link>
        </div>
    );
}
