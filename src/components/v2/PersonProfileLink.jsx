import { Link } from 'react-router-dom';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { api, session } from '../../services/api';
import PersonProfileSummary from '../../pages/v2/profile-page/PersonProfileSummary';
import V2Modal from './common/modal/V2Modal';

export function isProfileUserId(value) {
    return (typeof value === 'number' || typeof value === 'string') && /^[1-9]\d*$/.test(value)
        && Number(value) <= 2_147_483_647;
}

export default function PersonProfileLink({ userId, children, preview = false }) {
    const [open, setOpen] = useState(false);
    if (!children || !isProfileUserId(userId)) return children;

    const fullName = typeof children === 'string' && /\p{L}/u.test(children) ? children.trim() : '';
    if (preview) {
        return (
            <>
                <button type="button" className="v2-person-profile-link" onClick={() => setOpen(true)}>
                    {children}
                </button>
                {open && createPortal(
                    <V2Modal title="Hồ sơ" onClose={() => setOpen(false)}>
                        <PersonProfileSummary api={api} userId={userId} fallbackName={fullName} />
                    </V2Modal>,
                    document.body,
                )}
            </>
        );
    }

    const sessionId = session.read()?.id;
    // Only keep display text the current signed-in session already saw in the list.
    const state = fullName && /^[\da-f-]{36}$/i.test(sessionId ?? '')
        ? { person: { userId: String(userId), fullName, sessionId } }
        : undefined;
    return (
        <Link className="v2-person-profile-link" to={`/profiles/${userId}`} state={state}>
            {children}
        </Link>
    );
}
