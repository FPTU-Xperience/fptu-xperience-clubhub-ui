import { useEffect, useId, useRef, useState } from 'react';
import V2Modal from '../../../components/v2/common/modal/V2Modal';

const statusLabels = { PENDING: 'Đang chờ CTSV', APPROVED: 'Đã phê duyệt', REJECTED: 'CTSV đã từ chối' };

export default function ClubDisbandRequest({ api, clubId }) {
    const [request, setRequest] = useState(null);
    const [loadState, setLoadState] = useState('loading');
    const [reload, setReload] = useState(0);
    const [open, setOpen] = useState(false);
    const [reason, setReason] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const submitting = useRef(false);
    const titleId = useId();
    const formId = useId();
    const reasonId = useId();

    useEffect(() => {
        let active = true;
        api.getClubDisbandRequest(clubId).then((data) => {
            if (!active) return;
            setRequest(data?.id ? data : null);
            setLoadState('ready');
        }).catch((issue) => {
            if (active) setLoadState(issue?.status === 403 ? 'forbidden' : 'error');
        });
        return () => { active = false; };
    }, [api, clubId, reload]);

    function refresh() {
        setLoadState('loading');
        setReload((value) => value + 1);
    }

    function close() {
        if (!submitting.current) setOpen(false);
    }

    async function submit(event) {
        event.preventDefault();
        const text = reason.trim();
        if (submitting.current || !text || text.length > 1000) return;
        submitting.current = true;
        setBusy(true);
        setError('');
        try {
            setRequest(await api.submitClubDisbandRequest(clubId, text));
            setOpen(false);
            setReason('');
        } catch (issue) {
            if (issue?.status === 409 || issue?.status === 403) {
                setOpen(false);
                refresh();
            } else {
                setError(issue?.message || 'Không thể gửi yêu cầu. Vui lòng thử lại.');
            }
        } finally {
            submitting.current = false;
            setBusy(false);
        }
    }

    if (loadState === 'forbidden') return null;
    const status = String(request?.status || '').toUpperCase();
    return (
        <section className="v2-workspace-disband" aria-labelledby={titleId}>
            <header>
                <h2 id={titleId}>Yêu cầu giải thể CLB</h2>
                {loadState === 'ready' && (!request || status === 'REJECTED') && (
                    <button className="v2-button" type="button" onClick={() => { setError(''); setOpen(true); }}>
                        Gửi yêu cầu giải thể
                    </button>
                )}
            </header>
            {loadState === 'loading' && <p role="status">Đang tải trạng thái yêu cầu…</p>}
            {loadState === 'error' && (
                <p role="status">Chưa tải được trạng thái yêu cầu. <button className="v2-button" type="button" onClick={refresh}>Thử lại</button></p>
            )}
            {loadState === 'ready' && (
                <>
                    {request && <p role="status">{statusLabels[status] || request.status}</p>}
                    {request?.reason && <p>{request.reason}</p>}
                    {request?.adminNote && <p>Phản hồi CTSV — {request.adminNote}</p>}
                </>
            )}
            {open && (
                <V2Modal title="Gửi yêu cầu giải thể CLB" onClose={close} footer={<>
                    <button className="v2-button" type="button" onClick={close} disabled={busy}>Quay lại</button>
                    <button className="v2-button v2-button--primary" type="submit" form={formId} disabled={busy || !reason.trim()}>
                        {busy ? 'Đang gửi…' : 'Gửi CTSV'}
                    </button>
                </>}>
                    <form id={formId} onSubmit={submit}>
                        <p>CTSV sẽ xem xét yêu cầu trước khi quyết định giải thể.</p>
                        <label htmlFor={reasonId}>Lý do giải thể</label>
                        <textarea id={reasonId} required rows={4} maxLength={1000} value={reason} onChange={(event) => setReason(event.target.value)} disabled={busy} />
                        {error && <p role="alert">{error}</p>}
                    </form>
                </V2Modal>
            )}
        </section>
    );
}
