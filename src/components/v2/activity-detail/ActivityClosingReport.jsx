import { useEffect, useRef, useState } from 'react';
import V2Modal from '../common/modal/V2Modal';
import { EditorialBody } from '../common/EditorialContent';
import RichDescriptionField from '../common/RichDescriptionField';
import { appendRichText, richTextPlain } from '../common/editorial-rich-text';
import './ActivityClosingReport.scss';

const date = (value) => new Date(value).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
const xp = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 4 });

const maxLength = 4000;

export default function ActivityClosingReport({ api, activityId, sectionId, suggestion, onReportChanged }) {
    const path = `/api/activities/${activityId}/closing-report`;
    const [data, setData] = useState(null);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const [review, setReview] = useState(null);
    const [notice, setNotice] = useState('');
    const [summary, setSummary] = useState('');
    const [improvements, setImprovements] = useState('');
    const formRef = useRef(null);
    const handledSuggestion = useRef(null);
    const pending = useRef(null);
    const lock = useRef(false);
    const [reload, setReload] = useState(0);

    useEffect(() => {
        let active = true;
        setData(null); setError(''); pending.current = null;
        api.request(path).then((value) => {
            if (!active) return;
            setSummary(value.report?.summary ?? '');
            setImprovements(value.report?.improvements ?? '');
            setData(value);
        }).catch((issue) => {
            if (active) setError(issue.message);
        });
        return () => { active = false; };
    }, [api, path, reload]);

    useEffect(() => {
        const form = formRef.current;
        if (!suggestion || handledSuggestion.current === suggestion || !form || busy || review) return;
        handledSuggestion.current = suggestion;
        const { strengths, weaknesses, suggestions } = suggestion.item;
        const nextSummary = appendRichText(summary, [strengths]);
        const nextImprovements = appendRichText(improvements, [weaknesses, suggestions]);
        const hasSpace = nextSummary.length <= maxLength && nextImprovements.length <= maxLength;
        setError(hasSpace ? '' : 'Góp ý vượt giới hạn 4.000 ký tự. Rút gọn báo cáo rồi thử lại.');
        setNotice(hasSpace ? 'Đã đưa góp ý vào bản soạn. Bạn có thể chỉnh lại nội dung trước khi gửi.' : '');
        if (hasSpace) {
            setSummary(nextSummary);
            setImprovements(nextImprovements);
        }
        form.querySelector(nextSummary !== summary ? '[name="summary"]' : '[name="improvements"]')?.focus();
    }, [suggestion, data?.canSubmit, busy, review, summary, improvements]);

    const preview = (event) => {
        event.preventDefault();
        if (lock.current || !data.canSubmit) return;
        const fields = new FormData(event.currentTarget);
        const draft = {
            summary,
            improvements,
            expectedVersion: data.report?.version ?? null,
            achievedObjectiveIndexes: fields.getAll('achievedObjective').map(Number),
        };
        if (!richTextPlain(summary).trim()) {
            setError('Nhập nội dung tổng kết hoạt động.');
            formRef.current?.querySelector('[name="summary"]')?.focus();
            return;
        }
        if (summary.length > maxLength || improvements.length > maxLength) {
            setError('Mỗi mục báo cáo có tối đa 4.000 ký tự, kể cả định dạng.');
            return;
        }
        setError('');
        setReview(draft);
    };

    const submit = async () => {
        if (lock.current || !data.canSubmit || !review) return;
        const body = JSON.stringify(review);
        if (pending.current?.body !== body) pending.current = { body, key: crypto.randomUUID() };
        setError('');
        lock.current = true;
        setBusy(true);
        try {
            const report = await api.request(path, {
                method: 'POST', body, headers: { 'Idempotency-Key': pending.current.key },
            });
            setData((current) => ({
                ...current, canSubmit: false, report,
                isOverdue: Date.parse(report.submittedAtUtc) >= Date.parse(current.deadlineUtc),
            }));
            setReview(null);
            setNotice('Đã gửi báo cáo kết thúc cho CTSV.');
            onReportChanged?.();
        } catch (issue) {
            setError(issue.message);
            if (issue.status === 409) {
                setReview(null);
                try {
                    setData(await api.request(path));
                    onReportChanged?.();
                } catch { /* Preserve the write error. */ }
            }
        } finally {
            lock.current = false;
            setBusy(false);
        }
    };

    return (
        <section className="v2-activity-profile-panel v2-recap-report" id={sectionId}>
            <h2>Báo cáo kết thúc</h2>
            {notice && <p role="status">{notice}</p>}
            {error && !review && <p role="alert">{error} {!data && <button type="button" onClick={() => setReload((value) => value + 1)}>Thử lại</button>}</p>}
            {!data && !error && <p>Đang tải báo cáo…</p>}
            {data && !data.available && <p>Có thể nộp báo cáo sau khi hoạt động hoàn thành.</p>}
            {data?.available && (
                <>
                    <p>Hạn nộp {date(data.deadlineUtc)}{data.isOverdue ? ' · Đã qua hạn' : ''}</p>
                    <p>{data.totals.registrations} đăng ký · {data.totals.verifiedParticipants} người đã xác minh điểm danh · {data.totals.verifiedCompletions} lượt hoàn thành nhiệm vụ</p>
                    {data.report?.status !== 'APPROVED' && data.xpProposal && (
                        <p className="v2-closing-xp-proposal" data-shortfall={data.xpProposal.shortfall > 0}>
                            XP kiến nghị <strong>{xp.format(data.xpProposal.proposed)}</strong> · Dự toán đã duyệt {xp.format(data.xpProposal.budget)}
                            {data.xpProposal.shortfall > 0 && <> · <strong>Vượt {xp.format(data.xpProposal.shortfall)} XP.</strong> CTSV sẽ quyết định phần chênh lệch khi quyết toán.</>}
                        </p>
                    )}
                    {data.report && (
                        <>
                            <p><strong>{data.report.status === 'APPROVED' ? 'Đã duyệt' : data.report.status === 'RETURNED' ? 'CTSV yêu cầu chỉnh sửa' : data.isOverdue ? 'Nộp quá hạn, không thể duyệt' : 'Chờ CTSV duyệt'}</strong></p>
                            <h3>Tổng kết</h3>
                            <EditorialBody fallback={data.report.summary} fallbackClass="v2-recap-plain" />
                            {data.report.improvements && <><h3>Đề xuất cải thiện</h3>
                                <EditorialBody fallback={data.report.improvements} fallbackClass="v2-recap-plain" /></>}
                            {data.report.reviewNote && <p>Ghi chú CTSV: {data.report.reviewNote}</p>}
                            {!data.canSubmit && data.report.objectives?.length > 0 && <ul className="v2-closing-objectives">
                                {data.report.objectives.map((objective, index) => <li key={index} data-result={objective.achieved ? 'achieved' : 'missed'}>
                                    <span>{objective.text}</span> <strong>{objective.achieved ? 'Đã đạt' : 'Chưa đạt'}</strong>
                                </li>)}
                            </ul>}
                        </>
                    )}
                    {data.canSubmit && (
                        <form key={data.report?.version || 'new'} ref={formRef} onSubmit={preview} className="v2-activity-recap-form">
                            {data.isOverdue && <p>Báo cáo nộp lúc này sẽ được lưu và không đủ điều kiện duyệt.</p>}
                            <RichDescriptionField name="summary" label="Tổng kết" value={summary} onChange={setSummary}
                                maxLength={maxLength} required disabled={busy} placeholder="Viết tổng kết hoạt động…" />
                            <RichDescriptionField name="improvements" label="Đề xuất cải thiện" value={improvements} onChange={setImprovements}
                                maxLength={maxLength} disabled={busy} placeholder="Viết đề xuất cho lần tổ chức sau…" />
                            {data.objectives?.length > 0 && <fieldset className="v2-closing-objectives" disabled={busy}>
                                <legend>Kết quả mục tiêu</legend>
                                {data.objectives.map((objective, index) => <label key={index}>
                                    <input type="checkbox" name="achievedObjective" value={index}
                                        defaultChecked={data.report?.objectives?.[index]?.achieved ?? false} />
                                    <span>{objective}</span>
                                </label>)}
                            </fieldset>}
                            <button type="submit" className="v2-button v2-button--primary" disabled={busy}>Xem lại báo cáo</button>
                        </form>
                    )}
                </>
            )}
            {review && <V2Modal title="Xem lại báo cáo kết thúc" onClose={() => { if (!lock.current) setReview(null); }}
                footer={<>
                    <button type="button" className="v2-button" onClick={() => setReview(null)} disabled={busy}>Quay lại chỉnh sửa</button>
                    <button type="button" className="v2-button v2-button--primary" onClick={submit} disabled={busy}>
                        {busy ? 'Đang gửi…' : data.report ? 'Gửi lại CTSV' : 'Gửi CTSV'}
                    </button>
                </>}>
                <div className="v2-recap-review">
                    <h3>Tổng kết</h3>
                    <EditorialBody fallback={review.summary} fallbackClass="v2-recap-plain" />
                    {review.improvements && <><h3>Đề xuất cải thiện</h3>
                        <EditorialBody fallback={review.improvements} fallbackClass="v2-recap-plain" /></>}
                    {data.objectives?.length > 0 && <>
                        <h3>Kết quả mục tiêu</h3>
                        <ul className="v2-closing-objectives">
                            {data.objectives.map((objective, index) => {
                                const achieved = review.achievedObjectiveIndexes.includes(index);
                                return <li key={index} data-result={achieved ? 'achieved' : 'missed'}>
                                    <span>{objective}</span> <strong>{achieved ? 'Đã đạt' : 'Chưa đạt'}</strong>
                                </li>;
                            })}
                        </ul>
                    </>}
                    {data.isOverdue && <p>Báo cáo nộp lúc này sẽ được lưu và không đủ điều kiện duyệt.</p>}
                    {error && <p role="alert">{error}</p>}
                </div>
            </V2Modal>}
        </section>
    );
}
