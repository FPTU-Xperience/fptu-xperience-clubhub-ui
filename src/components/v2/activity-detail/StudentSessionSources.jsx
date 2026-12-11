import { useEffect, useState } from 'react';
import { CalendarClock, MapPin, ScanLine } from 'lucide-react';
import ClubContributionSubmission from '../experience/ClubContributionSubmission';
import ManualAttendanceRequest from '../experience/ManualAttendanceRequest';
import V2Modal from '../common/modal/V2Modal';
import { PersonalAttendanceCode } from './AttendanceQr';
import { attendanceError, sessionDate, sessionStatus, validateSessions } from '../../../services/activity-sessions';
import './ActivitySessions.scss';

export default function StudentSessionSources({ api, activityId, onChanged, attendanceOpen }) {
    const [page, setPage] = useState(1);
    const [revision, setRevision] = useState(0);
    const [result, setResult] = useState(null);
    const [manualSession, setManualSession] = useState(null);
    const reload = () => setRevision((value) => value + 1);
    const path = `/api/v2/activities/${encodeURIComponent(activityId)}/sessions?page=${page}&pageSize=20`;

    useEffect(() => {
        const controller = new AbortController();
        let pending = false;
        const refresh = async () => {
            if (pending || document.hidden) return;
            pending = true;
            try {
                const value = await api.request(path, { signal: controller.signal });
                if (!controller.signal.aborted) setResult({ path, data: validateSessions(value, activityId, true) });
            } catch (issue) {
                if (!controller.signal.aborted) setResult({ path, error: issue });
            } finally {
                pending = false;
            }
        };
        refresh();
        document.addEventListener('visibilitychange', refresh);
        const timer = setInterval(refresh, 15000);
        return () => {
            controller.abort();
            clearInterval(timer);
            document.removeEventListener('visibilitychange', refresh);
        };
    }, [api, activityId, path, revision, attendanceOpen]);

    const current = result?.path === path ? result : null;
    const data = current?.data;
    const open = attendanceOpen ?? data?.attendanceOpen;
    return (
        <section className="v2-activity-profile-panel v2-activity-sessions">
            <header className="v2-attendance-section-title">
                <span><ScanLine size={22} aria-hidden="true" /></span>
                <div>
                    <h3>Phiên điểm danh</h3>
                    <p>Trực tiếp: đưa QR cá nhân cho ban tổ chức. Trực tuyến: quét QR do ban tổ chức cung cấp.</p>
                </div>
            </header>
            {open === false && (
                <div className="v2-personal-code is-inactive">
                    <strong>Mã điểm danh cá nhân</strong>
                    <p>Chỉ có thể lấy mã trong giờ điểm danh của phiên.</p>
                    <button type="button" className="v2-button" disabled>Tạo mã điểm danh</button>
                </div>
            )}
            {current?.error ? (
                <p role="alert">{[403, 404].includes(current.error.status)
                    ? 'Nguồn phiên chỉ dành cho người đã đăng ký và còn đủ điều kiện tham gia.'
                    : attendanceError(current.error)}</p>
            ) : !data ? <p role="status">Đang tải phiên tham gia…</p> : (
                <>
                    {!data.items.length && <p>Hoạt động chưa có lịch điểm danh theo phiên.</p>}
                    <div className="v2-session-list v2-student-session-list">
                        {data.items.map((row) => {
                            const canIssue = open !== false && !row.alreadyVerified && row.sourceActions?.canCheckIn === true;
                            return (
                                <article key={row.id}>
                                    <div className="v2-student-session-heading">
                                        <h4>Phiên #{row.id}</h4>
                                        <span className={`v2-session-badge${row.alreadyVerified || canIssue ? ' is-active' : ''}`}>
                                            {row.alreadyVerified ? 'Đã xác minh điểm danh' : canIssue
                                                ? 'Đang mở điểm danh' : sessionStatus(row.status)}
                                        </span>
                                    </div>
                                    <p className="v2-session-meta">
                                        <CalendarClock size={16} aria-hidden="true" />
                                        <span>{sessionDate(row.startTimeUtc)} – {sessionDate(row.endTimeUtc)}</span>
                                    </p>
                                    <p className="v2-session-meta">
                                        <MapPin size={16} aria-hidden="true" />
                                        <span>{row.location || (row.attendanceWindow?.mode === 'ONLINE' ? 'Trực tuyến' : 'Chưa có địa điểm')}</span>
                                    </p>
                                    {row.attendanceWindow && (
                                        <p>Mở {sessionDate(row.attendanceWindow.opensAt)} · Đóng {sessionDate(row.attendanceWindow.closesAt)}</p>
                                    )}
                                    {canIssue && row.attendanceWindow?.mode === 'ONLINE' && <p>Dùng ứng dụng để quét QR từ ban tổ chức.</p>}
                                    {canIssue && row.attendanceWindow?.mode === 'ONSITE' && (
                                        <PersonalAttendanceCode api={api} activityId={activityId} session={row} sessionsPath={path}
                                            onVerified={() => { reload(); onChanged?.(); }} />
                                    )}
                                    {row.sourceActions?.manualAttendance === 'REQUIRES_SUBMISSION_VALIDATION' && (
                                        <button type="button" className="v2-button" onClick={() => setManualSession(row.id)}>
                                            Yêu cầu xác nhận điểm danh
                                        </button>
                                    )}
                                    {row.sourceActions?.contribution === 'REQUIRES_SUBMISSION_VALIDATION' &&
                                        row.source?.clubId > 0 && row.activityVersion &&
                                        Array.isArray(row.source.attributes?.pillarWeights) && (
                                            <ClubContributionSubmission key={`${row.version}:${row.activityVersion}`} api={api}
                                                session={row} source={row.source} activityVersion={row.activityVersion} />
                                        )}
                                </article>
                            );
                        })}
                    </div>
                    {data.totalPages > 1 && (
                        <nav aria-label="Trang phiên tham gia">
                            <button type="button" className="v2-button" disabled={page <= 1} onClick={() => setPage(page - 1)}>Trước</button>
                            <span>Trang {page}/{data.totalPages}</span>
                            <button type="button" className="v2-button" disabled={page >= data.totalPages} onClick={() => setPage(page + 1)}>Sau</button>
                        </nav>
                    )}
                </>
            )}
            <button type="button" className="v2-button" onClick={reload}>Tải lại phiên</button>
            {manualSession && (
                <V2Modal title="Yêu cầu xác nhận điểm danh" onClose={() => setManualSession(null)}>
                    <ManualAttendanceRequest api={api} activityId={activityId} sessionId={manualSession} onClose={() => setManualSession(null)} />
                </V2Modal>
            )}
        </section>
    );
}
