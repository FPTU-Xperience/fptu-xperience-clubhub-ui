import PersonProfileLink from '../PersonProfileLink';
import { Link } from 'react-router-dom';
import { useEffect, useId, useRef, useState } from 'react';
import { ClipboardCheck, FileUp, Gift, RefreshCw, Trophy } from 'lucide-react';
import ContestSubmissions from './ContestSubmissions';
import './ActivityContest.css';

const labels = {
    ROUND_RESULT: 'Kết quả vòng thi',
    QUIZ_RESULT: 'Kết quả quiz',
    PRODUCT_REVIEW: 'Chấm sản phẩm',
    PENALTY: 'Điểm phạt',
};
const empty = { attendancePoints: 0, verifiedActionPoints: 0, maxJudgePoints: 1000, prizes: [] };
const number = (value) => new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 4 }).format(value);

export function useActivityContest(api, activityId, identity = '') {
    const [result, setResult] = useState(null);
    const [attempt, retry] = useState(0);
    const current = result && result.api === api && result.activityId === activityId && result.identity === identity
        ? result : null;
    useEffect(() => {
        let active = true;
        if (!activityId) return;
        api.request(`/api/activities/${activityId}/contest`)
            .then((data) => {
                if (
                    typeof data?.enabled !== 'boolean' ||
                    typeof data?.version !== 'string' ||
                    (data.enabled && (!Array.isArray(data.standings) || !Array.isArray(data.prizes)))
                )
                    throw new Error('Phản hồi về cuộc thi không hợp lệ.');
                if (active) setResult({ api, activityId, identity, attempt, data, error: '' });
            })
            .catch((error) => {
                if (active) setResult(previous => ({
                    api, activityId, identity, attempt,
                    data: previous && previous.api === api && previous.activityId === activityId && previous.identity === identity
                        ? previous.data : null,
                    error: error.message,
                }));
            });
        return () => {
            active = false;
        };
    }, [api, activityId, identity, attempt]);
    const refreshing = Boolean(activityId) && current?.attempt !== attempt;
    return { data: current?.data, error: refreshing ? '' : current?.error, refreshing, retry: () => retry(value => value + 1) };
}

const milestoneTime = new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'Asia/Ho_Chi_Minh',
});

export function ActivityMilestones({ activity, contest }) {
    const heading = useId();
    const [now, setNow] = useState(Date.now);
    const isContest = contest?.enabled === true;
    const activityType = isContest ? 'cuộc thi' : 'hoạt động';
    const milestones = [
        ['Mở đăng ký', activity.registrationOpensAt],
        ['Đóng đăng ký', activity.registrationClosesAt],
        [`Bắt đầu ${activityType}`, activity.startTime],
        [`Kết thúc ${activityType}`, activity.endTime],
    ];
    if (isContest) milestones.push(['Tổng kết và chốt điểm', contest.finalizedAt, 'Chưa chốt điểm']);
    const dates = milestones.map(([, value]) => new Date(value || ''));
    let currentIndex = -1;
    let currentTime = -Infinity;
    let nextTime = Infinity;
    for (const [index, date] of dates.entries()) {
        const timestamp = date.getTime();
        if (timestamp <= now && timestamp >= currentTime) {
            currentIndex = index;
            currentTime = timestamp;
        }
        if (timestamp > now) nextTime = Math.min(nextTime, timestamp);
    }
    useEffect(() => {
        const delay = Math.max(0, Math.min(nextTime - Date.now(), 60_000));
        const timer = setTimeout(() => setNow(Date.now()), delay);
        return () => clearTimeout(timer);
    }, [now, nextTime]);

    return (
        <section className="activity-contest activity-contest-timeline" aria-labelledby={heading}>
            <h2 id={heading}>Mốc thời gian {activityType}</h2>
            <dl>
                {milestones.map(([label, , emptyLabel], index) => {
                    const date = dates[index];
                    return (
                        <div key={label} aria-current={index === currentIndex ? 'step' : undefined}>
                            <dt>{label}</dt>
                            <dd>{Number.isFinite(date.getTime())
                                ? <time dateTime={date.toISOString()}>{milestoneTime.format(date)}</time>
                                : emptyLabel || 'Chưa công bố'}</dd>
                        </div>
                    );
                })}
            </dl>
        </section>
    );
}

