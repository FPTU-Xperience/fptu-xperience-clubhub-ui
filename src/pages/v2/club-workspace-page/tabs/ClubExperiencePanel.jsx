import { useEffect, useRef, useState } from 'react';
import { BarChart3, ChevronDown, FileDown, RefreshCw } from 'lucide-react';
import { useAuth } from '../../../../context/AuthContext';
import { creditNumber } from '../../../../services/club-credit';
import { clubPointPillars } from '../../../../services/club-points';

const targets = {
    targetActivityCount: 'Số hoạt động',
    targetSessionCount: 'Số buổi',
    targetUniqueParticipantCount: 'Số người tham gia',
};
const empty = { title: '', targetActivityCount: 0, targetSessionCount: 0, targetUniqueParticipantCount: 0 };
const pillarLabels = Object.fromEntries(clubPointPillars);
const pdfStatuses = {
    Pending: 'Đang chờ',
    Processing: 'Đang tạo',
    Completed: 'Sẵn sàng tải xuống',
    Failed: 'Tạo PDF thất bại',
};

function sourceError(error, section) {
    if (error?.status === 403) return `Bạn chưa có quyền xem ${section}.`;
    if (error?.status >= 500) return `Dịch vụ tạm thời không tải được ${section}.`;
    return error?.message || `Không tải được ${section}.`;
}

