import { useEffect, useState } from 'react';

export function useAttendanceOpen(api, activityId, enabled) {
    const [result, setResult] = useState(null);
    useEffect(() => {
        if (!enabled || !api) return;
        const controller = new AbortController();
        let pending = false;
        const refresh = async () => {
            if (pending || document.hidden) return;
            pending = true;
            try {
                const value = await api.request(`/api/v2/activities/${encodeURIComponent(activityId)}/sessions?page=1&pageSize=1`, {
                    signal: controller.signal,
                });
                if (!controller.signal.aborted) setResult({ activityId, open: value?.attendanceOpen === true });
            } catch {
                if (!controller.signal.aborted) setResult({ activityId, open: false });
            } finally {
                pending = false;
            }
        };
        refresh();
        document.addEventListener('visibilitychange', refresh);
        const timer = setInterval(refresh, 15000);
        return () => {
            controller.abort();
            document.removeEventListener('visibilitychange', refresh);
            clearInterval(timer);
        };
    }, [activityId, api, enabled]);
    if (!enabled) return false;
    return result?.activityId === activityId ? result.open : undefined;
}
