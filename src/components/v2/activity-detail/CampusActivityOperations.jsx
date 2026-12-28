import PersonProfileLink from '../PersonProfileLink';
import { useEffect, useRef, useState } from 'react';

const utc = (value) => new Date(`${value}:00+07:00`).toISOString();
const date = (value) => new Date(value).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
const times = [['start', 'Bắt đầu phiên'], ['end', 'Kết thúc phiên'], ['opens', 'Mở điểm danh'], ['closes', 'Đóng điểm danh']];
const dutyErrors = {
    HOST_REQUIRED: 'Hoạt động cần ít nhất một Host.',
    STAFF_CAPACITY_REACHED: 'Đã đủ số suất Staff. Hãy tăng số suất trước khi thêm người.',
    STAFF_CAPACITY_BELOW_ASSIGNED: 'Số suất Staff phải đủ cho những người đã được phân công.',
};

export default function CampusActivityOperations({ api, activityId, encode = JSON.stringify, optional = false, mode = 'attendance', onActivityChanged }) {
    const path = `/api/activities/campus/${activityId}`;
    const [data, setData] = useState(null);
    const [error, setError] = useState('');
    const [editingDuty, setEditingDuty] = useState(null);
    const [busy, setBusy] = useState(false);
    const [revision, setRevision] = useState(0);
    const request = useRef(null);
    const lock = useRef(false);
    useEffect(() => {
        let active = true;
        api.request(`${path}/operations`).then((value) => { if (active) setData(value); })
            .catch((issue) => { if (active && (!optional || issue.status !== 404)) setError(issue.message); });
        return () => { active = false; };
    }, [api, path, optional, revision]);
    const save = async (route, body, form, method = 'POST') => {
        if (lock.current) return;
        const fingerprint = JSON.stringify([method, route, body]);
        if (request.current?.fingerprint !== fingerprint) request.current = { fingerprint, key: crypto.randomUUID() };
        lock.current = true;
        setBusy(true);
        setError('');
        try {
            await api.request(route, { method, body: encode(body), headers: { 'Idempotency-Key': request.current.key } });
            form?.reset();
            if (mode === "assignments") setEditingDuty(null);
            setRevision((value) => value + 1);
            return true;
        } catch (issue) {
            setError(dutyErrors[issue.code] || issue.message);
            if (issue.status === 409) setRevision((value) => value + 1);
        } finally {
            lock.current = false;
            setBusy(false);
        }
    };
    if (!data && !error) return null;
    if (mode === 'assignments') {
        const canEdit = data?.canManageDuties ?? data?.status === 'Scheduled';
        const canConfirm = data?.canConfirmDuties ?? ['PUBLISHED', 'CLOSED', 'COMPLETED'].includes(data?.publicationStatus);
        const duties = data?.duties ?? [];
        const hostCount = duties.filter((duty) => duty.role === 'HOST').length;
        const staffCount = duties.length - hostCount;
        return (
            <section className="v2-activity-profile-panel v2-activity-staffing">
                <h2>Phân công hoạt động</h2>
                {error && <p role="alert">{error}</p>}
                <div className="v2-staffing-roster">
                    {[['HOST', 'Host'], ['STAFF', 'Staff chính']].map(([role, heading]) => {
                        const people = duties.filter((duty) => duty.role === role);
                        return <section key={role}>
                            <h3>{heading}</h3>
                            {!people.length && <p>{role === 'HOST' ? 'Cần ít nhất một Host.' : 'Chưa có Staff. Vai trò này không bắt buộc.'}</p>}
                            {role === 'STAFF' && data?.staffCapacity != null && <p>{staffCount}/{data.staffCapacity} suất đã phân công</p>}
                            <ul>{people.map((duty) => (
                                <li key={duty.id}>
                                    <h4><PersonProfileLink userId={duty.userId}>{duty.displayName}</PersonProfileLink></h4>
                                    <p>{duty.responsibility}</p>
                                    {duty.confirmedAtUtc ? <p>Đã xác nhận hoàn thành</p> : (
                                        <div className="v2-staffing-header-actions">
                                            {canEdit && <>
                                                <button type="button" className="v2-button" disabled={busy}
                                                    onClick={() => { setError(''); setEditingDuty(duty); }}>{role === 'HOST' ? 'Đổi Host' : 'Sửa phân công'}</button>
                                                {(role !== 'HOST' || hostCount > 1) && (
                                                    <button type="button" className="v2-button" disabled={busy}
                                                        onClick={() => save(`${path}/duties/${duty.id}/remove`, { expectedVersion: duty.version })}>Gỡ phân công</button>
                                                )}
                                            </>}
                                            {canConfirm && <button type="button" className="v2-button" disabled={busy}
                                                onClick={() => save(`${path}/duties/${duty.id}/confirm`, { expectedVersion: duty.version })}>
                                                Xác nhận hoàn thành
                                            </button>}
                                        </div>
                                    )}
                                </li>
                            ))}</ul>
                        </section>;
                    })}
                </div>
                {canEdit && (
                    <form key={editingDuty?.id ?? 'new'} className="v2-activity-recap-form" onSubmit={(event) => {
                        event.preventDefault();
                        const form = event.currentTarget;
                        const fields = new FormData(form);
                        const input = { userId: Number(fields.get('student')), role: fields.get('role'), responsibility: fields.get('task') };
                        if (editingDuty) {
                            save(`${path}/duties/${editingDuty.id}`, { ...input, expectedVersion: editingDuty.version }, form, 'PATCH');
                        } else {
                            save(`${path}/duties`, input, form);
                        }
                    }}>
                        <h3>{editingDuty ? `Chỉnh sửa phân công của ${editingDuty.displayName}` : 'Thêm phân công'}</h3>
                        <label>ID sinh viên<input name="student" type="number" min={1} required defaultValue={editingDuty?.userId} /></label>
                        <label>Vai trò<select name="role" defaultValue={editingDuty?.role ?? (hostCount ? 'STAFF' : 'HOST')}>
                            <option value="HOST">Host</option>
                            {(editingDuty?.role === 'STAFF' || hostCount > (editingDuty?.role === 'HOST' ? 1 : 0)) && <option value="STAFF">Staff</option>}
                        </select></label>
                        <label>Nhiệm vụ<input name="task" maxLength={500} required defaultValue={editingDuty?.responsibility} /></label>
                        <div className="v2-staffing-header-actions">
                            <button type="submit" className="v2-button v2-button--primary" disabled={busy}>{editingDuty ? 'Lưu thay đổi' : 'Thêm phân công'}</button>
                            {editingDuty && <button type="button" className="v2-button" disabled={busy} onClick={() => setEditingDuty(null)}>Hủy</button>}
                        </div>
                    </form>
                )}
                {canEdit && data?.canManageDuties === true && (
                    <form key={data.version} className="v2-activity-recap-form" onSubmit={async (event) => {
                        event.preventDefault();
                        const value = new FormData(event.currentTarget).get('staffCapacity');
                        const saved = await save(`${path}/duties/staff-capacity`, {
                            expectedVersion: data.version,
                            staffCapacity: value === '' ? null : Number(value),
                        }, null, 'PUT');
                        if (saved) onActivityChanged?.();
                    }}>
                        <label>Số suất Staff<input name="staffCapacity" type="number" min={staffCount} step={1}
                            defaultValue={data.staffCapacity ?? ''} placeholder="Không giới hạn" disabled={busy} /></label>
                        <button type="submit" className="v2-button" disabled={busy}>Lưu số suất Staff</button>
                    </form>
                )}
            </section>
        );
    }
    return (
        <section className="v2-activity-profile-panel">
            <h3>Phiên hoạt động và điểm danh</h3>
            {error && <p role="alert">{error}</p>}
            {data?.sessions.map((session) => (
                <div key={session.id}>
                    <p>{date(session.startTimeUtc)} – {date(session.endTimeUtc)} · {session.location}</p>
                    <p>{data.verified.filter((item) => item.sessionId === session.id).length} người đã xác minh</p>
                    {data.publicationStatus === 'PUBLISHED' && session.status === 'SCHEDULED' && (
                        <form onSubmit={(event) => {
                            event.preventDefault();
                            const form = event.currentTarget;
                            save(`${path}/sessions/${session.id}/attendance`, { userId: Number(new FormData(form).get('user')) }, form);
                        }}>
                            <label>Sinh viên đã đăng ký<select name="user" required>
                                <option value="">Chọn sinh viên</option>
                                {data.participants.filter((student) => !data.verified.some((item) => item.sessionId === session.id && item.userId === student.userId))
                                    .map((student) => <option value={student.userId} key={student.userId}>{student.fullName}</option>)}
                            </select></label>
                            <button type="submit" className="v2-button" disabled={busy}>Xác minh có mặt</button>
                        </form>
                    )}
                </div>
            ))}
            {data?.status === 'Scheduled' && data.publicationStatus === 'DRAFT' && (
                <p>Có thể lập phiên thủ công trong bản nháp. Công bố hoạt động trước khi bật điểm danh QR.</p>
            )}
            {data?.status === 'Scheduled' && ['DRAFT', 'PUBLISHED'].includes(data.publicationStatus) && (
                <form className="v2-activity-recap-form" onSubmit={(event) => {
                    event.preventDefault();
                    const form = event.currentTarget;
                    const fields = new FormData(form);
                    save(`${path}/sessions`, {
                        expectedVersion: data.version, location: fields.get('location'),
                        startTimeUtc: utc(fields.get('start')), endTimeUtc: utc(fields.get('end')),
                        opensAt: utc(fields.get('opens')), closesAt: utc(fields.get('closes')),
                    }, form);
                }}>
                    <label>Địa điểm<input name="location" required maxLength={200} /></label>
                    {times.map(([name, label]) => <label key={name}>{label} (giờ Việt Nam)<input name={name} type="datetime-local" required /></label>)}
                    <button type="submit" className="v2-button" disabled={busy}>Thêm phiên</button>
                </form>
            )}
        </section>
    );
}