export default function ClubExperiencePanel({ clubId, semester, readOnly }) {
    const { api, user } = useAuth();
    const [period, setPeriod] = useState(semester?.code || semester?.id || '');
    const [draft, setDraft] = useState(empty);
    const [result, setResult] = useState(null);
    const [attempt, retry] = useState(0);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [report, setReport] = useState(null);
    const keys = useRef(new Map());
    const lock = useRef(false);
    const identity = `${user?.id}:${clubId}:${period}:${attempt}`;
    const current = result?.identity === identity ? result : null;
    const statistics = current?.statistics;
    const activeIdentity = useRef(identity);
    activeIdentity.current = identity;
    useEffect(() => {
        setPeriod(semester?.code || semester?.id || '');
    }, [semester?.code, semester?.id]);
    useEffect(() => {
        let active = true;
        setResult(null);
        setReport(null);
        setError('');
        setDraft(empty);
        if (!period) return undefined;
        Promise.allSettled([
            api.request(`/api/clubs/${clubId}/semester-plans/${encodeURIComponent(period)}`),
            api.request(`/api/clubs/${clubId}/experience-statistics?${new URLSearchParams({ semesterId: period })}`),
        ]).then(([plan, statistics]) => {
            if (!active) return;
            setResult({
                identity,
                plan: plan.value,
                statistics: statistics.value,
                planMissing: plan.reason?.status === 404,
                errors: [
                    plan.status === 'rejected' &&
                        plan.reason?.status !== 404 &&
                        sourceError(plan.reason, 'kế hoạch học kỳ'),
                    statistics.status === 'rejected' && sourceError(statistics.reason, 'thống kê trải nghiệm'),
                ].filter(Boolean),
            });
            if (plan.value) setDraft(plan.value);
        });
        return () => {
            active = false;
        };
    }, [api, identity]);
    const mutate = async (operation) => {
        if (lock.current || readOnly || !current) return;
        lock.current = true;
        setBusy(true);
        setError('');
        const currentIdentity = identity;
        const body =
            operation === 'plan'
                ? {
                      title: draft.title,
                      ...Object.fromEntries(Object.keys(targets).map((key) => [key, Number(draft[key])])),
                      ...(current.plan?.version ? { expectedVersion: current.plan.version } : {}),
                  }
                : {
                      semesterId: period,
                      expectedPlanVersion: statistics.planVersion,
                      expectedLedgerRevision: statistics.ledgerRevision,
                  };
        const fingerprint = `${operation}:${identity}:${JSON.stringify(body)}`;
        if (!keys.current.has(fingerprint)) keys.current.set(fingerprint, crypto.randomUUID());
        try {
            const response = await api.request(
                `/api/clubs/${clubId}/${operation === 'plan' ? `semester-plans/${encodeURIComponent(period)}` : 'experience-reports'}`,
                {
                    method: operation === 'plan' ? 'PUT' : 'POST',
                    headers: { 'Idempotency-Key': keys.current.get(fingerprint) },
                    body: JSON.stringify(body),
                },
            );
            if (activeIdentity.current !== currentIdentity) return;
            if (operation === 'plan') retry((value) => value + 1);
            else setReport(response);
        } catch (issue) {
            if (activeIdentity.current === currentIdentity) setError(issue.message);
        } finally {
            lock.current = false;
            setBusy(false);
        }
    };
    return (
        <section className="v2-workspace-report-panel" aria-label="Kế hoạch và báo cáo trải nghiệm">
            <header className="v2-workspace-report-panel-header">
                <h2>
                    <BarChart3 size={19} aria-hidden="true" /> Tổng quan học kỳ
                </h2>
                <button
                    type="button"
                    className="v2-button v2-workspace-report-reload"
                    aria-label="Tải lại thống kê"
                    title="Tải lại thống kê"
                    disabled={busy || !period || !current}
                    onClick={() => retry((value) => value + 1)}
                >
                    <RefreshCw size={16} aria-hidden="true" />
                </button>
            </header>
            <div className="v2-workspace-report-overview">
                <label className="v2-workspace-report-period">
                    Mã học kỳ
                    <input value={period} maxLength={40} onChange={(event) => setPeriod(event.target.value.trim())} />
                </label>
                {!period ? (
                    <p>Nhập mã học kỳ để xem kế hoạch và thống kê.</p>
                ) : !current ? (
                    <p role="status">Đang tải thống kê…</p>
                ) : (
                    <>
                        {current.errors.map((message) => (
                            <p key={message} role="alert">
                                {message}
                            </p>
                        ))}
                        {statistics && (
                            <>
                                <dl className="v2-workspace-report-metrics">
                                    <div>
                                        <dt>Hoạt động</dt>
                                        <dd>{creditNumber(statistics.activityCount)}</dd>
                                    </div>
                                    <div>
                                        <dt>Buổi hoàn thành</dt>
                                        <dd>{creditNumber(statistics.sessionCount)}</dd>
                                    </div>
                                    <div>
                                        <dt>Người đã xác minh</dt>
                                        <dd>{creditNumber(statistics.uniqueParticipantCount)}</dd>
                                    </div>
                                </dl>
                                <div className="v2-workspace-report-breakdown">
                                    <div>
                                        <h3>Điểm theo trụ cột</h3>
                                        <span>Điểm thô</span>
                                    </div>
                                    {Object.keys(statistics.netPointsByPillar || {}).length ? (
                                        <dl>
                                            {Object.entries(statistics.netPointsByPillar).map(([pillar, points]) => (
                                                <div key={pillar}>
                                                    <dt>{pillarLabels[pillar] || pillar}</dt>
                                                    <dd>{creditNumber(points)}</dd>
                                                </div>
                                            ))}
                                        </dl>
                                    ) : (
                                        <p>Chưa có dữ liệu điểm theo trụ cột.</p>
                                    )}
                                </div>
                                {statistics.ledgerBasis === 'VERIFIED_NET_LEDGER' && (
                                    <p className="v2-workspace-report-source">Nguồn dữ liệu từ sổ điểm đã xác minh</p>
                                )}
                                {!readOnly && (
                                    <button
                                        className="v2-button v2-workspace-report-export"
                                        type="button"
                                        disabled={busy}
                                        onClick={() => mutate('report')}
                                    >
                                        <FileDown size={17} aria-hidden="true" /> Tạo báo cáo PDF
                                    </button>
                                )}
                            </>
                        )}
                        {(current.plan || current.planMissing) && (
                            <details className="v2-workspace-report-plan">
                                <summary>
                                    {readOnly
                                        ? 'Kế hoạch học kỳ'
                                        : current.plan
                                          ? 'Cập nhật kế hoạch học kỳ'
                                          : 'Tạo kế hoạch học kỳ'}
                                    <ChevronDown size={17} aria-hidden="true" />
                                </summary>
                                <form
                                    onSubmit={(event) => {
                                        event.preventDefault();
                                        mutate('plan');
                                    }}
                                >
                                    <fieldset disabled={busy || readOnly}>
                                        <label>
                                            Tên kế hoạch
                                            <input
                                                required
                                                maxLength={200}
                                                value={draft.title}
                                                onChange={(event) =>
                                                    setDraft((current) => ({ ...current, title: event.target.value }))
                                                }
                                            />
                                        </label>
                                        {Object.entries(targets).map(([key, label]) => (
                                            <label key={key}>
                                                {label}
                                                <input
                                                    type="number"
                                                    min="0"
                                                    step="1"
                                                    required
                                                    value={draft[key]}
                                                    onChange={(event) =>
                                                        setDraft((current) => ({
                                                            ...current,
                                                            [key]: event.target.value,
                                                        }))
                                                    }
                                                />
                                            </label>
                                        ))}
                                        {!readOnly && <button className="v2-button">Lưu kế hoạch</button>}
                                    </fieldset>
                                </form>
                            </details>
                        )}
                    </>
                )}
                {current && report && (
                    <div className="v2-workspace-report-pdf">
                        <p role="status">PDF · {pdfStatuses[report.status] || report.status}</p>
                        <button
                            type="button"
                            className="v2-button"
                            onClick={async () => {
                                try {
                                    const updated = await api.request(
                                        `/api/club-experience-reports/${encodeURIComponent(report.reportId)}`,
                                    );
                                    if (activeIdentity.current === identity) setReport(updated);
                                } catch (issue) {
                                    if (activeIdentity.current === identity) setError(issue.message);
                                }
                            }}
                        >
                            Cập nhật trạng thái PDF
                        </button>
                        {report.status === 'Completed' && (
                            <button
                                type="button"
                                className="v2-button"
                                onClick={async () => {
                                    try {
                                        await api.downloadClubExperienceReport(report.reportId);
                                    } catch (issue) {
                                        if (activeIdentity.current === identity) setError(issue.message);
                                    }
                                }}
                            >
                                Tải PDF
                            </button>
                        )}
                    </div>
                )}
                {current && error && <p role="alert">{error}</p>}
            </div>
        </section>
    );
}
