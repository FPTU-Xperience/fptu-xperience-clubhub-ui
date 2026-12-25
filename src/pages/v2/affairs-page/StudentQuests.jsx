import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, CalendarDays, Gift, RefreshCw } from 'lucide-react';
import PageState from '../../../components/v2/PageState';
import { loadStudentQuestRewards } from '../../../services/campus-rewards';
import { loadStudentQuests, questAction } from '../../../services/student-quests';
import { clubPointPillars } from '../../../services/club-points';
import './StudentQuests.css';

const states = {
    JOINED: 'Đang tham gia',
    READY_TO_COMPLETE: 'Đủ điều kiện xác nhận',
    COMPLETED: 'Đã hoàn thành',
    REQUIRES_REVALIDATION: 'Cần xác minh lại đóng góp',
    UNAVAILABLE: 'Chưa tải được tiến độ xác minh',
};
const pillars = Object.fromEntries(clubPointPillars);
const dateFormat = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium', timeZone: 'Asia/Ho_Chi_Minh' });

function QuestRewards({ state, questId, completed }) {
    const rewards = state.data?.get(questId.toLowerCase()) ?? [];
    return (
        <section className="campus-quest-rewards" aria-label="Phần thưởng nhiệm vụ">
            <h3><Gift size={17} aria-hidden="true" /> Phần thưởng</h3>
            {!state.data ? (
                <p>{state.failed ? 'Chưa tải được phần thưởng.' : 'Đang tải phần thưởng…'}</p>
            ) : rewards.length ? (
                <ul>
                    {rewards.map((reward) => (
                        <li key={reward.id}>
                            <strong>{reward.label}</strong>
                            {reward.description && <p>{reward.description}</p>}
                            <small>{reward.owned ? 'Đã nhận'
                                : reward.remaining != null && reward.remaining <= 0 ? 'Đã hết suất'
                                  : completed ? 'Chưa nhận · Hệ thống tự trao khi đủ điều kiện'
                                    : reward.remaining != null ? `Tự động trao khi hoàn thành · Còn ${reward.remaining} suất`
                                      : 'Tự động trao khi hoàn thành'}</small>
                        </li>
                    ))}
                </ul>
            ) : <p>Chưa có phần thưởng được công bố.</p>}
        </section>
    );
}

function QuestActivityLink({ api, id, index, sessionKey }) {
    const [activity, setActivity] = useState(null);
    useEffect(() => {
        let active = true;
        api.request(`/api/v2/activities/${encodeURIComponent(id)}`)
            .then((row) => { if (active) setActivity({ id, sessionKey, title: row?.title }); })
            .catch(() => {});
        return () => { active = false; };
    }, [api, id, sessionKey]);
    const title = activity?.id === id && activity.sessionKey === sessionKey ? activity.title : '';
    return <Link to={`/activities/${id}`}>{title || `Xem hoạt động liên quan ${index + 1}`} <ArrowUpRight size={15} aria-hidden="true" /></Link>;
}

