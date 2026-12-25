import { useEffect, useState } from 'react';
import { ArrowUpRight, CalendarDays, RefreshCw, Trophy } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import ActivityCard from '../../../components/v2/activity-card/ActivityCard';
import DetailTabBar from '../../../components/v2/common/DetailTabBar';
import { EmptyState } from '../../../components/v2/DiscoveryLayout';
import PageState from '../../../components/v2/PageState';
import { loadMyContestStandings } from '../../../services/student-contests';
import { mapMyActivitySchedule, useMyActivityHistory } from '../activity-data';
import PersonalPageHeading from './PersonalPageHeading';
import './PersonalPages.scss';

const scoreFormat = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 4 });

function ActivitySchedule({ history }) {
    const navigate = useNavigate();
    const activities = mapMyActivitySchedule(history);
    if (!activities.length) return (
        <EmptyState title="Chưa có hoạt động sắp tới" text="Hoạt động đang diễn ra và sắp tới sẽ xuất hiện sau khi bạn đăng ký.">
            <Link className="v2-button" to="/activities">Khám phá hoạt động</Link>
        </EmptyState>
    );
    return [['LIVE', 'Đang diễn ra'], ['UPCOMING', 'Sắp diễn ra']].map(([status, label]) => {
        const group = activities.filter((activity) => activity.status === status);
        if (!group.length) return null;
        return (
            <section key={status} className="v2-schedule-group" aria-label={label}>
                <h2>{label}</h2>
                <div className="v2-activity-list">
                    {group.map((activity) => (
                        <ActivityCard key={activity.scheduleKey} activity={activity} onOpen={item => navigate(`/activities/${item.id}`)} variant="schedule" />
                    ))}
                </div>
            </section>
        );
    });
}

function ContestSchedule({ api, userId, history }) {
    const [result, setResult] = useState(null);
    const [revision, setRevision] = useState(0);
    const refresh = () => setRevision((value) => value + 1);

    useEffect(() => {
        let active = true;
        loadMyContestStandings(api, history, userId).then(
            (data) => { if (active) setResult({ ...data, history, revision }); },
            () => { if (active) setResult({ contests: [], failed: 1, history, revision }); },
        );
        return () => { active = false; };
    }, [api, userId, history, revision]);

    if (!result || result.history !== history || result.revision !== revision)
        return <PageState status="loading" title="Đang tải thứ hạng của bạn" description="Đang tải các cuộc thi bạn đã tham gia." />;

    const { contests, failed } = result;
    if (!contests.length) return failed ? (
        <PageState status="error" title="Chưa tải được kết quả cuộc thi" description="Hãy thử lại để xem thứ hạng của bạn." onRetry={refresh} />
    ) : (
        <EmptyState title="Bạn chưa tham gia cuộc thi nào" text="Thứ hạng sẽ xuất hiện tại đây khi ban tổ chức cập nhật kết quả.">
            <Link className="v2-button" to="/activities">Khám phá hoạt động</Link>
        </EmptyState>
    );

    return (
        <section aria-label="Thứ hạng cuộc thi của tôi">
            <div className="v2-my-contests-heading">
                <h2>Cuộc thi đã tham gia</h2>
                <button className="v2-button" type="button" onClick={refresh}>
                    <RefreshCw size={16} aria-hidden="true" /> Cập nhật thứ hạng
                </button>
            </div>
            {failed > 0 && <p role="status">Một số cuộc thi chưa tải được kết quả. Bạn có thể cập nhật lại.</p>}
            <ul className="v2-my-contests-list">
                {contests.map((contest) => (
                    <li key={contest.id}>
                        <div className="v2-my-contest-rank">
                            <Trophy size={18} aria-hidden="true" />
                            <strong>{contest.rank !== null ? `Hạng ${contest.rank}`
                                : contest.finalized ? 'Không có thứ hạng' : 'Chưa xếp hạng'}</strong>
                            {contest.score !== null && <span>{scoreFormat.format(contest.score)} điểm</span>}
                        </div>
                        <div className="v2-my-contest-info">
                            <h3>{contest.title}</h3>
                            <p>{[contest.clubName, contest.finalized ? 'Đã chốt kết quả' : 'Bảng xếp hạng tạm thời'].filter(Boolean).join(' · ')}</p>
                        </div>
                        <Link to={`/activities/${contest.id}?tab=contest`} aria-label={`Xem bảng xếp hạng ${contest.title}`}>
                            Bảng xếp hạng <ArrowUpRight size={16} aria-hidden="true" />
                        </Link>
                    </li>
                ))}
            </ul>
        </section>
    );
}

export function MySchedulePage({ api, sessionKey, userId }) {
    const result = useMyActivityHistory(api, sessionKey);
    const [params, setParams] = useSearchParams();
    const contests = params.get('view') === 'contests';
    const select = (showContests) => {
        const next = new URLSearchParams(params);
        if (showContests) next.set('view', 'contests');
        else next.delete('view');
        setParams(next);
    };

    return (
        <div className="v2-public-content v2-personal-page v2-my-schedule-page">
            <PersonalPageHeading
                title="Lịch trình của tôi"
                description="Xem lịch hoạt động và theo dõi thứ hạng các cuộc thi bạn đã tham gia."
            />
            <DetailTabBar className="v2-my-schedule-tabs" role="group" aria-label="Lịch trình của tôi">
                <button type="button" aria-pressed={!contests} onClick={() => select(false)}><CalendarDays size={17} aria-hidden="true" /> Lịch hoạt động</button>
                <button type="button" aria-pressed={contests} onClick={() => select(true)}><Trophy size={17} aria-hidden="true" /> Cuộc thi</button>
            </DetailTabBar>
            <PageState status={result.status === 'empty' ? 'populated' : result.status} onRetry={result.retry}>
                {contests
                    ? <ContestSchedule api={api} userId={userId} history={result.data} />
                    : <ActivitySchedule history={result.data} />}
            </PageState>
        </div>
    );
}
