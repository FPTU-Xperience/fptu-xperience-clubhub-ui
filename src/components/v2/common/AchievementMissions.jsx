import { useEffect, useId, useState } from 'react';
import { CalendarCheck, Clock3, Gift, Plus, Trophy } from 'lucide-react';
import MissionActivities, { MissionActivityRow, MissionAvailabilitySkeleton } from './MissionActivities';
import { filterAchievementMissions } from '../../../services/mission-availability';
import useMissionAvailability from './useMissionAvailability';
import MissionRewardPreview from './MissionRewardPreview';
import PageState from '../PageState';
import V2Modal from './modal/V2Modal';
import './AchievementMissions.scss';

const endpoint = '/api/achievement-missions';
const kindLabel = { ATTENDANCE: 'Tham gia hoạt động', TENURE: 'Thâm niên thành viên' };

function getPath(filters, suffix = '') {
    return endpoint + suffix + '?' + new URLSearchParams(filters);
}

export function loadAchievementMissions(api, filters, signal) {
    return api.request(getPath(filters), { signal });
}

function mutate(api, path, method, body, key) {
    return api.request(path, {
        method,
        headers: { 'Idempotency-Key': key },
        body: JSON.stringify(body),
    });
}

export function MissionCard({ item, manage, onToggle, busy }) {
    const label = useId();
    const tenure = item.kind === 'TENURE';
    const unit = tenure ? 'tháng' : 'hoạt động';
    const Icon = tenure ? Clock3 : CalendarCheck;
    const status = item.awardedAt ? 'Đã nhận thưởng'
        : item.needsMembership ? 'Dành cho thành viên'
        : !item.reward.available ? 'Phần thưởng tạm ngưng'
        : item.current >= item.target ? 'Đang ghi nhận phần thưởng' : 'Đang thực hiện';

    return (
        <article className="achievement-card" data-earned={Boolean(item.awardedAt)}>
            <div className="achievement-card-main">
                <div className="achievement-card-copy">
                    <span className="achievement-meta"><Icon size={16} aria-hidden="true" /> {kindLabel[item.kind]}
                        {item.clubName && <span>· {item.clubName}</span>}
                        {item.semesterCode && <span>· {item.semesterCode}</span>}
                    </span>
                    <h3 id={label}>{item.title}</h3>
                    {item.description && <p>{item.description}</p>}
                    {item.tenureClubName && item.clubId === 0 && <p>CLB áp dụng: {item.tenureClubName}</p>}
                </div>
                {!manage && <div className="achievement-ring" aria-hidden="true">
                    <svg viewBox="0 0 48 48" focusable="false">
                        <circle cx="24" cy="24" r="20" />
                        <circle cx="24" cy="24" r="20" pathLength="100" strokeDasharray={item.percent + ' 100'} />
                    </svg>
                    <span>{item.percent}%</span>
                </div>}
            </div>
            {!manage && <div className="achievement-progress">
                <div><strong>{item.current} / {item.target} {unit}</strong><span>{status}</span></div>
                <progress max={item.target} value={item.current} aria-labelledby={label} />
            </div>}
            <MissionActivities count={item.activities.length} label="Hoạt động được tính">
                {item.activities.map((activity) => <MissionActivityRow key={activity.id} activityId={activity.id} title={activity.title} />)}
            </MissionActivities>
            <footer className="achievement-card-footer">
                <span><Gift size={16} aria-hidden="true" /> {item.reward.label}</span>
                <MissionRewardPreview reward={item.reward} />
                {manage && <>
                    <small>{item.published ? 'Đang mở' : 'Tạm dừng'} · Mục tiêu {item.target} {unit} · {item.granted} đã nhận</small>
                    <button className="v2-button" type="button" disabled={busy || (!item.published && !item.reward.available)}
                        onClick={() => onToggle(item)}>{item.published ? 'Tạm dừng' : 'Mở lại'}</button>
                </>}
            </footer>
        </article>
    );
}

