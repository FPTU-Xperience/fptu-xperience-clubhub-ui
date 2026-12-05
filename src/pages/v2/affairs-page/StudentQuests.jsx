import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import PageState from '../../../components/v2/PageState';
import { loadStudentQuests, questAction } from '../../../services/student-quests';
import './StudentQuests.css';

const states = {
    JOINED: 'Đang tham gia',
    READY_TO_COMPLETE: 'Đủ điều kiện xác nhận',
    COMPLETED: 'Đã hoàn thành',
    REQUIRES_REVALIDATION: 'Cần xác minh lại đóng góp',
    UNAVAILABLE: 'Chưa tải được tiến độ xác minh',
};

export default function StudentQuests({ api, sessionKey, questId }) {
    const [result, setResult] = useState({ loading: true }),
        [revision, refresh] = useState(0);
    const [busy, setBusy] = useState(null),
        [error, setError] = useState('');
    const lock = useRef(false),
        pending = useRef(null);
    useEffect(() => {
        let active = true;
        setResult({ loading: true });
        loadStudentQuests(api)
            .then((data) => {
                if (active) setResult(data);
            })
            .catch((issue) => {
                if (active) setResult({ error: issue.message });
            });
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
        <section className="campus-quests" aria-label="Nhiệm vụ trong Hoạt động">
            <header>
                {questId && <Link className="v2-text-link" to="/activities?view=quests">Xem tất cả nhiệm vụ</Link>}
                <button className="v2-button" onClick={() => refresh((n) => n + 1)} disabled={!!busy}>
                    Tải lại tiến độ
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
                        const actionable = participation
                            ? state === 'READY_TO_COMPLETE'
                            : quest.status === 'published' &&
                              (!quest.deadline || Date.parse(`${quest.deadline}T23:59:59+07:00`) > Date.now());
                        return (
                            <article key={quest.id}>
                                <h2>{quest.title}</h2>
                                <p>{quest.description}</p>
                                <p>
                                    {quest.semesterCode} · {quest.campusCode} · {quest.status}
                                </p>
                                {quest.criteria && (
                                    <p>
                                        Tối thiểu {quest.criteria.minimumVerifiedContributions} đóng góp và{' '}
                                        {quest.criteria.minimumAllocatedPoints} điểm phân bổ ·{' '}
                                        {quest.criteria.targetPillar}
                                    </p>
                                )}
                                {participation && (
                                    <p role="status">
                                        {states[state] || state} · {participation.verifiedContributionCount} đóng góp đã
                                        xác minh
                                    </p>
                                )}
                                {quest.deadline && <p>Hạn: {quest.deadline}</p>}
                                <div className="campus-quest-links">
                                    {quest.eligibleActivityIds?.map((id) => (
                                        <Link key={id} to={`/activities/${id}`}>
                                            Hoạt động #{id}
                                        </Link>
                                    ))}
                                </div>
                                <button
                                    className="v2-button primary"
                                    disabled={!!busy || !actionable}
                                    onClick={() => act(quest, participation)}
                                >
                                    {busy === quest.id
                                        ? 'Đang xử lý…'
                                        : participation
                                          ? state === 'READY_TO_COMPLETE'
                                              ? 'Xác nhận hoàn thành'
                                              : states[state] || 'Đang tham gia'
                                          : 'Tham gia nhiệm vụ'}
                                </button>
                            </article>
                        );
                    })}
                </div>
            )}
        </section>
    );
}
