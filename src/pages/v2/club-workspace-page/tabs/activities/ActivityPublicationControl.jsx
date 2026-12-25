import { useEffect, useId, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { canManageActivityPublication, saveActivityPublication } from '../../../activity-publication';
import { publishPublicMediaSaved } from '../../../../../services/public-media-sync';

const vietnamDateTime = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
});
const localValue = (value) => Number.isFinite(Date.parse(value))
    ? vietnamDateTime.format(new Date(value)).replace(' ', 'T')
    : '';

function registrationWindow(form, startTime) {
    const values = new FormData(form);
    const publishValue = values.get('publishAt');
    const publishAt = publishValue ? new Date(`${publishValue}:00+07:00`) : null;
    const opens = new Date(`${values.get('opens')}:00+07:00`);
    const closes = new Date(`${values.get('closes')}:00+07:00`);
    const now = Date.now();
    if (publishAt && !(publishAt > now))
        throw new Error('Chọn giờ công khai sau thời điểm hiện tại.');
    if (!((publishAt?.getTime() ?? now) <= opens))
        throw new Error(publishAt ? 'Giờ mở đăng ký phải bằng hoặc sau giờ công khai.' : 'Chọn giờ mở đăng ký từ thời điểm hiện tại trở đi.');
    if (!(opens < closes))
        throw new Error('Giờ đóng đăng ký phải sau giờ mở đăng ký.');
    if (!(closes <= new Date(startTime)))
        throw new Error('Giờ đóng đăng ký phải bằng hoặc trước giờ bắt đầu hoạt động.');
    return {
        ...(publishAt ? { publishAtUtc: publishAt.toISOString() } : {}),
        registrationOpensAt: opens.toISOString(),
        registrationClosesAt: closes.toISOString(),
    };
}

function RegistrationFields({ activity, disabled }) {
    return (
        <>
            <label>Mở đăng ký <input name="opens" type="datetime-local" defaultValue={localValue(activity.registrationOpensAt)} required disabled={disabled} /></label>
            <label>Đóng đăng ký <input name="closes" type="datetime-local" defaultValue={localValue(activity.registrationClosesAt)} required disabled={disabled} /></label>
        </>
    );
}

function PublicationAction({ expanded, panelId, onToggle, disabled }) {
    return (
        <button type="button" className="v2-button" aria-expanded={expanded} aria-controls={panelId}
            onClick={onToggle} disabled={disabled}>
            Lịch công khai <ChevronDown size={15} aria-hidden="true" />
        </button>
    );
}

