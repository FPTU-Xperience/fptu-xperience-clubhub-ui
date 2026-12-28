import { useEffect, useState } from 'react';
import { availableMissionActivities } from '../../../services/mission-availability';
import { loadStudentActivityFeed } from '../../../services/student-read-api';

export default function useMissionAvailability(api, { enabled, clubId, revision }) {
    const [state, setState] = useState(null);

    useEffect(() => {
        if (!enabled) return undefined;
        let controller;
        const key = { api, clubId, revision };
        const load = () => {
            controller?.abort();
            controller = new AbortController();
            const { signal } = controller;
            return loadStudentActivityFeed(api, clubId, { signal }).then(
                ({ items }) => { if (!signal.aborted) setState({ ...key, items }); },
                (error) => { if (!signal.aborted) setState({ ...key, error: error.message || 'Chưa kiểm tra được đăng ký hoạt động.' }); },
            );
        };
        void load();
        window.addEventListener('focus', load);
        return () => {
            controller?.abort();
            window.removeEventListener('focus', load);
        };
    }, [api, clubId, enabled, revision]);

    if (!enabled) return { loading: false };
    if (state?.api !== api || state.clubId !== clubId || state.revision !== revision) return { loading: true };
    return { availability: state.items && availableMissionActivities(state.items), loading: false, error: state.error };
}
