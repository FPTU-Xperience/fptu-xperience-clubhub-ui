import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, Gift } from 'lucide-react';
import PageState from '../../../components/v2/PageState';
import MissionActivities, { MissionActivityRow, MissionAvailabilitySkeleton } from '../../../components/v2/common/MissionActivities';
import useMissionAvailability from '../../../components/v2/common/useMissionAvailability';
import { filterAchievementMissions, linkedMissionActivities } from '../../../services/mission-availability';
import MissionRewardPreview from '../../../components/v2/common/MissionRewardPreview';
import { loadAchievementMissions, MissionCard } from '../../../components/v2/common/AchievementMissions';
import { loadStudentQuestRewards } from '../../../services/campus-rewards';
import { loadStudentQuests, questAction } from '../../../services/student-quests';
import './StudentQuests.css';

const states = {
    JOINED: 'Đang tham gia',
    READY_TO_COMPLETE: 'Có thể nhận',
    COMPLETED: 'Đã hoàn thành',
    REQUIRES_REVALIDATION: 'Cần xác minh lại đóng góp',
    UNAVAILABLE: 'Chưa tải được tiến độ xác minh',
    EXPIRED: 'Đã hết hạn',
    NOT_JOINED: 'Có thể nhận',
    CLOSED: 'Chưa mở tham gia',
};
const dateFormat = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium', timeZone: 'Asia/Ho_Chi_Minh' });

function QuestRewards({ state, questId }) {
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
                            <MissionRewardPreview reward={reward} />
                            {reward.owned && <small>Đã nhận</small>}
                            {!reward.owned && reward.remaining != null && reward.remaining <= 0 && <small>Đã hết suất</small>}
                        </li>
                    ))}
                </ul>
            ) : <p>Chưa có phần thưởng được công bố.</p>}
        </section>
    );
}

export default function StudentQuests({ api, sessionKey, questId }) {
    const [result, setResult] = useState({ loading: true }),
        [revision, refresh] = useState(0);
    const [rewards, setRewards] = useState({});
    const [missions, setMissions] = useState({ items: [], loading: true });
    const [missionPage, setMissionPage] = useState(1);
    const [missionRevision, refreshMissions] = useState(0);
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
    useEffect(() => {
        if (questId) return undefined;
        const controller = new AbortController();
        setMissions((current) => ({ items: missionPage === 1 ? [] : current.items, loading: true }));
        loadAchievementMissions(api, { scope: 'SCHOOL', page: missionPage }, controller.signal).then(
            (data) => {
                if (!controller.signal.aborted) setMissions((current) => ({
                    items: missionPage === 1 ? data.items : [...current.items, ...data.items],
                    hasMore: data.hasMore,
                    loading: false,
                }));
            },
            (issue) => {
                if (!controller.signal.aborted) setMissions((current) => ({
                    ...current, error: issue.message || 'Chưa tải được nhiệm vụ.', unavailable: issue.status === 404, loading: false,
                }));
            },
        );
        return () => controller.abort();
    }, [api, sessionKey, questId, missionPage, missionRevision]);

    const reload = () => {
        refresh((n) => n + 1);
        setMissionPage(1);
        refreshMissions((n) => n + 1);
    };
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
    const catalog = result.catalog?.filter((quest) => !questId || quest.id === questId) || [];
    const { availability, loading: checkingActivities, error: activityError } = useMissionAvailability(api, {
        enabled: !questId || catalog.some((quest) => quest.eligibleActivityIds?.length),
        revision,
    });
    const quests = catalog.map((quest) => ({
        ...quest, activities: linkedMissionActivities(quest.eligibleActivityIds, availability),
    })).filter((quest) => questId || quest.activities.length);
    const achievements = questId ? [] : filterAchievementMissions(missions.items, availability);
    const hasItems = Boolean(quests.length || achievements.length);
    const loading = result.loading || (!questId && missions.loading);
    const missionError = !questId && missions.error;
    const loadError = result.error || activityError || missionError;
    const showPartialError = hasItems && (result.error || activityError || (missionError && !missions.unavailable));
    return (
        <section className="campus-quests achievement-missions" aria-label="Nhiệm vụ cấp trường">
            {questId && <header><Link className="v2-text-link" to="/quests">Xem tất cả nhiệm vụ</Link></header>}
            {error && <p role="alert">{error}</p>}
            {showPartialError && <p role="alert">Chưa tải được toàn bộ nhiệm vụ.{' '}
                <button className="v2-button" type="button" onClick={reload}>Thử lại</button>
            </p>}
            {hasItems ? (
                <div className="achievement-grid campus-quest-grid">
                    {achievements.map((item) => <MissionCard key={'achievement:' + item.id} item={item} />)}
                    {quests.map((quest) => {
                        const participation = result.mine.find((row) => row.questId === quest.id);
                        const state = participation?.effectiveStatus;
                        const deadline = quest.deadline ? Date.parse(`${quest.deadline}T00:00:00+07:00`) : NaN;
                        const expired = Number.isFinite(deadline) && Date.now() >= deadline + 86_400_000;
                        const actionable = participation
                            ? state === 'READY_TO_COMPLETE'
                            : quest.status === 'published' && !expired && quest.activities.length > 0;
                        const closed = !participation && !actionable;
                        const badge = expired && state !== 'COMPLETED' && state !== 'READY_TO_COMPLETE' ? 'EXPIRED'
                            : participation ? state || 'JOINED'
                            : closed ? 'CLOSED' : 'NOT_JOINED';
                        return (
                            <article className="campus-quest-card" key={'quest:' + quest.id} data-closed={closed}>
                                <div className="campus-quest-meta">
                                    {Number.isFinite(deadline) && (
                                        <span className="campus-quest-deadline"><CalendarDays size={15} aria-hidden="true" /> Hạn {dateFormat.format(deadline)}</span>
                                    )}
                                    <span className="campus-quest-status" data-state={badge} role={participation ? 'status' : undefined}>
                                        {states[badge] || states.JOINED}
                                    </span>
                                </div>
                                <h3>{quest.title}</h3>
                                <p className="campus-quest-description">{quest.description}</p>
                                <QuestRewards state={rewards} questId={quest.id} />
                                <MissionActivities count={quest.activities.length}>
                                    {quest.activities.map((activity) => (
                                        <MissionActivityRow key={activity.id} activityId={activity.id} title={activity.title} />
                                    ))}
                                </MissionActivities>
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
            ) : checkingActivities ? (
                <MissionAvailabilitySkeleton />
            ) : loading ? (
                <PageState status="loading" />
            ) : loadError ? (
                <PageState status="error" description={loadError} onRetry={reload} />
            ) : (
                <PageState status="empty" title="Chưa có nhiệm vụ khả dụng" />
            )}
            {!questId && (missions.hasMore || (missionPage > 1 && missions.loading)) && (
                <div className="achievement-actions">
                    <button className="v2-button" type="button" disabled={missions.loading}
                        onClick={() => setMissionPage(missionPage + 1)}>
                        {missions.loading ? 'Đang tải…' : 'Tải thêm nhiệm vụ'}
                    </button>
                </div>
            )}
        </section>
    );
}
