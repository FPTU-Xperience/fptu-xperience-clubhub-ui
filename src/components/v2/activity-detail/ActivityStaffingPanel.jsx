import PersonProfileLink from '../PersonProfileLink';
import { Children, cloneElement, isValidElement, useEffect, useId, useRef, useState } from 'react';
import { useAuth } from '../../../context/AuthContext';
import PageState from '../PageState';
import V2Modal from '../common/modal/V2Modal';
import {
    mutateActivityStaffing,
    recruitmentPayload,
    staffingError,
    validateStaffingMutationReceipt,
} from '../../../services/activity-staffing';
import useActivityStaffing from './useActivityStaffing';
import './ActivityStaffingPanel.scss';

const label = (status) =>
    ({
        ASSIGNED: 'Đã phân công',
        ACTIVE: 'Đang thực hiện',
        REMOVED: 'Đã gỡ',
        COMPLETED: 'Hoàn thành',
        PENDING: 'Chờ xác nhận',
        VERIFIED: 'Đã xác nhận',
        REJECTED: 'Cần sửa',
        DRAFT: 'Bản nháp',
        OPEN: 'Đang tuyển',
        CLOSED: 'Đã đóng',
    })[status] || status;
const xp = (value) => new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 4 }).format(value);

function ActivityAssignmentRoster({ rows = [], contactPoint, status }) {
    const roles = [
        { kind: 'HOST', title: 'Host', empty: 'Chưa công bố Host.' },
        { kind: 'STAFF', title: 'Staff chính', empty: 'Chưa công bố staff chính.' },
    ];
    return (
        <div className="v2-staffing-roster">
            {roles.map(({ kind, title, empty }) => {
                const people = rows.filter((row) => row.assignmentKind === kind && row.displayName);
                const host = kind === 'HOST' && contactPoint?.source === 'FIRST_HOST' ? contactPoint.displayName : '';
                return (
                    <section key={kind}>
                        <h3>{title}</h3>
                        {people.length > 0 ? (
                            <ul>
                                {people.map(({ id, userId, displayName, actionName }) => (
                                    <li key={id}><h4><PersonProfileLink userId={userId}>{displayName}</PersonProfileLink></h4>{actionName && <span>{actionName}</span>}</li>
                                ))}
                            </ul>
                        ) : <p>{host ? <PersonProfileLink userId={contactPoint.userId}>{host}</PersonProfileLink>
                            : status === 'loading' ? 'Đang tải…' : status === 'error' ? 'Chưa tải được dữ liệu.' : empty}</p>}
                    </section>
                );
            })}
        </div>
    );
}

function StaffingField({ label, children }) {
    const id = useId();
    return (
        <div className="v2-staffing-field">
            <label htmlFor={id}>{label}</label>
            {cloneElement(Children.toArray(children).find(isValidElement), { id })}
        </div>
    );
}

