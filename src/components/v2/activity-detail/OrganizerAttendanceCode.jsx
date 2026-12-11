import { useCallback, useEffect, useRef, useState } from 'react';
import { AttendanceQrInput } from './AttendanceQr';
import { attendanceError, sessionMutation, validateCheckIn } from '../../../services/activity-sessions';
import { checkInShareCode, isAttendanceCode } from '../../../services/public-share-links';
import './ActivitySessions.scss';

export default function OrganizerAttendanceCode({ api, activityId, sessionId, initialCode, onVerified }) {
    const [input, setInput] = useState('');
    const [selection, setSelection] = useState(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [verified, setVerified] = useState('');
    const request = useRef(null);
    useEffect(() => () => { request.current?.abort(); request.current = null; }, []);

    const inspect = useCallback(async (text) => {
        if (request.current) return;
        setSelection(null);
        setError('');
        setVerified('');
        let code;
        try {
            const link = checkInShareCode(text, import.meta.env.VITE_CLUBHUB_APP_URL);
            if (link && link.activityId !== Number(activityId)) throw new Error('Mã QR thuộc hoạt động khác.');
            code = link?.code ?? text.trim();
            if (!isAttendanceCode(code)) throw new Error('Mã điểm danh cá nhân không hợp lệ.');
        } catch (issue) {
            setError(issue.message);
            return;
        }
        const controller = new AbortController();
        request.current = controller;
        setBusy(true);
        try {
            const path = `/api/activities/${encodeURIComponent(activityId)}/resolve-attendance-code`;
            const reply = await api.request(path, { method: 'POST', body: JSON.stringify({ code }), signal: controller.signal });
            if (controller.signal.aborted) return;
            if (reply?.activityId !== Number(activityId) || !Number.isSafeInteger(reply.sessionId) || reply.sessionId < 1 ||
                typeof reply.participantName !== 'string' || !reply.participantName.trim()) {
                throw new Error('Máy chủ chưa xác nhận thông tin sinh viên.');
            }
            if (sessionId != null && reply.sessionId !== Number(sessionId)) throw new Error('Mã QR thuộc phiên khác.');
            setSelection({ code, sessionId: reply.sessionId, name: reply.participantName, email: reply.participantEmail, key: crypto.randomUUID() });
            setInput('');
        } catch (issue) {
            if (!controller.signal.aborted) setError(attendanceError(issue));
        } finally {
            if (request.current === controller) request.current = null;
            if (!controller.signal.aborted) setBusy(false);
        }
    }, [api, activityId, sessionId]);

    useEffect(() => { if (initialCode) inspect(initialCode); }, [initialCode, inspect]);

    const confirm = async () => {
        if (!selection || request.current) return;
        const controller = new AbortController();
        request.current = controller;
        setBusy(true);
        setError('');
        try {
            const body = { sessionId: selection.sessionId, challenge: selection.code };
            validateCheckIn(await sessionMutation(api, activityId, 'check-in', body, selection.key, 'POST', controller.signal),
                activityId, selection.sessionId);
            if (controller.signal.aborted) return;
            setVerified(`Đã xác minh điểm danh cho ${selection.name}.`);
            setSelection(null);
            onVerified?.();
        } catch (issue) {
            if (!controller.signal.aborted) setError(attendanceError(issue));
        } finally {
            if (request.current === controller) request.current = null;
            if (!controller.signal.aborted) setBusy(false);
        }
    };

    return (
        <div className="v2-session-form">
            {verified && <p role="status" className="v2-check-in-feedback is-success">{verified}</p>}
            {busy && <p role="status">Đang kiểm tra điểm danh…</p>}
            {error && <p role="alert" className="v2-check-in-feedback is-error">{error}</p>}
            {selection ? (
                <div className="v2-personal-code">
                    <strong>{selection.name}</strong>
                    {selection.email && <p>{selection.email}</p>}
                    <p>Phiên #{selection.sessionId}. Đối chiếu danh tính trước khi xác nhận.</p>
                    <button type="button" className="v2-button v2-button--primary" disabled={busy} onClick={confirm}>Xác nhận điểm danh</button>
                    <button type="button" className="v2-button" disabled={busy} onClick={() => { setSelection(null); setError(''); }}>Hủy</button>
                </div>
            ) : !busy && (
                <>
                    <AttendanceQrInput activityId={activityId} onCode={inspect} />
                    <form className="v2-session-form" onSubmit={(event) => { event.preventDefault(); inspect(input); }}>
                        <label>Liên kết hoặc mã điểm danh cá nhân
                            <input autoComplete="off" value={input} onChange={(event) => setInput(event.target.value)} />
                        </label>
                        <button type="submit" className="v2-button" disabled={!input.trim()}>Kiểm tra mã</button>
                    </form>
                </>
            )}
        </div>
    );
}
