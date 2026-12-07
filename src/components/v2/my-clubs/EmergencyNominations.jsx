import { useEffect, useRef, useState } from 'react';
import '../activity-detail/RawFunding.scss';

const statuses = { PENDING: 'Chờ bạn phản hồi', ACCEPTED: 'Đã chấp nhận', DECLINED: 'Đã từ chối', CANCELLED: 'Đề cử đã được thu hồi' };
export default function EmergencyNominations({ api, onAccepted, showEmpty = false }) {
    const [state, setState] = useState({});
    const [page, setPage] = useState(1);
    const [revision, setRevision] = useState(0);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const pending = useRef(null), lock = useRef(false), alive = useRef(true);
    useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
    useEffect(() => {
        let active = true; setState({});
        api.request(`/api/clubs/emergency-nominations/me?page=${page}`).then(data => {
            if (!Array.isArray(data?.items) || !Number.isSafeInteger(data.total)) throw new Error('Không đọc được danh sách đề cử Chủ nhiệm.');
            if (active) setState({ data });
        }).catch(error => { if (active) setState({ error }); });
        return () => { active = false; };
    }, [api, page, revision]);
    const decide = async (event, row) => {
        event.preventDefault(); if (lock.current) return;
        const fields = new FormData(event.currentTarget), decision = event.nativeEvent.submitter?.value;
        if (!['ACCEPT', 'DECLINE'].includes(decision)) return;
        if (decision === 'ACCEPT' && (!fields.has('rules') || !fields.has('commitment'))) { setError('Bạn cần đồng ý nội quy và cam kết tham gia trước khi nhận vai trò.'); return; }
        const path = `/api/clubs/${row.clubId}/emergency-nominations/${row.id}/decision`;
        const input = { expectedVersion: row.version, expectedClubVersion: row.clubVersion, decision,
            acceptClubRules: fields.has('rules'), committedToParticipate: fields.has('commitment'), reason: String(fields.get('reason') || '').trim() };
        const fingerprint = JSON.stringify([path, input]);
        if (pending.current?.fingerprint !== fingerprint) pending.current = { fingerprint, key: crypto.randomUUID() };
        lock.current = true; setBusy(true); setError(''); setNotice('');
        try {
            const saved = await api.request(path, { method: 'POST', body: JSON.stringify(input), headers: { 'Idempotency-Key': pending.current.key } });
            if (!alive.current) return;
            if (saved?.id !== row.id || saved.status !== (decision === 'ACCEPT' ? 'ACCEPTED' : 'DECLINED')) throw new Error('Chưa xác nhận được kết quả phản hồi. Tải lại đề cử trước khi thử tiếp.');
            pending.current = null; setRevision(x => x + 1);
            setNotice(saved.status === 'ACCEPTED' ? 'Bạn đã nhận vai trò Chủ nhiệm. CLB hoạt động trở lại.' : 'Bạn đã từ chối đề cử. CLB tiếp tục tạm dừng để CTSV xử lý.');
            if (saved.status === 'ACCEPTED') onAccepted?.();
        } catch (issue) { setError(issue.message); if (issue.status === 409) setRevision(x => x + 1); }
        finally { lock.current = false; setBusy(false); }
    };
    if (state.data?.total === 0 && !notice && !showEmpty) return null;
    return <section className="v2-raw-funding-balance" aria-label="Đề cử Chủ nhiệm khẩn cấp">
        <h2>Đề cử Chủ nhiệm</h2>
        {state.data?.total === 0 && showEmpty && <p>Bạn chưa có đề cử cần phản hồi.</p>}
        {notice && <p role="status">{notice}</p>}
        {(error || state.error) && <p role="alert">{error || state.error.message} <button type="button" disabled={busy} onClick={() => setRevision(x => x + 1)}>Tải lại đề cử</button></p>}
        {!state.data && !state.error && <p role="status">Đang tải đề cử…</p>}
        {state.data?.items.map(row => <article key={row.id}>
            <h3>{row.clubName}</h3><p>{statuses[row.status] || row.status} · {row.semesterId}</p><p>{row.reason}</p>
            {row.canRespond && <form key={row.version} onSubmit={event => decide(event, row)}>
                <p>CLB đang tạm dừng. Vai trò chỉ có hiệu lực sau khi bạn chấp nhận và điều kiện sinh viên được kiểm tra lại.</p>
                {row.canAccept && <>
                    <label><span><input name="rules" type="checkbox" disabled={busy} /> Tôi đồng ý nội quy của CLB.</span></label>
                    <label><span><input name="commitment" type="checkbox" disabled={busy} /> Tôi cam kết tham gia và thực hiện trách nhiệm Chủ nhiệm.</span></label>
                </>}
                <label>Lời nhắn (tùy chọn)<textarea name="reason" maxLength={1000} disabled={busy} /></label>
                <div className="personal-experience-actions">{row.canAccept && <button type="submit" value="ACCEPT" disabled={busy}>Chấp nhận vai trò Chủ nhiệm</button>} <button type="submit" value="DECLINE" disabled={busy}>Từ chối đề cử</button></div>
            </form>}
        </article>)}
        {state.data && state.data.total > 20 && <nav aria-label="Trang đề cử"><button type="button" disabled={busy || page === 1} onClick={() => setPage(x => x - 1)}>Trang trước</button> Trang {page} <button type="button" disabled={busy || page * state.data.pageSize >= state.data.total} onClick={() => setPage(x => x + 1)}>Trang sau</button></nav>}
    </section>;
}