export default function StudentQuests({ api, sessionKey, questId }) {
    const [result, setResult] = useState({ loading: true }),
        [revision, refresh] = useState(0);
    const [rewards, setRewards] = useState({});
    const [busy, setBusy] = useState(null),
        [error, setError] = useState('');
    const lock = useRef(false),
        pending = useRef(null);
    useEffect(() => {
        let active = true;
        setResult({ loading: true });
        setRewards({});
        loadStudentQuests(api)
            .then((data) => {
                if (active) setResult(data);
            })
            .catch((issue) => {
                if (active) setResult({ error: issue.message });
            });
        loadStudentQuestRewards(api).then(
            (data) => { if (active) setRewards({ data }); },
            () => { if (active) setRewards({ failed: true }); },
        );
        return () => {
            active = false;
        };
    }, [api, sessionKey, revision]);
    const act = async (quest, participation) => {
        if (lock.current) return;
        lock.current = true;
        setBusy(quest.id);
        setError('');
        const fingerprint = `${sessionKey}:${quest.id}:${participation?.version || 'join'}`;
        if (pending.current?.fingerprint !== fingerprint) pending.current = { fingerprint, key: crypto.randomUUID() };
        try {
            await questAction(api, quest, participation, pending.current.key);
            pending.current = null;
            refresh((n) => n + 1);
        } catch (issue) {
            setError(issue.message);
            if (issue.status === 409) refresh((n) => n + 1);
        } finally {
            lock.current = false;
            setBusy(null);
        }
    };
    const quests = result.catalog?.filter((quest) => !questId || quest.id === questId) || [];
    return (
        <section className="campus-quests" aria-label="Danh sách nhiệm vụ cấp trường">
            <header>
                {questId && <Link className="v2-text-link" to="/quests">Xem tất cả nhiệm vụ</Link>}
                <button className="v2-button" onClick={() => refresh((n) => n + 1)} disabled={!!busy}>
                    <RefreshCw size={16} aria-hidden="true" /> Tải lại tiến độ
                </button>
            </header>
            {error && <p role="alert">{error}</p>}
            {result.loading ? (
                <PageState status="loading" />
            ) : result.error ? (
                <PageState status="error" description={result.error} onRetry={() => refresh((n) => n + 1)} />
            ) : !quests.length ? (
                <PageState status="empty" title="Chưa có nhiệm vụ khả dụng" />
            ) : (
                <div className="campus-quest-grid">
                    {quests.map((quest) => {
                        const participation = result.mine.find((row) => row.questId === quest.id);
                        const state = participation?.effectiveStatus;
                        const deadline = quest.deadline ? Date.parse(`${quest.deadline}T00:00:00+07:00`) : NaN;
                        const expired = Number.isFinite(deadline) && Date.now() >= deadline + 86_400_000;
                        const actionable = participation
                            ? state === 'READY_TO_COMPLETE'
                            : quest.status === 'published' && !expired;
                        const closed = !participation && !actionable;
                        const status = closed ? (expired ? 'Đã hết hạn tham gia' : 'Chưa mở tham gia') : participation && (states[state] || 'Đang tham gia');
                        return (
                            <article key={quest.id} data-closed={closed}>
                                <div className="campus-quest-meta">
                                    {Number.isFinite(deadline) && <span><CalendarDays size={15} aria-hidden="true" /> Hạn {dateFormat.format(deadline)}</span>}
                                    {status && <span className="campus-quest-status" data-state={state} role={participation ? 'status' : undefined}>{status}</span>}
                                </div>
                                <h2>{quest.title}</h2>
                                <p className="campus-quest-description">{quest.description}</p>
                                {quest.criteria && (
                                    <p className="campus-quest-criteria">
                                        Tối thiểu {quest.criteria.minimumVerifiedContributions} đóng góp và{' '}
                                        {quest.criteria.minimumAllocatedPoints} điểm phân bổ
                                        {pillars[quest.criteria.targetPillar] && ` · ${pillars[quest.criteria.targetPillar]}`}
                                    </p>
                                )}
                                {participation && (
                                    <p>{participation.verifiedContributionCount} đóng góp đã xác minh</p>
                                )}
                                <QuestRewards state={rewards} questId={quest.id} completed={state === 'COMPLETED'} />
                                <div className="campus-quest-links">
                                    {quest.eligibleActivityIds?.map((id, index) => (
                                        <QuestActivityLink key={id} api={api} id={id} index={index} sessionKey={sessionKey} />
                                    ))}
                                </div>
                                {actionable ? <button
                                    className="v2-button primary"
                                    disabled={!!busy}
                                    onClick={() => act(quest, participation)}
                                >
                                    {busy === quest.id
                                        ? 'Đang xử lý…'
                                        : participation ? 'Xác nhận hoàn thành' : 'Tham gia nhiệm vụ'}
                                </button> : null}
                            </article>
                        );
                    })}
                </div>
            )}
        </section>
    );
}
