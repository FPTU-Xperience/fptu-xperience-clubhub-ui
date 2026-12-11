import { useEffect, useState } from 'react';
import ActivityRewardSettings from '../../../../../components/v2/activity-detail/ActivityRewardSettings';
import ActivityContest, { useActivityContest } from '../../../../../components/v2/activity-detail/ActivityContest';

function ClubContestSettings({ api, activity, sessionKey, onContestChanged }) {
    const contest = useActivityContest(api, activity.id, sessionKey);
    return <ActivityContest api={api} activityId={activity.id} clubId={activity.clubId}
        contest={contest} settings showPrizeEditor={false} onChanged={onContestChanged} />;
}

export default function ClubPageActivitySettings({ api, clubId, sessionKey, certificates, contestMode = false, onContestChanged }) {
    const [result, setResult] = useState(null);
    const [selectedId, setSelectedId] = useState('');
    const [attempt, setAttempt] = useState(0);
    useEffect(() => {
        let active = true;
        api.getActivities(clubId).then((data) => {
            if (!Array.isArray(data)) throw new Error('Máy chủ chưa trả danh sách hoạt động hợp lệ.');
            if (active) setResult({ activities: data.filter((item) => String(item.clubId) === String(clubId)
                && item.id && String(item.status).toUpperCase() !== 'CANCELLED') });
        }).catch((error) => {
            if (active) setResult({ error: error.message });
        });
        return () => { active = false; };
    }, [api, clubId, sessionKey, attempt]);

    const activities = result?.activities ?? [];
    const selected = activities.find((item) => String(item.id) === selectedId);
    return (
        <section className="club-public-panel club-page-rewards" aria-label={contestMode ? "Giải đấu của hoạt động" : "Phần thưởng hoạt động"}>
            {!result ? <p role="status">Đang tải hoạt động…</p> : result.error ? (
                <p role="alert">{result.error}{' '}
                    <button type="button" className="v2-button" onClick={() => { setResult(null); setAttempt((value) => value + 1); }}>
                        Thử lại
                    </button>
                </p>
            ) : activities.length ? (
                <label className="club-page-rewards-picker">Hoạt động
                    <select value={selectedId} onChange={(event) => setSelectedId(event.target.value)}>
                        <option value="">Chọn hoạt động</option>
                        {activities.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
                    </select>
                </label>
            ) : <p className="club-public-empty">CLB chưa có hoạt động.</p>}
            {selected && (contestMode ? <ClubContestSettings key={selected.id} api={api} activity={selected} sessionKey={sessionKey} onContestChanged={onContestChanged} />
                : <ActivityRewardSettings key={selected.id} api={api} activity={selected} sessionKey={sessionKey} certificates={certificates} />)}
        </section>
    );
}
