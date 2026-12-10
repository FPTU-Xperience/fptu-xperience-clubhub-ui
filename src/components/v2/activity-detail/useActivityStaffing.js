import { useCallback, useEffect, useState } from 'react';
import { getActivityStaffing, staffingError } from '../../../services/activity-staffing';

export default function useActivityStaffing(api, activityId, sessionKey, refreshKey) {
    const [revision, setRevision] = useState(0);
    const [result, setResult] = useState(null);
    const retry = useCallback(() => setRevision((value) => value + 1), []);

    useEffect(() => {
        if (!activityId) return undefined;
        let active = true;
        const request = { api, activityId, sessionKey, refreshKey, revision };
        getActivityStaffing(api, activityId).then(
            (data) => { if (active) setResult({ ...request, data, status: 'populated' }); },
            (error) => {
                if (active) setResult({
                    ...request,
                    data: null,
                    status: error?.code === 'ACTION_ACTIVITY_NOT_FOUND' ? 'empty' : 'error',
                    error: staffingError(error),
                });
            },
        );
        return () => { active = false; };
    }, [api, activityId, sessionKey, refreshKey, revision]);

    const current = result?.api === api && result?.activityId === activityId && result?.sessionKey === sessionKey
        ? result : null;
    const settled = current && current.refreshKey === refreshKey && current.revision === revision;
    return {
        data: current?.data ?? null,
        status: !activityId ? 'empty' : settled ? current.status : 'loading',
        error: settled ? current.error : '',
        retry,
    };
}
