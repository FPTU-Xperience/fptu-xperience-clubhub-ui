import { Link } from 'react-router-dom';

export function isProfileUserId(value) {
    return (typeof value === 'number' || typeof value === 'string') && /^[1-9]\d*$/.test(value)
        && Number(value) <= 2_147_483_647;
}

export default function PersonProfileLink({ userId, children, newTab = false }) {
    if (!children || !isProfileUserId(userId)) return children;

    return (
        <Link className="v2-person-profile-link" to={`/profiles/${userId}`}
            target={newTab ? '_blank' : undefined} rel={newTab ? 'noopener noreferrer' : undefined}>
            {children}
        </Link>
    );
}