export default function ActivityPublicationControl({ api, activity, access, busy, hasUnsavedContent, onSaved, expanded, onToggle }) {
    const panelId = useId();
    const [pending, setPending] = useState(false);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const alive = useRef(true);
    const lock = useRef(false);
    const requestKey = useRef(null);
    const [confirmed, setConfirmed] = useState(activity);
    useEffect(() => {
        alive.current = true;
        return () => {
            alive.current = false;
        };
    }, []);
    useEffect(() => {
        setConfirmed(activity);
    }, [activity]);
    const canManage = canManageActivityPublication(confirmed, access);
    const known = typeof confirmed.isPublished === 'boolean';
    const messages = <>{error && <p role="alert">{error}</p>}{notice && <p role="status">{notice}</p>}</>;
    const toggle = async (event, target = !confirmed.isPublished) => {
        event.preventDefault();
        if (lock.current || busy || hasUnsavedContent || !canManage) return;
        let window;
        if (target) {
            try { window = registrationWindow(event.currentTarget, confirmed.startTime); }
            catch (issue) { setError(issue.message); return; }
        }
        lock.current = true;
        setPending(true);
        setError('');
        setNotice('');
        const fingerprint = JSON.stringify([confirmed.id, confirmed.publicationVersion, target, window]);
        if (requestKey.current?.fingerprint !== fingerprint)
            requestKey.current = { fingerprint, key: crypto.randomUUID() };
        try {
            const saved = await saveActivityPublication(api, confirmed, target, requestKey.current.key, window);
            if (!alive.current) return;
            setConfirmed({ ...confirmed, ...saved });
            setNotice(window?.publishAtUtc ? 'Đã lưu lịch công khai.' : target ? 'Đã công khai hoạt động.'
                : confirmed.publishAtUtc ? 'Đã hủy lịch công khai.' : 'Đã ẩn hoạt động khỏi các trang công khai.');
            publishPublicMediaSaved('activity', activity.id);
            onSaved();
        } catch (issue) {
            if (alive.current)
                setError(
                    [404, 405, 501].includes(issue.status)
                        ? 'Máy chủ chưa hỗ trợ publish/unpublish. Trạng thái hoạt động chưa thay đổi.'
                        : issue.message || 'Không thể đổi trạng thái công khai.',
                );
        } finally {
            lock.current = false;
            if (alive.current) setPending(false);
        }
    };
    if (!confirmed.publicationVersion && !confirmed.sourceApplicationId && ['DRAFT', 'PUBLISHED', 'CLOSED'].includes(confirmed.publicationStatus)) {
        const operation = confirmed.publicationStatus === 'DRAFT' ? 'PUBLISH' : confirmed.publicationStatus === 'PUBLISHED' ? 'CLOSE' : null;
        const allowed = access?.isManager === true && (!Array.isArray(access.permissions) || access.permissions.includes('activity.publish'));
        const publish = operation === 'PUBLISH';
        const disabled = !allowed || pending || busy || hasUnsavedContent;
        const submit = async (event) => {
            event.preventDefault();
            if (lock.current || disabled || !operation) return;
            const payload = { operation, expectedVersion: confirmed.version };
            if (publish) {
                try { Object.assign(payload, registrationWindow(event.currentTarget, confirmed.startTime)); }
                catch (issue) { setError(issue.message); return; }
            }
            lock.current = true; setPending(true); setError('');
            const fingerprint = JSON.stringify([confirmed.id, payload]);
            if (requestKey.current?.fingerprint !== fingerprint) requestKey.current = { fingerprint, key: crypto.randomUUID() };
            try {
                const saved = await api.updateActivity(confirmed.id, payload, requestKey.current.key);
                if (String(saved?.id) !== String(confirmed.id) || saved.publicationStatus !== (operation === 'PUBLISH' ? 'PUBLISHED' : 'CLOSED') || !saved.version || saved.version === confirmed.version)
                    throw new Error('Máy chủ chưa xác nhận chuyển trạng thái. Tải lại hoạt động.');
                if (alive.current) { setConfirmed({ ...confirmed, ...saved }); setNotice(operation === 'PUBLISH' ? 'Đã công khai hoạt động.' : 'Đã đóng đăng ký.'); publishPublicMediaSaved('activity', activity.id); onSaved(); }
            } catch (issue) { if (alive.current) setError(issue.message); }
            finally { lock.current = false; if (alive.current) setPending(false); }
        };
        return <>
            <section className="v2-activity-operation v2-activity-operation--publication" aria-label="Công khai hoạt động">
                <div className="v2-activity-operation-control">
                    <span>{publish ? 'Bản nháp' : operation === 'CLOSE' ? 'Đã công khai' : 'Đã đóng đăng ký'}</span>
                    {publish && <PublicationAction expanded={expanded} panelId={panelId} onToggle={onToggle} disabled={disabled} />}
                    {operation === 'CLOSE' && <form onSubmit={submit}>
                        <button type="submit" className="v2-button" disabled={disabled}>Đóng đăng ký</button>
                    </form>}
                </div>
                {messages}
            </section>
            {publish && <section id={panelId} hidden={!expanded} className="v2-activity-operation-details" aria-label="Lịch công khai">
                <form key={confirmed.version} onSubmit={submit}>
                    <p>Chọn cửa sổ đăng ký theo giờ Việt Nam trước khi công khai.</p>
                    <RegistrationFields activity={confirmed} disabled={disabled} />
                    <button type="submit" className="v2-button" disabled={disabled}>Công khai bản nháp</button>
                </form>
            </section>}
        </>;
    }
    const canSetSchedule = known && !confirmed.isPublished && canManage;
    const disabled = pending || busy || hasUnsavedContent;
    return <>
        <section className="v2-activity-operation v2-activity-operation--publication" aria-label="Công khai hoạt động">
            <div className="v2-activity-operation-control">
                <span>{known ? (confirmed.isPublished ? 'Đã công khai' : confirmed.publishAtUtc ? 'Đã hẹn công khai' : 'Chưa công khai') : 'Chưa đồng bộ'}</span>
                {canSetSchedule ? <PublicationAction expanded={expanded} panelId={panelId} onToggle={onToggle} disabled={disabled} /> : (
                    <button type="button" role="switch" aria-label="Công khai hoạt động"
                        aria-checked={confirmed.isPublished === true} aria-busy={pending}
                        disabled={disabled || !canManage} onClick={toggle}>
                        <span />
                    </button>
                )}
            </div>
            {messages}
        </section>
        {canSetSchedule && <section id={panelId} hidden={!expanded} className="v2-activity-operation-details" aria-label="Lịch công khai">
                <form key={confirmed.publicationVersion} onSubmit={toggle}>
                    <p>Các mốc dùng giờ Việt Nam.</p>
                    <label>
                        Hẹn giờ công khai (tùy chọn)
                        <input name="publishAt" type="datetime-local" defaultValue={localValue(confirmed.publishAtUtc)} disabled={disabled} />
                    </label>
                    <RegistrationFields activity={confirmed} disabled={disabled} />
                    <button type="submit" className="v2-button" disabled={disabled}>
                        Lưu mốc công khai
                    </button>
                    {confirmed.publishAtUtc && <button type="button" className="v2-button"
                        disabled={disabled} onClick={(event) => toggle(event, false)}>
                        Hủy lịch công khai
                    </button>}
                </form>
        </section>}
    </>;
}
