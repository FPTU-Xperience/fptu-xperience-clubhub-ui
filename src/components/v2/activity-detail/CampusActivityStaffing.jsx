import { useEffect, useRef, useState } from 'react';
import './ActivityStaffingPanel.scss';

const roles = { HOST: 'Chủ trì', STAFF: 'Hỗ trợ' };
const statusLabels = { PENDING: 'Đang chờ xét', APPROVED: 'Đã duyệt', REJECTED: 'Từ chối' };

export function useCampusActivityStaffing(api, activityId, sessionKey) {
    const key = `${sessionKey}:${activityId}`;
    const [result, setResult] = useState(null);
    const [attempt, setAttempt] = useState(0);
    useEffect(() => {
        if (!activityId) return;
        const controller = new AbortController();
        api.request(`/api/activities/campus/${activityId}/recruitment`, { signal: controller.signal })
            .then((data) => { if (!controller.signal.aborted) setResult({ key, data }); })
            .catch((issue) => { if (!controller.signal.aborted) setResult({ key, error: issue.message }); });
        return () => controller.abort();
    }, [api, key, activityId, attempt]);
    return { ...(result?.key === key ? result : null), reload: () => setAttempt((value) => value + 1) };
}

export default function CampusActivityStaffing({ api, activityId, staffing, mode, readOnly }) {
    const { data, error, reload } = staffing;
    const [pending, setPending] = useState(null);
    const [issue, setIssue] = useState('');
    const [confirmed, setConfirmed] = useState(null);
    const receipt = useRef(null);
    const apply = async (positionId) => {
        if (pending) return;
        if (receipt.current?.positionId !== positionId) receipt.current = { positionId, key: crypto.randomUUID() };
        setIssue('');
        setPending(positionId);
        try {
            await api.request(`/api/activities/campus/${activityId}/recruitment/positions/${positionId}/join`, {
                method: 'POST', body: JSON.stringify({}), headers: { 'Idempotency-Key': receipt.current.key },
            });
            receipt.current = null;
            setConfirmed(positionId);
            reload();
        } catch (problem) {
            setIssue(problem.message);
            if (problem.status === 409) reload();
        } finally {
            setPending(null);
        }
    };
    return <section className="v2-activity-profile-panel v2-activity-staffing">
        <h2>{mode === 'assignments' ? 'Phân công của tôi' : data?.title || 'Tuyển nhân sự'}</h2>
        {(error || issue) && <p role="alert">{error || issue}</p>}
        {!data && !error && <p role="status">Đang tải…</p>}
        {error && <button type="button" className="v2-button" onClick={reload}>Thử lại</button>}
        {data && mode === 'assignments' && <div className="v2-staffing-assignment-list">
            {data.duties.map((duty) => <article key={duty.id}>
                <h3>{roles[duty.role]}</h3><p>{duty.responsibility}</p>
                <span>{duty.confirmedAtUtc ? 'Đã xác nhận hoàn thành' : 'Đã phân công'}</span>
            </article>)}
        </div>}
        {data && mode === 'recruitment' && <>
            {data.description && <p>{data.description}</p>}
            {data.status === 'CLOSED' && <p>Đợt tuyển đã đóng.</p>}
            {!data.positions.length && <p>Chưa có vị trí đang tuyển.</p>}
            <div className="v2-staffing-positions">
                {data.positions.map((position) => {
                    const application = readOnly ? null : data.applications.find((item) => item.positionId === position.id);
                    const remaining = position.capacity - position.filled;
                    const status = application?.status || (confirmed === position.id ? 'PENDING' : null);
                    return <article key={position.id}>
                        <h3>{position.title}</h3>
                        <span>{roles[position.role]} · {remaining > 0 ? `Còn ${remaining} chỗ` : 'Đã tuyển đủ'}</span>
                        <p>{position.responsibility}</p>
                        {status && <p role="status">{statusLabels[status]}</p>}
                        {application?.decisionNote && <p>{application.decisionNote}</p>}
                        {!readOnly && data.canApply && !status && remaining > 0 && <button type="button" className="v2-button v2-button--primary"
                            disabled={Boolean(pending)} onClick={() => apply(position.id)}>{pending === position.id ? 'Đang gửi…' : 'Ứng tuyển'}</button>}
                    </article>;
                })}
            </div>
        </>}
    </section>;
}
