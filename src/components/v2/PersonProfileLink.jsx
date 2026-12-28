import { Link } from 'react-router-dom';
import { session } from '../../services/api';

export function isProfileUserId(value) {
    return (typeof value === 'number' || typeof value === 'string') && /^[1-9]\d*$/.test(value)
        && Number(value) <= 2_147_483_647;
}

export default function PersonProfileLink({ userId, clubId, memberId, children }) {
    if (!children || !isProfileUserId(userId)) return children;

    const fullName = typeof children === 'string' && /\p{L}/u.test(children) ? children.trim() : '';
    const search = isProfileUserId(clubId) && isProfileUserId(memberId)
        ? `?${new URLSearchParams({ clubId, memberId })}`
        : '';
    const sessionId = session.read()?.id;
    // Only keep display text the current signed-in session already saw in the list.
    const state = fullName && /^[\da-f-]{36}$/i.test(sessionId ?? '')
        ? { person: { userId: String(userId), fullName, sessionId } }
        : undefined;
    return (
        <Link className="v2-person-profile-link" to={{ pathname: `/profiles/${userId}`, search }} state={state}>
            {children}
        </Link>
    );
}