function RecruitmentEditor({ data, busy, error, onClose, onSave }) {
    const recruitment = data.recruitment;
    const [draft, setDraft] = useState(() => ({
        title: recruitment?.title || 'Tuyển nhân sự hoạt động',
        description: recruitment?.description || '',
        visibility: recruitment?.visibility || 'PUBLIC',
        eligibility: recruitment?.eligibility || 'SCHOOL_STUDENTS',
        positions: data.actions.map((action) => {
            const old = recruitment?.positions.find((position) => String(position.actionRuleId) === String(action.id));
            return {
                actionRuleId: action.id,
                selected: Boolean(old),
                capacity: old?.capacity || action.expectedPeople || 1,
                assignmentKind: old?.assignmentKind || 'STAFF',
            };
        }),
    }));
    const change = (key, value) => setDraft((current) => ({ ...current, [key]: value }));
    return (
        <V2Modal
            title={recruitment ? 'Chỉnh sửa đợt tuyển nhân sự' : 'Tạo đợt tuyển nhân sự'}
            wide
            onClose={() => !busy && onClose()}
        >
            <form
                className="v2-staffing-form"
                onSubmit={(event) => {
                    event.preventDefault();
                    onSave(draft);
                }}
            >
                <fieldset disabled={busy}>
                    <StaffingField label={<> Tên đợt tuyển nhân sự </>}>
                        {' '}
                        <input
                            value={draft.title}
                            maxLength={120}
                            required
                            onChange={(event) => change('title', event.target.value)}
                        />{' '}
                    </StaffingField>
                    <StaffingField label={<> Mô tả </>}>
                        {' '}
                        <textarea
                            value={draft.description}
                            maxLength={2000}
                            rows={4}
                            onChange={(event) => change('description', event.target.value)}
                        />{' '}
                    </StaffingField>
                    <div className="v2-staffing-form-grid">
                        <StaffingField label={<> Hiển thị </>}>
                            {' '}
                            <select
                                value={draft.visibility}
                                onChange={(event) =>
                                    setDraft((current) => ({
                                        ...current,
                                        visibility: event.target.value,
                                        eligibility:
                                            event.target.value === 'PRIVATE' ? 'CLUB_MEMBERS' : current.eligibility,
                                    }))
                                }
                            >
                                <option value="PUBLIC">Công khai</option>
                                <option value="PRIVATE">Riêng tư trong CLB</option>
                            </select>{' '}
                        </StaffingField>
                        <StaffingField label={<> Đối tượng tham gia </>}>
                            {' '}
                            <select
                                value={draft.eligibility}
                                onChange={(event) => change('eligibility', event.target.value)}
                            >
                                {draft.visibility === 'PUBLIC' && (
                                    <option value="SCHOOL_STUDENTS">Sinh viên trường</option>
                                )}
                                <option value="CLUB_MEMBERS">Thành viên CLB</option>
                            </select>{' '}
                        </StaffingField>
                    </div>
                    <h3>Vị trí cho các nhiệm vụ đã duyệt</h3>
                    {draft.positions.map((position, index) => (
                        <div className="v2-staffing-position-editor" key={position.actionRuleId}>
                            <label className="v2-staffing-checkbox">
                                <input
                                    type="checkbox"
                                    checked={position.selected}
                                    onChange={(event) =>
                                        change(
                                            'positions',
                                            draft.positions.map((row, i) =>
                                                i === index ? { ...row, selected: event.target.checked } : row,
                                            ),
                                        )
                                    }
                                />
                                {data.actions[index].name}
                            </label>
                            {position.selected && (
                                <div className="v2-staffing-form-grid">
                                    <StaffingField label={<> Số vị trí · {data.actions[index].name} </>}>
                                        {' '}
                                        <input
                                            type="number"
                                            min="1"
                                            step="1"
                                            required
                                            max={data.actions[index].expectedPeople}
                                            value={position.capacity}
                                            onChange={(event) =>
                                                change(
                                                    'positions',
                                                    draft.positions.map((row, i) =>
                                                        i === index ? { ...row, capacity: event.target.value } : row,
                                                    ),
                                                )
                                            }
                                        />{' '}
                                    </StaffingField>
                                    <StaffingField label={<> Phân công · {data.actions[index].name} </>}>
                                        {' '}
                                        <select
                                            value={position.assignmentKind}
                                            onChange={(event) =>
                                                change(
                                                    'positions',
                                                    draft.positions.map((row, i) =>
                                                        i === index
                                                            ? { ...row, assignmentKind: event.target.value }
                                                            : row,
                                                    ),
                                                )
                                            }
                                        >
                                            <option value="STAFF">Staff hỗ trợ</option>
                                            <option value="HOST">Host hoạt động</option>
                                        </select>{' '}
                                    </StaffingField>
                                </div>
                            )}
                        </div>
                    ))}
                    <p>
                        Đợt tuyển này cũng xuất hiện trong mục Phân công và tuyển nhân sự của CLB. Người được chọn vẫn
                        cần hoàn thành hành động để được xét ghi nhận Xperience Point.
                    </p>
                    {error && <p role="alert">{error}</p>}
                    <footer>
                        <button type="button" className="v2-button" onClick={onClose}>
                            Hủy
                        </button>
                        <button className="v2-button v2-button--primary">{busy ? 'Đang lưu…' : 'Lưu đợt tuyển nhân sự'}</button>
                    </footer>
                </fieldset>
            </form>
        </V2Modal>
    );
}

