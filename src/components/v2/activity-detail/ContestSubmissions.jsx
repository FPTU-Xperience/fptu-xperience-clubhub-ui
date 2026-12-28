import PersonProfileLink from '../PersonProfileLink';
import { useEffect, useRef, useState } from 'react';

const dateTime = new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh',
});
const imageTypes = /\.(png|jpe?g|webp)$/i;
const imageMime = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp' };

export default function ContestSubmissions({ api, activityId, onGrade, maxScore, gradeBusy }) {
    const review = Boolean(onGrade);
    const path = `/api/activities/${activityId}/contest/submissions`;
    const [data, setData] = useState(null);
    const [loadError, setLoadError] = useState('');
    const [actionError, setActionError] = useState('');
    const [attempt, setAttempt] = useState(0);
    const [file, setFile] = useState(null);
    const [uploading, setUploading] = useState(false);
    const [selectedId, setSelectedId] = useState(null);
    const [preview, setPreview] = useState(null);
    const upload = useRef(null);
    const submitting = useRef(false);
    const previewRequest = useRef(null);
    const reload = () => setAttempt(value => value + 1);

    useEffect(() => {
        const controller = new AbortController();
        setLoadError('');
        api.request(review ? `${path}?review=true` : path, { signal: controller.signal }).then(result => {
            if (!controller.signal.aborted) setData(result);
        }).catch(error => {
            if (!controller.signal.aborted) setLoadError(error.message);
        });
        return () => controller.abort();
    }, [api, path, review, attempt]);

    useEffect(() => () => previewRequest.current?.abort(), []);
    useEffect(() => {
        if (!preview?.url) return;
        const url = preview.url;
        return () => URL.revokeObjectURL(url);
    }, [preview?.url]);

    const submit = async (event) => {
        event.preventDefault();
        if (!file || submitting.current) return;
        setActionError('');
        const limit = imageTypes.test(file.name) ? 5 : 10;
        if (file.size === 0 || file.size > limit * 1024 * 1024) {
            setActionError(`Chọn tệp có dung lượng lớn hơn 0 và tối đa ${limit} MB.`);
            return;
        }
        if (upload.current?.file !== file) upload.current = { file, key: crypto.randomUUID() };
        const body = new FormData();
        body.append('file', file);
        submitting.current = true;
        setUploading(true);
        try {
            const entry = await api.request(path, { method: 'POST', body, headers: { 'Idempotency-Key': upload.current.key } });
            if (!entry?.id || !entry.downloadPath) throw new Error('Chưa xác nhận được bài thi đã nộp.');
            setData(current => ({ ...current, entry, canSubmit: false }));
            setFile(null);
        } catch (error) {
            setActionError(error.message);
            if (error.status === 409) reload();
        } finally {
            submitting.current = false;
            setUploading(false);
        }
    };

    const openFile = async (entry) => {
        setActionError('');
        const format = imageMime[entry.fileName.split('.').pop()?.toLowerCase()];
        if (format) {
            previewRequest.current?.abort();
            const controller = new AbortController();
            previewRequest.current = controller;
            setPreview({ name: entry.fileName });
            try {
                const blob = await api.activityResourceBlob(entry.downloadPath, controller.signal);
                if (!controller.signal.aborted) setPreview({ name: entry.fileName, url: URL.createObjectURL(new Blob([blob], { type: format })) });
            } catch (error) {
                if (!controller.signal.aborted) {
                    setPreview(null);
                    setActionError(error.message);
                }
            }
            return;
        }
        try {
            const blob = await api.activityResourceBlob(entry.downloadPath);
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = entry.fileName;
            document.body.append(link);
            link.click();
            link.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
        } catch (error) {
            setActionError(error.message);
        }
    };
    const fileAction = entry => `${imageTypes.test(entry.fileName) ? 'Xem ảnh' : 'Tải xuống'} ${entry.fileName}`;

    const selected = data?.items?.find(row => row.entry.id === selectedId && row.canGrade);
    const grade = async (event) => {
        event.preventDefault();
        const fields = new FormData(event.currentTarget);
        if (await onGrade(selected.entry, Number(fields.get('score')), fields.get('reason'))) {
            setSelectedId(null);
            reload();
        }
    };

    return (
        <section className="activity-contest-submissions" aria-label={review ? 'Bài thi đã nộp' : 'Nộp bài thi'}>
            <h3>{review ? 'Bài thi đã nộp' : 'Nộp bài thi'}</h3>
            {review && data && <button type="button" onClick={reload}>Tải lại bài thi</button>}
            {loadError && <p role="alert">{loadError} <button type="button" onClick={reload}>Thử lại</button></p>}
            {actionError && <p role="alert">{actionError}</p>}
            {!data && !loadError && <p role="status">Đang tải bài thi…</p>}
            {data && !review && (data.entry ? (
                <>
                    <p role="status">{data.entry.gradedAtUtc ? 'Bài thi đã được chấm.' : 'Đã nộp bài thi, đang chờ BTC chấm.'}</p>
                    <button type="button" onClick={() => openFile(data.entry)}>{fileAction(data.entry)}</button>
                </>
            ) : data.canSubmit ? (
                <form onSubmit={submit}>
                    <p>Mỗi người nộp một tệp PDF, DOCX, XLSX, PNG, JPG hoặc WebP. Tài liệu tối đa 10 MB, ảnh tối đa 5 MB.</p>
                    <label>Tệp bài thi
                        <input type="file" accept=".pdf,.docx,.xlsx,.png,.jpg,.jpeg,.webp" required disabled={uploading}
                            onChange={event => setFile(event.target.files?.[0] ?? null)} />
                    </label>
                    <button type="submit" disabled={uploading || !file}>{uploading ? 'Đang nộp…' : 'Nộp bài'}</button>
                </form>
            ) : <p>{data.registered ? 'Cuộc thi hiện không nhận bài.' : 'Đăng ký tham gia cuộc thi để nộp bài.'}</p>)}
            {review && data && (data.items.length === 0 ? <p>Chưa có bài thi nào được nộp.</p> : (
                <div className="activity-contest-scroll">
                    <table>
                        <thead><tr><th scope="col">Người nộp</th><th scope="col">Tệp bài thi</th>
                            <th scope="col">Thời gian nộp</th><th scope="col">Trạng thái</th><th scope="col">Thao tác</th></tr></thead>
                        <tbody>{data.items.map(({ entry, fullName, canGrade }) => (
                            <tr key={entry.id}>
                                <td><PersonProfileLink userId={entry.userId}>{fullName}</PersonProfileLink></td>
                                <td><button type="button" onClick={() => openFile(entry)}>{fileAction(entry)}</button></td>
                                <td>{dateTime.format(new Date(entry.submittedAtUtc))}</td>
                                <td>{entry.gradedAtUtc ? 'Đã chấm' : 'Chờ chấm'}</td>
                                <td>{canGrade && <button type="button" disabled={gradeBusy} onClick={() => setSelectedId(entry.id)}>
                                    {entry.gradedAtUtc ? 'Sửa điểm bài thi' : 'Chấm bài thi'}
                                </button>}</td>
                            </tr>
                        ))}</tbody>
                    </table>
                </div>
            ))}
            {preview && <figure className="activity-contest-submission-preview">
                <figcaption>{preview.name} <button type="button" onClick={() => {
                    previewRequest.current?.abort();
                    setPreview(null);
                }}>Đóng ảnh</button></figcaption>
                {preview.url ? <img src={preview.url} alt={preview.name} /> : <p role="status">Đang tải ảnh…</p>}
            </figure>}
            {selected && <form key={selectedId} onSubmit={grade}>
                <fieldset disabled={gradeBusy}>
                    <legend>Chấm bài của {selected.fullName}</legend>
                    <div className="activity-contest-grid">
                        <label>Điểm bài thi<input name="score" type="number" min="0" max={maxScore} step="0.0001" required /></label>
                        <label>Nhận xét<textarea name="reason" minLength={5} maxLength={1000} required /></label>
                    </div>
                    <button type="submit">Lưu điểm bài thi</button>
                    <button type="button" onClick={() => setSelectedId(null)}>Hủy</button>
                </fieldset>
            </form>}
        </section>
    );
}
