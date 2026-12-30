import { useEffect, useId, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Trophy } from 'lucide-react';
import { ContestStandingsTable, useActivityContest } from '../activity-detail/ActivityContest';
import { mapActivityDetailItem } from '../../../pages/v2/activity-data';
import { loadClubContests } from '../../../services/student-read-api';

const phase = { LIVE: 'Đang diễn ra', UPCOMING: 'Sắp diễn ra', POSTPONED: 'Đang hoãn', COMPLETED: 'Đã kết thúc' };
const order = ['LIVE', 'UPCOMING', 'POSTPONED', 'COMPLETED'];

function ClubContestRank({ api, activityId, identity }) {
    const standings = useActivityContest(api, activityId, identity);
    return (
        <div className="activity-contest club-public-standings">
            <h3>Bảng xếp hạng</h3>
            {standings.error ? <p role="alert">Không tải được bảng xếp hạng.{' '}
                <button type="button" className="v2-button" onClick={standings.retry}>Thử lại</button>
            </p> : !standings.data ? <p className="club-public-empty" role="status">Đang tải bảng xếp hạng…</p>
                : standings.data.enabled ? <ContestStandingsTable standings={standings.data.standings} />
                : <p className="club-public-empty">Bảng xếp hạng chưa được công bố.</p>}
        </div>
    );
}

export default function ClubPublicContests({ api, clubId, sessionKey }) {
    const heading = useId();
    const identity = `${sessionKey}:${clubId}`;
    const [result, setResult] = useState(null);
    const [selection, setSelection] = useState(null);
    const [revision, setRevision] = useState(0);

    useEffect(() => {
        if (!api || !Number(clubId)) return undefined;
        let active = true;
        loadClubContests(api, clubId).then((rows) => {
            if (!active) return;
            const items = rows.map(mapActivityDetailItem)
                .filter((item) => item && item.clubId === String(clubId) && item.isInternal !== true && phase[item.status])
                .sort((left, right) => order.indexOf(left.status) - order.indexOf(right.status)
                    || (left.status === 'COMPLETED' ? Date.parse(right.endTime) - Date.parse(left.endTime)
                        : Date.parse(left.startTime) - Date.parse(right.startTime)));
            setResult({ api, identity, revision, items });
        }).catch((error) => {
            if (active) setResult({ api, identity, revision, error });
        });
        return () => { active = false; };
    }, [api, clubId, identity, revision]);

    const current = result && result.api === api && result.identity === identity && result.revision === revision ? result : null;
    const items = current?.items ?? [];
    const activity = (selection?.identity === identity && items.find((item) => item.id === selection.id)) || items[0];
    if (current?.error) return (
        <section className="club-public-panel club-public-contests" aria-labelledby={heading}>
            <h2 className="club-public-panel-title" id={heading}>Cuộc thi</h2>
            <p role="alert">{current.error.status === 403
                ? 'Tài khoản của bạn hiện không có quyền xem các cuộc thi này.'
                : 'Chưa tải được danh sách cuộc thi của CLB.'}</p>
            <button type="button" className="v2-button" onClick={() => setRevision((value) => value + 1)}>Tải lại cuộc thi</button>
        </section>
    );
    if (!activity) return null;

    return (
        <section className="club-public-panel club-public-contests" aria-labelledby={heading}>
            <div className="club-public-contests-header">
                <h2 className="club-public-panel-title" id={heading}>
                    <span className="club-public-icon"><Trophy size={19} aria-hidden="true" /></span>
                    Cuộc thi
                </h2>
                <Link className="club-public-contest-link" to={`/activities/${encodeURIComponent(activity.id)}#activity-contest`}>
                    Xem cuộc thi <ArrowUpRight size={15} aria-hidden="true" />
                </Link>
            </div>
            <div className="club-public-contests-content">
                <div className="club-public-contest-selection">
                    {items.length > 1 ? <label>Chọn cuộc thi
                        <select value={activity.id} onChange={(event) => setSelection({ identity, id: event.target.value })}>
                            {items.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
                        </select>
                    </label> : <h3>{activity.title}</h3>}
                    <span className="club-public-status">{phase[activity.status]}</span>
                </div>
                <ClubContestRank key={activity.id} api={api} activityId={activity.id} identity={identity} />
            </div>
        </section>
    );
}