function ClubMissionForm({ api, clubId, onClose, onCreated }) {
    const formId = useId();
    const [options, setOptions] = useState(null);
    const [revision, setRevision] = useState(0);
    const [kind, setKind] = useState('ATTENDANCE');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [attempt, setAttempt] = useState(null);

    useEffect(() => {
        const controller = new AbortController();
        api.request(getPath({ clubId }, '/options'), { signal: controller.signal }).then((data) => {
            if (!controller.signal.aborted) setOptions(data);
        }, () => {
            if (!controller.signal.aborted) setOptions({ error: true });
        });
        return () => controller.abort();
    }, [api, clubId, revision]);

    async function save(event) {
        event.preventDefault();
        if (busy) return;
        const values = new FormData(event.currentTarget);
        const body = {
            clubId: Number(clubId),
            title: values.get('title').trim(),
            description: values.get('description').trim(),
            target: Number(values.get('target')),
            rewardId: values.get('rewardId'),
            kind,
        };
        const fingerprint = JSON.stringify(body);
        const key = attempt?.fingerprint === fingerprint ? attempt.key : crypto.randomUUID();
        setAttempt({ fingerprint, key });
        setError('');
        setBusy(true);
        try {
            await mutate(api, endpoint, 'POST', body, key);
            onCreated();
        } catch (err) {
            setError(err.message || 'Chưa lưu được nhiệm vụ. Vui lòng thử lại.');
            setBusy(false);
        }
    }

    return (
        <V2Modal title="Tạo nhiệm vụ CLB" onClose={() => { if (!busy) onClose(); }}
            footer={<>
                <button className="v2-button" type="button" onClick={onClose} disabled={busy}>Hủy</button>
                <button className="v2-button v2-button--primary" type="submit" form={formId}
                    disabled={busy || !options?.rewards?.length}>{busy ? 'Đang công bố…' : 'Công bố nhiệm vụ'}</button>
            </>}>
            {options === null ? <PageState status="loading" /> : options.error ?
                <PageState status="error" onRetry={() => { setOptions(null); setRevision((n) => n + 1); }} /> :
                !options.rewards.length ?
                    <p>Hãy công bố ít nhất một phần quà trong Kho quà trước khi tạo nhiệm vụ.</p> : (
                        <form className="achievement-form" id={formId} onSubmit={save}>
                            <label>Tên nhiệm vụ<input name="title" required maxLength={100} /></label>
                            <label>Mô tả<textarea name="description" maxLength={1000} rows={3} /></label>
                            <label>Loại nhiệm vụ<select name="kind" value={kind} onChange={(e) => setKind(e.target.value)}>
                                {Object.entries(kindLabel).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                            </select></label>
                            <label>{kind === 'TENURE' ? 'Số tháng làm thành viên' : 'Số hoạt động cần tham gia'}
                                <input name="target" key={kind} type="number" min={1} max={kind === 'TENURE' ? 120 : 50} required />
                            </label>
                            <p className="achievement-hint">{kind === 'TENURE' ? 'Tính từ ngày CLB duyệt thành viên.' : 'Tính mỗi hoạt động có điểm danh xác nhận một lần, kể cả hoạt động 0 XP.'}</p>
                            <label>Phần quà từ kho CLB<select name="rewardId" required defaultValue="">
                                <option value="" disabled>Chọn phần quà</option>
                                {options.rewards.map((reward) => <option key={reward.id} value={reward.id}>{reward.label}</option>)}
                            </select></label>
                            {error && <p role="alert">{error}</p>}
                        </form>
                    )}
        </V2Modal>
    );
}

export default function AchievementMissions({ api, clubId, manage = false, embedded = false }) {
    const headingId = useId();
    const showHeading = Boolean(clubId || manage);
    const heading = embedded ? 'Nhiệm vụ của CLB' : 'Nhiệm vụ CLB';
    const [page, setPage] = useState(1);
    const [revision, setRevision] = useState(0);
    const [data, setData] = useState(null);
    const [creating, setCreating] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const { availability, loading: checkingActivities, error: activityError } = useMissionAvailability(api, {
        clubId, revision, enabled: !manage && data?.items?.some((item) => item.kind === 'ATTENDANCE'),
    });
    const items = manage ? data?.items || [] : filterAchievementMissions(data?.items || [], availability);

    useEffect(() => {
        const controller = new AbortController();
        const params = { scope: 'CLUB', page };
        if (clubId) params.clubId = clubId;
        if (manage) params.manage = true;
        loadAchievementMissions(api, params, controller.signal).then((value) => {
            if (!controller.signal.aborted) setData(value);
        }, (err) => {
            if (!controller.signal.aborted) setData({ error: err.message || 'Chưa tải được danh sách nhiệm vụ.' });
        });
        return () => controller.abort();
    }, [api, clubId, manage, page, revision]);

    const changePage = (next) => {
        setData(null);
        setPage(next);
    };
    const refresh = () => {
        setData(null);
        setRevision((n) => n + 1);
    };
    async function toggle(item) {
        setError('');
        setBusy(true);
        try {
            await mutate(api, endpoint + '/' + item.id + '/state', 'PATCH',
                { version: item.version, published: !item.published }, item.version);
            refresh();
        } catch (err) {
            setError(err.message || 'Chưa cập nhật được nhiệm vụ.');
        } finally {
            setBusy(false);
        }
    }

    return (
        <section className="achievement-missions"
            aria-labelledby={showHeading ? headingId : undefined} aria-label={showHeading ? undefined : heading}>
            {showHeading && <header className="achievement-header">
                <h2 id={headingId}><Trophy size={21} aria-hidden="true" /> {heading}</h2>
                {manage && <button className="v2-button v2-button--primary" type="button" onClick={() => setCreating(true)}>
                    <Plus size={17} aria-hidden="true" /> Tạo nhiệm vụ
                </button>}
            </header>}
            {error && <p role="alert">{error} <button className="v2-button" type="button" onClick={() => { setError(''); refresh(); }}>Tải lại</button></p>}
            {!data ? <PageState status="loading" /> : data.error || activityError ?
                <PageState status="error" description={data.error || activityError} onRetry={refresh} /> :
                checkingActivities ? <MissionAvailabilitySkeleton /> :
                !items.length ? <PageState status="empty" title={manage ? 'Chưa tạo nhiệm vụ nào' : 'Chưa có nhiệm vụ khả dụng'} /> :
                <div className="achievement-grid">{items.map((item) =>
                    <MissionCard key={item.id} item={item} manage={manage} busy={busy} onToggle={toggle} />
                )}</div>}
            {(page > 1 || data?.hasMore) && <nav className="achievement-actions" aria-label="Trang nhiệm vụ">
                <button className="v2-button" disabled={page === 1} onClick={() => changePage(page - 1)}>Trang trước</button>
                <span>Trang {page}</span>
                <button className="v2-button" disabled={!data?.hasMore} onClick={() => changePage(page + 1)}>Trang sau</button>
            </nav>}
            {creating && <ClubMissionForm api={api} clubId={clubId} onClose={() => setCreating(false)}
                onCreated={() => { setCreating(false); setPage(1); refresh(); }} />}
        </section>
    );
}