export function ContestStandingsTable({ standings, busy, onScore }) {
    return (
        <div className="activity-contest-scroll">
            <table>
                <thead>
                    <tr>
                        <th scope="col">Hạng</th>
                        <th scope="col">Người tham gia</th>
                        <th scope="col">Điểm thi</th>
                        {onScore && <th scope="col">Thao tác</th>}
                    </tr>
                </thead>
                <tbody>
                    {standings.map((row) => (
                        <tr key={row.userId}>
                            <td>{row.rank || '—'}</td>
                            <td><PersonProfileLink userId={row.userId}>{row.displayName}</PersonProfileLink></td>
                            <td>{row.rank ? number(row.score) : 'Chưa có kết quả'}</td>
                            {onScore && <td><button type="button" disabled={busy} onClick={() => onScore(row.userId)}>Chấm điểm</button></td>}
                        </tr>
                    ))}
                    {!standings.length && <tr><td colSpan={onScore ? 4 : 3}>Chưa có người đăng ký tham gia.</td></tr>}
                </tbody>
            </table>
        </div>
    );
}

export default function ActivityContest({ api, activityId, clubId, contest, settings = false, allowSubmissions = false, onShowRewards, onChanged }) {
    const { data, error, refreshing, retry } = contest;
    const [form, setForm] = useState(empty);
    const [catalog, setCatalog] = useState([]);
    const [catalogError, setCatalogError] = useState('');
    const [issue, setIssue] = useState('');
    const [notice, setNotice] = useState('');
    const [saving, setSaving] = useState(false);
    const busy = saving || refreshing;
    const [selected, setSelected] = useState('');
    const lock = useRef(false),
        pending = useRef(null);
    useEffect(() => {
        if (data) setForm({ ...empty, ...data, prizes: data.prizes || [] });
    }, [data]);
    useEffect(() => {
        let active = true;
        setCatalog([]);
        setCatalogError('');
        if (settings && data?.canManage && clubId)
            api.request(`/api/clubs/${clubId}/rewards?pageSize=100`)
                .then((value) => {
                    if (!Array.isArray(value?.items)) throw new Error('Danh mục quà không hợp lệ.');
                    if (active) setCatalog(value.items.filter((row) => row.status === 'PUBLISHED'));
                })
                .catch((error) => {
                    if (active) setCatalogError(error.message);
                });
        return () => {
            active = false;
        };
    }, [api, clubId, settings, data?.canManage]);
    const save = async (method, suffix, body) => {
        if (lock.current || refreshing) return;
        const text = JSON.stringify(body),
            fingerprint = `${method}:${suffix}:${text}`;
        if (pending.current?.fingerprint !== fingerprint) pending.current = { fingerprint, key: crypto.randomUUID() };
        lock.current = true;
        setSaving(true);
        setIssue('');
        setNotice('');
        try {
            const saved = await api.request(`/api/activities/${activityId}/contest${suffix}`, {
                method,
                body: text,
                headers: { 'Idempotency-Key': pending.current.key },
            });
            if (Number(saved?.activityId) !== Number(activityId) || !saved.version)
                throw new Error('Chưa xác nhận được thay đổi của cuộc thi.');
            pending.current = null;
            setNotice(
                body.submissionId ? 'Đã lưu điểm bài thi.' : suffix
                    ? 'Đã lưu kết quả có minh chứng. Cập nhật cùng loại và mã action sẽ thay thế điểm cũ, giữ lịch sử.'
                    : 'Đã lưu cài đặt cuộc thi.',
            );
            retry();
            onChanged?.();
            return true;
        } catch (error) {
            setIssue(error.message);
            if (error.status === 409) retry();
            return false;
        } finally {
            lock.current = false;
            setSaving(false);
        }
    };
    if (error)
        return (
            <section className="activity-contest">
                <p role="alert">Không tải được thông tin cuộc thi: {error}</p>
                <button type="button" onClick={retry}>
                    Thử lại
                </button>
            </section>
        );
    if (!data) return settings ? <p role="status">Đang tải thông tin cuộc thi…</p> : null;
    if (!data.enabled) return null;
    const canReviewSubmissions = settings && data.canManage;
    const attendance = data.requiresAttendance == null ? null : data.requiresAttendance
        ? 'Thí sinh cần điểm danh để được xếp hạng.'
        : 'Cuộc thi không yêu cầu điểm danh.';
    const resultStatus = data.awardedAt
        ? 'Đã trao quà theo kết quả cuối cùng.'
        : data.finalizedAt
            ? 'Đã chốt kết quả · đang đồng bộ quà tự động.'
            : null;
    const pendingVerifications = data.pendingVerifications > 0 && (
        <p>Còn {data.pendingVerifications} mục cần xác minh trước khi chốt kết quả.</p>
    );
    const prizes = data.prizes.length > 0 && (
        <ul className="activity-contest-prizes">
            {data.prizes.map((prize, i) => (
                <li key={i}>
                    <strong>Hạng {prize.fromRank}{prize.toRank !== prize.fromRank ? `–${prize.toRank}` : ''}</strong>
                    {' · '}{prize.label || catalog.find((x) => x.id === prize.rewardId)?.label || 'Quà đã cấu hình'}
                </li>
            ))}
        </ul>
    );
    const submissions = (canReviewSubmissions || allowSubmissions) && (data.submissionsAvailable === true ? (
        <ContestSubmissions api={api} activityId={activityId} maxScore={data.maxJudgePoints} gradeBusy={busy}
            onGrade={canReviewSubmissions ? (entry, score, reason) => save('POST', '/scores', {
                expectedVersion: data.version, userId: entry.userId, submissionId: entry.id,
                kind: 'PRODUCT_REVIEW', score, reason,
            }) : undefined} />
    ) : <p role="status">Tính năng nộp bài thi sẽ khả dụng khi máy chủ được cập nhật.</p>);
    const messages = <>
        {(issue || catalogError) && <p role="alert">{issue || catalogError}</p>}
        {notice && <p role="status">{notice}</p>}
    </>;

    if (!settings) {
        return (
            <section className="activity-contest activity-contest-public" aria-label="Cuộc thi">
                <section className="contest-leaderboard" aria-label="Bảng xếp hạng">
                    <header className="contest-leaderboard-header">
                        <div className="contest-leaderboard-heading">
                            <span className="contest-section-icon"><Trophy size={22} aria-hidden="true" /></span>
                            <div>
                                <h2>Bảng xếp hạng</h2>
                                <p>Điểm thi riêng cho hoạt động, không cộng vào XP hoặc trừ số dư ví.</p>
                            </div>
                        </div>
                        <button className="contest-action" type="button" disabled={busy} onClick={retry}>
                            <RefreshCw size={16} aria-hidden="true" /> Tải lại
                        </button>
                    </header>
                    {messages}
                    {(resultStatus || pendingVerifications) && (
                        <div className="contest-result-status" data-finalized={Boolean(resultStatus)}>
                            {resultStatus && <p role="status">{resultStatus}</p>}
                            {pendingVerifications}
                        </div>
                    )}
                    {data.standings.length > 0 ? (
                        <ContestStandingsTable standings={data.standings} busy={busy} />
                    ) : (
                        <div className="contest-empty-standings">
                            <Trophy size={24} aria-hidden="true" />
                            <p>Chưa có người đăng ký tham gia.</p>
                        </div>
                    )}
                </section>
                {(submissions || attendance || prizes || onShowRewards) && (
                    <div className="contest-sidebar">
                        {(submissions || attendance) && (
                            <div className="contest-information-card">
                                {submissions && (
                                    <div className="contest-card-content">
                                        <span className="contest-section-icon"><FileUp size={19} aria-hidden="true" /></span>
                                        <div className="contest-card-body">{submissions}</div>
                                    </div>
                                )}
                                {attendance && (
                                    <p className="contest-attendance"><ClipboardCheck size={16} aria-hidden="true" />{attendance}</p>
                                )}
                            </div>
                        )}
                        {(prizes || onShowRewards) && (
                            <section className="contest-information-card contest-card-content">
                                <span className="contest-section-icon"><Gift size={19} aria-hidden="true" /></span>
                                <div className="contest-card-body">
                                    <h3>Phần thưởng</h3>
                                    {prizes}
                                    {onShowRewards && (
                                        <button className="contest-action" type="button" onClick={onShowRewards}>
                                            Xem phần thưởng của hoạt động
                                        </button>
                                    )}
                                </div>
                            </section>
                        )}
                    </div>
                )}
            </section>
        );
    }

    return (
        <section className="activity-contest" aria-label="Cài đặt cuộc thi">
            <header>
                <div>
                    <h2>Quản lý cuộc thi</h2>
                    <p>Điểm thi riêng cho hoạt động, không cộng vào XP hoặc trừ số dư ví.</p>
                </div>
                <button type="button" disabled={busy} onClick={retry}>
                    Tải lại
                </button>
            </header>
            {messages}
            {attendance && <p>{attendance}</p>}
            {submissions}
            {data.canManage && (
                <form
                    onSubmit={(event) => {
                        event.preventDefault();
                        save('PUT', '', {
                            expectedVersion: data.version,
                            enabled: data.enabled,
                            attendancePoints: data.requiresAttendance === false ? 0 : Number(form.attendancePoints),
                            verifiedActionPoints: Number(form.verifiedActionPoints),
                            maxJudgePoints: Number(form.maxJudgePoints),
                            prizes: form.prizes.map((p) => ({
                                fromRank: Number(p.fromRank),
                                toRank: Number(p.toRank),
                                rewardId: p.rewardId,
                            })),
                        });
                    }}
                >
                    <fieldset disabled={busy || !data.canConfigure}>
                        <legend>Thể lệ và quà tự động</legend>
                        <p>Cấu hình sẽ khóa khi cuộc thi bắt đầu.</p>
                        <div className="activity-contest-grid">
                            {[
                                ['maxJudgePoints', 'Điểm tối đa mỗi action chấm thi'],
                                ...(data.requiresAttendance === false ? [] : [['attendancePoints', 'Điểm mỗi phiên điểm danh đã xác minh']]),
                                ['verifiedActionPoints', 'Điểm mỗi action hoàn thành đã xác minh'],
                            ].map(([key, title]) => (
                                <label key={key}>
                                    {title}
                                    <input
                                        type="number"
                                        min={key === 'maxJudgePoints' ? 1 : 0}
                                        max={key === 'maxJudgePoints' ? 100000 : 10000}
                                        step="0.0001"
                                        required
                                        value={form[key]}
                                        onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                                    />
                                </label>
                            ))}
                        </div>
                        <p>
                            Nên dùng kết quả vòng thi, quiz hoặc chấm sản phẩm làm điểm chính. Điểm danh/action
                            đã xác minh là điểm cộng tùy chọn; điểm phạt phải kèm lý do.
                        </p>
                        {Number(clubId) > 0 ? (
                            <>
                                <h3>Quà theo thứ hạng</h3>
                                {!catalog.length && (
                                    <p>
                                        Chưa có quà CLB đã công bố để chọn. Tạo và công bố quà trong mục Quà
                                        tặng trước.
                                    </p>
                                )}
                                {form.prizes.map((prize, index) => (
                                    <div className="activity-contest-prize" key={index}>
                                        <label>
                                            Từ hạng
                                            <input
                                                type="number"
                                                min="1"
                                                max="100000"
                                                required
                                                value={prize.fromRank}
                                                onChange={(e) =>
                                                    setForm({
                                                        ...form,
                                                        prizes: form.prizes.map((p, i) =>
                                                            i === index
                                                                ? { ...p, fromRank: e.target.value }
                                                                : p,
                                                        ),
                                                    })
                                                }
                                            />
                                        </label>
                                        <label>
                                            Đến hạng
                                            <input
                                                type="number"
                                                min={prize.fromRank || 1}
                                                max="100000"
                                                required
                                                value={prize.toRank}
                                                onChange={(e) =>
                                                    setForm({
                                                        ...form,
                                                        prizes: form.prizes.map((p, i) =>
                                                            i === index ? { ...p, toRank: e.target.value } : p,
                                                        ),
                                                    })
                                                }
                                            />
                                        </label>
                                        <label>
                                            Quà trao tự động
                                            <select
                                                required
                                                value={prize.rewardId}
                                                onChange={(e) =>
                                                    setForm({
                                                        ...form,
                                                        prizes: form.prizes.map((p, i) =>
                                                            i === index
                                                                ? { ...p, rewardId: e.target.value }
                                                                : p,
                                                        ),
                                                    })
                                                }
                                            >
                                                <option value="">Chọn quà</option>
                                                {catalog.map((gift) => (
                                                    <option key={gift.id} value={gift.id}>
                                                        {gift.label}
                                                    </option>
                                                ))}
                                            </select>
                                        </label>
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setForm({
                                                    ...form,
                                                    prizes: form.prizes.filter((_, i) => i !== index),
                                                })
                                            }
                                        >
                                            Bỏ dải hạng
                                        </button>
                                    </div>
                                ))}
                                <button
                                    type="button"
                                    disabled={form.prizes.length >= 20 || !catalog.length}
                                    onClick={() =>
                                        setForm({
                                            ...form,
                                            prizes: [
                                                ...form.prizes,
                                                { fromRank: '', toRank: '', rewardId: '' },
                                            ],
                                        })
                                    }
                                >
                                    Thêm quà theo hạng
                                </button>
                                <p>
                                    Đồng điểm cùng hạng (1, 1, 3); mọi người cùng hạng nhận quà tương ứng. Quà
                                    được cấp miễn phí sau khi hoạt động kết thúc và kết quả đã chốt.
                                </p>
                            </>
                        ) : (
                            <section>
                                <h3>Quà cấp trường theo thứ hạng</h3>
                                <p>
                                    Phần thưởng được CTSV cấu hình theo điều kiện thứ hạng và tự động trao sau
                                    khi chốt kết quả.
                                </p>
                                <Link to={`/activities/${activityId}?tab=rewards`}>
                                    Xem phần thưởng của hoạt động →
                                </Link>
                            </section>
                        )}
                        <button type="submit">Lưu cài đặt cuộc thi</button>
                    </fieldset>
                    {!data.canConfigure && <p>Thể lệ đã khóa vì cuộc thi đã bắt đầu, kết thúc hoặc chốt kết quả.</p>}
                </form>
            )}
            <>
                    {resultStatus && <p role="status">{resultStatus}</p>}
                    {pendingVerifications}
                    {prizes}
                    <ContestStandingsTable standings={data.standings} busy={busy}
                        onScore={data.canScore ? (id) => setSelected(String(id)) : undefined} />
                    {data.canScore && selected && (
                        <form
                            onSubmit={(event) => {
                                event.preventDefault();
                                const fields = new FormData(event.currentTarget);
                                save('POST', '/scores', {
                                    expectedVersion: data.version,
                                    userId: Number(selected),
                                    actionKey: fields.get('actionKey'),
                                    kind: fields.get('kind'),
                                    score: Number(fields.get('score')),
                                    reason: fields.get('reason'),
                                    evidence: fields.get('evidence'),
                                });
                            }}
                        >
                            <fieldset disabled={busy}>
                                <legend>
                                    Chấm cho {data.standings.find((x) => String(x.userId) === selected)?.displayName}
                                </legend>
                                <div className="activity-contest-grid">
                                    <label>
                                        Loại action
                                        <select name="kind">
                                            {Object.entries(labels).map(([key, title]) => (
                                                <option key={key} value={key}>
                                                    {title}
                                                </option>
                                            ))}
                                        </select>
                                    </label>
                                    <label>
                                        Mã vòng / bài / action
                                        <input
                                            name="actionKey"
                                            maxLength="100"
                                            required
                                            placeholder="Ví dụ: vong-1 hoặc san-pham"
                                        />
                                    </label>
                                    <label>
                                        Điểm
                                        <input
                                            name="score"
                                            type="number"
                                            step="0.0001"
                                            min={-data.maxJudgePoints}
                                            max={data.maxJudgePoints}
                                            required
                                        />
                                    </label>
                                    <label>
                                        Minh chứng / kết quả nguồn
                                        <input name="evidence" minLength="3" maxLength="1000" required />
                                    </label>
                                </div>
                                <label>
                                    Lý do / nhận xét
                                    <textarea name="reason" minLength="5" maxLength="1000" required />
                                </label>
                                <p>
                                    Điểm phạt dùng số âm. Sửa điểm bằng cùng loại và mã action; lịch sử cũ được giữ lại.
                                </p>
                                <button type="submit">Xác nhận điểm thi</button>
                            </fieldset>
                        </form>
                    )}
                    {data.scoreHistory?.length > 0 && (
                        <details>
                            <summary>Lịch sử chấm và sửa điểm</summary>
                            <ul>
                                {data.scoreHistory.map((row) => (
                                    <li key={row.id}>
                                        {labels[row.kind]} · {row.actionKey} · <PersonProfileLink userId={row.userId}>Người tham gia #{row.userId}</PersonProfileLink> ·{' '}
                                        {number(row.score)} · {row.reason} · {row.evidence}
                                    </li>
                                ))}
                            </ul>
                        </details>
                    )}
            </>
        </section>
    );
}
