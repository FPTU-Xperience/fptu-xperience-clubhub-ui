import { Navigate, useLocation, useParams, useSearchParams } from 'react-router-dom';
import PageState from '../../../components/v2/PageState';
import { isProfileUserId } from '../../../components/v2/PersonProfileLink';
import { session } from '../../../services/api';
import PersonProfileSummary from './PersonProfileSummary';

export default function PersonProfilePage({ api, viewerId }) {
    const { userId } = useParams();
    const person = useLocation().state?.person;
    const [params] = useSearchParams();
    const clubId = params.get('clubId');
    const memberId = params.get('memberId');
    if (!isProfileUserId(userId)) {
        return <div className="v2-public-content"><PageState status="empty" title="Hồ sơ không khả dụng" /></div>;
    }
    if (String(viewerId) === userId) return <Navigate replace to="/profile" />;

    const hasMembership = isProfileUserId(clubId) && isProfileUserId(memberId);
    const fallbackName = !hasMembership && person?.sessionId && person.sessionId === session.read()?.id && person.userId === userId
        ? person.fullName
        : undefined;
    return (
        <div className="v2-public-content v2-profile-page">
            <PersonProfileSummary api={api} userId={userId} viewerId={viewerId} fallbackName={fallbackName}
                clubId={hasMembership ? clubId : undefined} memberId={hasMembership ? memberId : undefined} />
        </div>
    );
}