export default function ActivityStaffingPanel({
    activityId,
    mode = 'recruitment',
    manager = false,
    manageStaffing = false,
    readOnly = false,
    onChanged,
    staffing,
    contactPoint,
}) {
    const { api, user } = useAuth();
    const localStaffing = useActivityStaffing(api, staffing ? null : activityId, user?.id, mode);
    const { data, status, error: readError, retry } = staffing ?? localStaffing;
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const [editing, setEditing] = useState(false);
    const [assigning, setAssigning] = useState(false);
    const [submitting, setSubmitting] = useState(null);
    const [reviewing, setReviewing] = useState(null);
    const [notice, setNotice] = useState('');
    const lock = useRef(false);
    const keys = useRef(new Map());
    const alive = useRef(true);
    useEffect(() => {
        alive.current = true;
        return () => {
            alive.current = false;
        };
    }, []);
    useEffect(() => {
        setNotice('');
        setEditing(false);
        setAssigning(false);
        setSubmitting(null);
        setReviewing(null);
        setError('');
    }, [api, activityId, mode, user?.id]);
    const reload = () => {
        setError('');
        setEditing(false);
        setAssigning(false);
        setSubmitting(null);
        setReviewing(null);
        retry();
    };
    const mutate = async (path, body, success, method = 'POST') => {
        if (lock.current || readOnly) return;
        lock.current = true;
        setBusy(true);
        setError('');
        setNotice('');
        const fingerprint = `${path}:${JSON.stringify(body)}`;
        if (!keys.current.has(fingerprint)) keys.current.set(fingerprint, crypto.randomUUID());
        try {
            const receipt = await mutateActivityStaffing(
                api,
                activityId,
                path,
                body,
                keys.current.get(fingerprint),
                method,
            );
            validateStaffingMutationReceipt(receipt, activityId, data.version);
            if (!alive.current) return;
            keys.current.delete(fingerprint);
            setNotice(success);
            setEditing(false);
            setAssigning(false);
            setSubmitting(null);
            setReviewing(null);
            retry();
            onChanged?.();
        } catch (issue) {
            if (alive.current) setError(staffingError(issue));
        } finally {
            lock.current = false;
            if (alive.current) setBusy(false);
        }
    };
    if (status === 'empty' && manageStaffing) {
        return (
            <section className="v2-activity-staffing">
                <h2>{mode === 'assignments' ? 'Phân công hoạt động' : 'Tuyển nhân sự'}</h2>
                {mode === 'assignments' && <ActivityAssignmentRoster contactPoint={contactPoint} status={status} />}
                <p className="v2-staffing-notice" role="status">
                    CTSV cần duyệt kế hoạch hoạt động và các nhiệm vụ trước khi bạn có thể {mode === 'assignments' ? 'phân công theo nhiệm vụ' : 'mở đợt tuyển nhân sự'}.
                </p>
                <button type="button" className="v2-button" onClick={reload}>Kiểm tra lại</button>
            </section>
        );
    }

    if (status !== 'populated') return (
        <>
            {mode === 'assignments' && <section className="v2-activity-staffing">
                <h2>Phân công hoạt động</h2>
                <ActivityAssignmentRoster contactPoint={contactPoint} status={status} />
            </section>}
            {(status !== 'empty' || mode !== 'assignments') && (
                <PageState status={status} title={status === 'empty' ? 'Chưa có đợt tuyển nhân sự' : undefined}
                    description={readError} onRetry={reload} />
            )}
        </>
    );
    const assignments =
        manager || data.capabilities?.canManageAssignments === true || data.capabilities?.canVerify === true
            ? data.assignments
            : data.assignments.filter(
                  (assignment) =>
                      assignment.userId != null && user?.id != null && String(assignment.userId) === String(user.id),
              );
    const caps = data.capabilities || {};
    const approved = data.applicationStatus === 'APPROVED';
    const recruitment = data.recruitment;
    const candidates = (data.eligibleAssignees || []).filter((person) =>
        !assigning || String(person.userId) !== String(assigning.userId),
    );
    const canRecruit = !readOnly && approved && caps.canManageRecruitment === true;
    const canAssign = !readOnly && approved && caps.canManageAssignments === true;
    const canReview = !readOnly && approved && caps.canReviewApplications === true;
    const editRecruitment = () => { setEditing(true); setError(''); };
    const roster = new Map((data.publicAssignments || []).map((row) => [row.id, row]));
    for (const assignment of assignments) {
        if (assignment.status !== 'REMOVED') roster.set(assignment.id, assignment);
    }
    return (
        <section className="v2-activity-staffing">
            <header>
                <div>
                    <h2>{mode === 'assignments' ? 'Phân công hoạt động' : 'Tuyển nhân sự'}</h2>
                    <p>
                        {mode === 'assignments'
                            ? 'Xem ai giữ vai trò Host hoặc Staff và nhiệm vụ của từng người.'
                            : 'Xem các vị trí cần tuyển và theo dõi đơn ứng tuyển.'}
                    </p>
                </div>
                <div className="v2-staffing-header-actions">
                    {mode === 'assignments' && canAssign && (
                        <button
                            type="button"
                            className="v2-button v2-button--primary"
                            disabled={busy || !data.actions.length}
                            onClick={() => { setAssigning(true); setError(''); }}
                        >
                            Thêm phân công
                        </button>
                    )}
                    {canRecruit && recruitment && mode === 'recruitment' && (
                        <button
                            type="button"
                            className="v2-button v2-button--primary"
                            disabled={busy || !data.actions.length}
                            onClick={editRecruitment}
                        >
                            Chỉnh sửa đợt tuyển nhân sự
                        </button>
                    )}
                </div>
            </header>
            {manageStaffing && approved && (mode === 'assignments' ? !canAssign : !canRecruit) && (
                <p className="v2-staffing-notice">Bạn chỉ có thể cập nhật nhân sự khi hoạt động còn mở và học kỳ của hoạt động đang diễn ra.</p>
            )}
            {manageStaffing && approved && !data.actions.length && (
                <p className="v2-staffing-notice">Kế hoạch đã duyệt chưa có nhiệm vụ để phân công hoặc tuyển người.</p>
            )}
            {!approved && (
                <p className="v2-staffing-notice">
                    Kế hoạch cần được CTSV duyệt trước khi phân công hoặc mở tuyển nhân sự.
                </p>
            )}
            {data.scoringStatus !== 'DEFERRED_BY_PRODUCT_OWNER' && (
                <p className="v2-staffing-notice">Nhận việc chưa được ghi nhận Xperience Point.</p>
            )}
            {error && !editing && !assigning && !reviewing && !submitting && <div><p role="alert">{error}</p><button type="button" className="v2-button" disabled={busy} onClick={reload}>Tải lại dữ liệu</button></div>}
            {notice && <p role="status">{notice}</p>}
            {mode === 'assignments' ? (
                <>
                    {!manager && !caps.canVerify && <p>Chỉ người gửi và người có quyền kiểm tra mới xem được minh chứng.</p>}
                    <ActivityAssignmentRoster rows={[...roster.values()]} contactPoint={contactPoint} />
                    {assignments.length > 0 && (
                        <div className="v2-staffing-assignment-list">
                            <h3>Chi tiết phân công và minh chứng</h3>
                            {assignments.map((assignment) => (
                                <article key={assignment.id}>
                                    <div className="v2-staffing-row">
                                        <div>
                                            <h3><PersonProfileLink userId={assignment.userId}>{assignment.displayName}</PersonProfileLink></h3>
                                            <p>
                                                {assignment.assignmentKind === 'HOST' ? 'Host' : 'Staff'} ·{' '}
                                                {assignment.actionName}
                                            </p>
                                            <span>{label(assignment.status)}</span>
                                        </div>
                                        {canAssign && (assignment.canReplace === true || assignment.canRemove === true) && (
                                            <div className="v2-staffing-header-actions">
                                                {assignment.canReplace === true && (
                                                    <button
                                                        type="button"
                                                        className="v2-button"
                                                        disabled={busy}
                                                        onClick={() => { setAssigning(assignment); setError(''); }}
                                                    >
                                                        Đổi người
                                                    </button>
                                                )}
                                                {assignment.canRemove === true && (
                                                    <button
                                                        type="button"
                                                        className="v2-button"
                                                        disabled={busy}
                                                        onClick={() =>
                                                            mutate(
                                                                `assignments/${encodeURIComponent(assignment.id)}/cancel`,
                                                                { expectedVersion: data.version },
                                                                'Đã gỡ phân công.',
                                                            )
                                                        }
                                                    >
                                                        Gỡ phân công
                                                    </button>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                    <div className="v2-staffing-metrics">
                                        <span>{assignment.verifiedOccurrences ?? 0} lượt đã xác minh</span>
                                        {Number.isFinite(assignment.pendingRawXp) && (
                                            <span>{xp(assignment.pendingRawXp)} raw Xperience Point chờ duyệt</span>
                                        )}
                                    </div>
                                    {!readOnly &&
                                        !busy &&
                                        data.isPublished &&
                                        assignment.canSubmit === true &&
                                        assignment.status !== 'REMOVED' &&
                                        String(assignment.userId) === String(user?.id) && (
                                            <button
                                                className="v2-button"
                                                type="button"
                                                onClick={() => {
                                                    setSubmitting(assignment);
                                                    setError('');
                                                }}
                                            >
                                                Nộp minh chứng lượt thực hiện
                                            </button>
                                        )}
                                    {assignment.completions?.length > 0 && (
                                        <details>
                                            <summary>Lượt thực hiện ({assignment.completions.length})</summary>
                                            {assignment.completions.map((completion) => (
                                                <div className="v2-staffing-row" key={completion.id}>
                                                    <div>
                                                        {completion.occurrenceLabel} · {label(completion.status)}
                                                        {completion.evidence && <p>{completion.evidence}</p>}
                                                        {completion.resources?.filter((resource) => /^https?:\/\//i.test(resource.url)).map((resource) => <p key={resource.id}><a href={resource.url} target="_blank" rel="noopener noreferrer">{resource.title}</a></p>)}
                                                    </div>
                                                    {!readOnly &&
                                                        approved &&
                                                        user?.id != null &&
                                                        String(assignment.userId) !== String(user.id) &&
                                                        caps.canVerify === true &&
                                                        completion.canVerify === true && (
                                                            <button
                                                                type="button"
                                                                disabled={busy}
                                                                className="v2-button"
                                                                onClick={() =>
                                                                    mutate(
                                                                        `action-completions/${encodeURIComponent(completion.id)}/verify`,
                                                                        {
                                                                            expectedVersion: data.version,
                                                                            completionVersion: completion.version,
                                                                        },
                                                                        'Đã xác minh lượt thực hiện; chưa cộng Xperience Point.',
                                                                    )
                                                                }
                                                            >
                                                                Xác minh hoàn thành
                                                            </button>
                                                        )}
                                                </div>
                                            ))}
                                        </details>
                                    )}
                                </article>
                            ))}
                        </div>
                    )}
                </>
            ) : !recruitment ? (
                canRecruit && data.actions.length > 0 ? (
                    <section className="v2-staffing-recruitment-heading">
                        <h3>Tạo đợt tuyển nhân sự đầu tiên</h3>
                        <p>Chọn các nhiệm vụ đã duyệt cần tuyển Host hoặc Staff.</p>
                        <button type="button" className="v2-button v2-button--primary" disabled={busy} onClick={editRecruitment}>
                            Tạo đợt tuyển nhân sự
                        </button>
                    </section>
                ) : !manageStaffing && <PageState status="empty" title="Chưa có đợt tuyển nhân sự" />
            ) : (
                <>
                    <div className="v2-staffing-recruitment-heading">
                        <h3>{recruitment.title}</h3>
                        <span>
                            {label(recruitment.status)} ·{' '}
                            {recruitment.visibility === 'PRIVATE' ? 'Riêng tư trong CLB' : 'Công khai'} ·{' '}
                            {recruitment.eligibility === 'CLUB_MEMBERS' ? 'Thành viên CLB' : 'Sinh viên trường'}
                        </span>
                        <p>{recruitment.description}</p>
                    </div>
                    {canRecruit && (
                        <div className="v2-staffing-toolbar">
                            {recruitment.status !== 'OPEN' && canRecruit && data.isPublished && (
                                <button
                                    className="v2-button"
                                    type="button"
                                    disabled={busy}
                                    onClick={() =>
                                        mutate(
                                            'recruitment/status',
                                            { status: 'OPEN', expectedVersion: data.version },
                                            'Đã mở nhận đơn tuyển nhân sự.',
                                            'PATCH',
                                        )
                                    }
                                >
                                    Mở nhận đơn
                                </button>
                            )}
                            {recruitment.status === 'OPEN' && (
                                <button
                                    className="v2-button"
                                    type="button"
                                    disabled={busy}
                                    onClick={() =>
                                        mutate(
                                            'recruitment/status',
                                            { status: 'CLOSED', expectedVersion: data.version },
                                            'Đã ngừng nhận đơn tuyển nhân sự.',
                                            'PATCH',
                                        )
                                    }
                                >
                                    Ngừng nhận đơn
                                </button>
                            )}
                        </div>
                    )}
                    <div className="v2-staffing-positions">
                        {recruitment.positions.map((position) => (
                            <article key={position.id}>
                                <h3>{position.actionName}</h3>
                                <p>
                                    {position.assignmentKind === 'HOST' ? 'Host' : 'Staff hỗ trợ'} ·{' '}
                                    {position.filledCount}/{position.capacity} vị trí đã duyệt
                                </p>
                                <p>
                                    {Number.isFinite(position.rawXpPerOccurrence)
                                        ? `${xp(position.rawXpPerOccurrence)} Xperience Point dự kiến mỗi lượt`
                                        : 'Vị trí này chưa có điểm dự kiến.'}
                                </p>
                                {position.myAssignmentId ? (
                                    <p className="v2-staffing-notice">Bạn đã nhận vị trí này.</p>
                                ) : position.myApplication?.status === 'PENDING' ? (
                                    <p role="status">Đơn của bạn đang chờ duyệt.</p>
                                ) : (
                                    <>
                                        {position.myApplication?.status === 'REJECTED' && <p>Đơn chưa được duyệt: {position.myApplication.reason}</p>}
                                        <button
                                            type="button"
                                            className="v2-button v2-button--primary"
                                            disabled={
                                                readOnly ||
                                                busy ||
                                                !approved ||
                                                recruitment.applicationWorkflow !== 'APPROVAL_REQUIRED_V1' ||
                                                recruitment.status !== 'OPEN' ||
                                                position.canJoin !== true
                                            }
                                            onClick={() =>
                                                mutate(
                                                    `recruitment/positions/${encodeURIComponent(position.id)}/join`,
                                                    { expectedVersion: data.version },
                                                    'Đã gửi đơn chờ duyệt. Phân công chỉ được tạo sau khi đơn được duyệt; chưa cộng Xperience Point.',
                                                )
                                            }
                                        >
                                            {position.myApplication?.status === 'REJECTED' ? 'Gửi lại đơn' : 'Đăng ký vị trí'}
                                        </button>
                                        {position.joinBlockReason && <p>{position.joinBlockReason}</p>}
                                        {recruitment.applicationWorkflow !== 'APPROVAL_REQUIRED_V1' && <p>Máy chủ chưa hỗ trợ đăng ký chờ duyệt.</p>}
                                    </>
                                )}
                            </article>
                        ))}
                    </div>
                    {(data.applications || []).length > 0 && <section>
                        <h3>{canReview ? 'Đơn đăng ký nhân sự' : 'Đơn đăng ký của bạn'}</h3>
                        <div className="v2-staffing-assignment-list">
                            {data.applications.map((application) => <article key={application.id}>
                                <h4><PersonProfileLink userId={application.userId}>{application.displayName}</PersonProfileLink></h4>
                                <p>{recruitment.positions.find((position) => position.id === application.positionId)?.actionName || 'Vị trí đã lưu'} · {({ PENDING: 'Chờ duyệt', APPROVED: 'Đã duyệt', REJECTED: 'Từ chối' })[application.status]}</p>
                                {application.reason && <p>Lý do: {application.reason}</p>}
                                {canReview && application.canReview === true && <button type="button" className="v2-button" disabled={busy} onClick={() => { setReviewing(application); setError(''); }}>Duyệt đơn</button>}
                            </article>)}
                        </div>
                    </section>}
                </>
            )}
            {reviewing && <V2Modal title="Duyệt đơn đăng ký nhân sự" onClose={() => !busy && setReviewing(null)}>
                <form className="v2-staffing-form" onSubmit={(event) => {
                    event.preventDefault();
                    const fields = Object.fromEntries(new FormData(event.currentTarget));
                    fields.reason = fields.reason.trim();
                    if (fields.decision === 'REJECTED' && !fields.reason) {
                        setError('Nhập lý do trước khi từ chối đơn đăng ký.');
                        return;
                    }
                    mutate(`recruitment/applications/${encodeURIComponent(reviewing.id)}/review`,
                        { ...fields, expectedVersion: data.version, applicationVersion: reviewing.version },
                        fields.decision === 'APPROVED' ? 'Đã duyệt đơn và tạo phân công. Chưa cộng Xperience Point.' : 'Đã từ chối đơn.');
                }}>
                    <p>{reviewing.displayName} · {recruitment?.positions.find((position) => position.id === reviewing.positionId)?.actionName}</p>
                    <p>Máy chủ kiểm tra lại quyền duyệt, điều kiện ứng viên và số chỗ. Duyệt đơn tạo phân công; hoàn thành và XP cần quy trình riêng.</p>
                    <fieldset disabled={busy}>
                        <StaffingField label="Quyết định"><select name="decision" required><option value="APPROVED">Duyệt</option><option value="REJECTED">Từ chối</option></select></StaffingField>
                        <StaffingField label="Lý do (bắt buộc khi từ chối)"><textarea name="reason" maxLength={2000} rows={3} /></StaffingField>
                        {error && <><p role="alert">{error}</p><button type="button" className="v2-button" onClick={reload}>Tải lại dữ liệu</button></>}
                        <button className="v2-button v2-button--primary">{busy ? 'Đang lưu…' : 'Xác nhận quyết định'}</button>
                    </fieldset>
                </form>
            </V2Modal>}
            {editing && (
                <RecruitmentEditor
                    data={data}
                    busy={busy}
                    error={error}
                    onClose={() => {
                        setEditing(false);
                        setError('');
                    }}
                    onSave={(draft) => {
                        try {
                            const body = recruitmentPayload(draft, data.actions);
                            mutate(
                                'recruitment',
                                { ...body, expectedVersion: data.version },
                                'Đã lưu đợt tuyển nhân sự.',
                                recruitment ? 'PATCH' : 'POST',
                            );
                        } catch (issue) {
                            setError(issue.message);
                        }
                    }}
                />
            )}
            {assigning && (
                <V2Modal title={assigning.id ? "Đổi người phân công" : "Thêm phân công"} onClose={() => !busy && setAssigning(false)}>
                    <form
                        className="v2-staffing-form"
                        onSubmit={(event) => {
                            event.preventDefault();
                            const values = Object.fromEntries(new FormData(event.currentTarget));
                            const actionRuleId = Number(assigning.actionRuleId ?? values.actionRuleId);
                            if (
                                !candidates.some((person) => String(person.userId) === values.userId) ||
                                !data.actions.some((action) => String(action.id) === String(actionRuleId))
                            ) {
                                setError('Chọn thành viên và nhiệm vụ cần phân công.');
                                return;
                            }
                            mutate(
                                assigning.id ? `assignments/${encodeURIComponent(assigning.id)}/replace` : 'assignments',
                                {
                                    userId: Number(values.userId),
                                    actionRuleId,
                                    assignmentKind: assigning.assignmentKind ?? values.assignmentKind,
                                    expectedVersion: data.version,
                                },
                                assigning.id ? 'Đã đổi người phân công.' : 'Đã tạo phân công.',
                            );
                        }}
                    >
                        <fieldset disabled={busy}>
                            {assigning.id && <p>{assigning.displayName} · {assigning.assignmentKind === 'HOST' ? 'Host' : 'Staff'} · {assigning.actionName}</p>}
                            <StaffingField label={<> Người được phân công </>}>
                                {' '}
                                <select name="userId" required defaultValue="">
                                    <option value="" disabled>
                                        Chọn người đủ điều kiện
                                    </option>
                                    {candidates.map((person) => (
                                        <option key={person.userId} value={person.userId}>
                                            {person.displayName}
                                        </option>
                                    ))}
                                </select>{' '}
                            </StaffingField>
                            {!candidates.length && <p>Chưa có người đủ điều kiện.</p>}
                            {!assigning.id && (
                                <>
                                    <StaffingField label="Nhiệm vụ">
                                        {' '}
                                        <select name="actionRuleId" required defaultValue="">
                                            <option value="" disabled>
                                                Chọn nhiệm vụ đã duyệt
                                            </option>
                                            {data.actions.map((action) => (
                                                <option key={action.id} value={action.id}>
                                                    {action.name}
                                                </option>
                                            ))}
                                        </select>{' '}
                                    </StaffingField>
                                    <StaffingField label={<> Loại phân công </>}>
                                        {' '}
                                        <select name="assignmentKind">
                                            <option value="STAFF">Staff hỗ trợ</option>
                                            <option value="HOST">Host hoạt động</option>
                                        </select>{' '}
                                    </StaffingField>
                                </>
                            )}
                            {error && <p role="alert">{error}</p>}
                            <footer>
                                <button type="button" className="v2-button" onClick={() => setAssigning(false)}>
                                    Hủy
                                </button>
                                <button
                                    className="v2-button v2-button--primary"
                                    disabled={!candidates.length}
                                >
                                    {assigning.id ? 'Lưu thay đổi' : 'Tạo phân công'}
                                </button>
                            </footer>
                        </fieldset>
                    </form>
                </V2Modal>
            )}
            {submitting && (
                <V2Modal
                    title="Minh chứng thực hiện"
                    onClose={() => {
                        if (!busy) setSubmitting(null);
                    }}
                >
                    <form
                        className="v2-staffing-form"
                        onSubmit={(event) => {
                            event.preventDefault();
                            const form = new FormData(event.currentTarget);
                            const fields = Object.fromEntries(form);
                            fields.resourceIds = form.getAll('resourceIds');
                            const action = data.actions.find(
                                (row) => String(row.id) === String(submitting.actionRuleId),
                            );
                            if (!['ATTENDANCE', 'WORK_REVIEW'].includes(action?.verificationMethod)) {
                                setError('Nhiệm vụ này chưa có cách xác nhận hoàn thành. Hãy liên hệ ban tổ chức.');
                                return;
                            }
                            mutate(
                                `assignments/${encodeURIComponent(submitting.id)}/${action.verificationMethod === 'ATTENDANCE' ? 'attendance-claims' : 'completions'}`,
                                { ...fields, expectedVersion: data.version },
                                'Đã gửi minh chứng. Hãy chờ người phụ trách xác nhận hoàn thành.',
                            );
                        }}
                    >
                        <h3>{submitting.actionName}</h3>
                        <p>{submitting.displayName} · {submitting.assignmentKind === 'HOST' ? 'Host' : 'Staff'}</p>
                        <p>Phân công: {label(submitting.status)}. Gửi minh chứng tạo lượt chờ xác minh; chưa hoàn thành hoặc nhận XP.</p>
                        {submitting.completions?.length > 0 && <details><summary>Lượt đã gửi</summary>{submitting.completions.map((row) => <p key={row.id}>{row.occurrenceLabel} · {label(row.status)}</p>)}</details>}
                        <fieldset disabled={busy}>
                            <StaffingField label="Mã lượt thực hiện">
                                <input name="occurrenceKey" required maxLength={80} placeholder="Ví dụ: buoi-1" />
                            </StaffingField>
                            <StaffingField label="Tên lượt thực hiện">
                                <input name="occurrenceLabel" required maxLength={200} />
                            </StaffingField>
                            <StaffingField label="Minh chứng">
                                <textarea name="evidence" required maxLength={4000} rows={5} placeholder="Công việc đã làm, kết quả, đường dẫn tài nguyên để đối chiếu" />
                            </StaffingField>
                            {data.availableEvidenceResources?.length > 0 && <fieldset><legend>Đính kèm tài nguyên hoạt động (tối đa 10)</legend>
                                {data.availableEvidenceResources.map((resource) => <label className="v2-staffing-checkbox" key={resource.id}>
                                    <input type="checkbox" name="resourceIds" value={resource.id} />{resource.title}
                                </label>)}
                            </fieldset>}
                            <p>Chọn tài nguyên đã lưu của hoạt động hoặc ghi đường dẫn đối chiếu trong nội dung minh chứng.</p>
                            <p>
                                ATTENDANCE là khai báo thủ công có minh chứng, cần người có quyền xác minh độc lập;
                                không thay cho QR check-in.
                            </p>
                            {error && <p role="alert">{error}</p>}
                            <button className="v2-button v2-button--primary">Gửi xác minh</button>
                        </fieldset>
                    </form>
                </V2Modal>
            )}
        </section>
    );
}
