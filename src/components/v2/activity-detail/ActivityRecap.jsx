import { useEffect, useRef, useState } from 'react';
import { EditorialBody } from '../common/EditorialContent';
import RichDescriptionField from '../common/RichDescriptionField';

const maxLength = 2000;
const fields = [
    ['strengths', 'Điểm mạnh'],
    ['weaknesses', 'Điểm cần cải thiện'],
    ['suggestions', 'Đề xuất'],
];

export default function ActivityRecap({ api, activityId, reportRevision, onUseFeedback }) {
    const path = `/api/activities/${activityId}/recap`;
    const [data, setData] = useState(null);
    const [page, setPage] = useState(1);
    const [revision, setRevision] = useState(0);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const pending = useRef(null);
    const locked = useRef(false);

    useEffect(() => {
        let active = true;
        api.request(`${path}?page=${page}`).then((value) => {
            if (active) setData(value);
        }).catch((issue) => {
            if (active) setError(issue.message);
        });
        return () => { active = false; };
    }, [api, path, page, revision, reportRevision]);

    const save = async (feedback) => {
        if (locked.current || !data.canSubmit) return;
        if (Object.values(feedback).some((value) => value.length > maxLength)) {
            setError('Mỗi mục góp ý có tối đa 2.000 ký tự, kể cả định dạng.');
            return;
        }
        if (!Object.values(feedback).some(Boolean)) {
            setError('Nhập góp ý vào ít nhất một mục.');
            return;
        }
        const body = JSON.stringify({ ...feedback, expectedVersion: data.myFeedback?.version ?? null });
        if (pending.current?.body !== body) pending.current = { body, key: crypto.randomUUID() };
        locked.current = true;
        setBusy(true);
        setError('');
        setNotice('');
        try {
            const saved = await api.request(`${path}/my-feedback`, {
                method: 'PUT', body, headers: { 'Idempotency-Key': pending.current.key },
            });
            setData((current) => ({ ...current, myFeedback: saved }));
            setNotice('Đã lưu góp ý.');
            setRevision((value) => value + 1);
        } catch (issue) {
            setError(issue.message);
            if (issue.status === 409) setRevision((value) => value + 1);
        } finally {
            locked.current = false;
            setBusy(false);
        }
    };

    return (
        <section className="v2-activity-profile-panel">
            <h2>Góp ý nội bộ</h2>
            <p>Ban quản lý CLB dùng góp ý ở đây để chuẩn bị báo cáo kết thúc hoạt động.</p>
            {error && <p role="alert">{error}{!data && <button type="button" className="v2-button"
                onClick={() => { setError(''); setRevision((value) => value + 1); }}>Thử lại</button>}</p>}
            {notice && <p role="status">{notice}</p>}
            {!data && !error && <p role="status">Đang tải Recap…</p>}
            {data && !data.available && <p>Recap mở khi hoạt động đã hoàn thành.</p>}
            {data?.available && !data.canSubmit && ['SUBMITTED', 'APPROVED', 'FINALIZED'].includes(data.closingReportStatus) &&
                <p>Góp ý đã khóa vì báo cáo đã gửi CTSV.</p>}
            {data?.canSubmit && (
                <FeedbackForm key={data.myFeedback?.version || 'new'} item={data.myFeedback} busy={busy} onSave={save} />
            )}
            {!data?.canSubmit && data?.myFeedback && <Feedback item={data.myFeedback} />}
            {data?.canReview && (
                <>
                    <h3>Góp ý đã gửi</h3>
                    {!data.items.length && <p>Chưa có góp ý.</p>}
                    {data.items.map((item) => (
                        <article className="v2-recap-feedback-item" key={item.version}>
                            <Feedback item={item} />
                            {onUseFeedback && (data.closingReportStatus == null || data.closingReportStatus === 'RETURNED') &&
                                <button type="button" className="v2-button" onClick={() => onUseFeedback(item)}>
                                    Đưa góp ý vào báo cáo
                                </button>}
                        </article>
                    ))}
                    {page > 1 && <button type="button" className="v2-button" onClick={() => setPage(page - 1)}>Trang trước</button>}
                    {data.hasMore && <button type="button" className="v2-button" onClick={() => setPage(page + 1)}>Trang sau</button>}
                </>
            )}
        </section>
    );
}

function FeedbackForm({ item, busy, onSave }) {
    const [values, setValues] = useState(() => Object.fromEntries(fields.map(([name]) => [name, item?.[name] ?? ''])));
    return <form onSubmit={(event) => { event.preventDefault(); onSave(values); }} className="v2-activity-recap-form">
        {fields.map(([name, label]) => <RichDescriptionField key={name} label={label} value={values[name]}
            onChange={(value) => setValues((current) => ({ ...current, [name]: value }))} maxLength={maxLength}
            disabled={busy} placeholder="Viết góp ý của bạn…" />)}
        <button type="submit" className="v2-button" disabled={busy}>Lưu góp ý</button>
    </form>;
}

function Feedback({ item }) {
    return <dl>{fields.filter(([name]) => item[name]).map(([name, label]) => (
        <div key={name}><dt>{label}</dt><dd><EditorialBody fallback={item[name]} /></dd></div>
    ))}</dl>;
}
