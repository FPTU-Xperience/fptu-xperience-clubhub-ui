import { useEffect, useId, useRef, useState } from 'react';
import { useEditorialContent } from '../../../components/v2/common/EditorialContent';
import { saveDescriptionFiles, useDescriptionDraft } from '../../../components/v2/common/description-attachments';
import { clearEditorialDraft, writeEditorialDraft } from '../../../components/v2/common/editorial-draft-storage';
import RichDescriptionField from '../../../components/v2/common/RichDescriptionField';
import { DiscoveryTagFields } from '../../../components/v2/DiscoveryTagFields';
import { ACTIVITY_TYPES, tagDraft } from '../../../services/discovery-tags';
import { Link, useLocation } from 'react-router-dom';
import { ArrowLeft, ArrowRight, CheckCircle2, Plus, Save, Send, Trash2 } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import PageState from '../../../components/v2/PageState';
import {
    ACTION_ROLES,
    ACTIVITY_SCALES,
    STAFFING_KINDS,
    actionEstimate,
    applicationEstimate,
    applicationPayload,
    applicationPermission,
    formatXp,
    newAction,
    newApplication,
    newActivityPlan,
    prepareActivityPlan,
    isAutomaticActivityPlan,
    recruitmentCapacity,
    staffingAction,
    applicationValidationIssue,
} from './activity-application-data';
import '../report-detail-page/ReportEditorPage.scss';
import './ActivityApplicationPage.scss';
import {
    validApplicationReceipt as validReceipt,
    applicationXpLabel,
} from '../../../services/activity-application-contract.js';
import WorkspacePolicyStatus from '../../../components/v2/activity-detail/WorkspacePolicyStatus';
import ApplicationVenuePicker from './ApplicationVenuePicker';
import FundingPlanFields from './FundingPlanFields';
import { applicationStatusLabels } from './application-inbox.js';
import { reportTemplateUrl } from '../report-detail-page/report-templates';
import { activitySemesterCode, isActivityApplicationSemester, workspaceSemesterForPeriod, workspaceSemesterPath } from '../club-workspace-page/workspace-semester-data';

const steps = ['Thông tin hoạt động', 'Nhân sự & điểm trải nghiệm', 'Kiểm tra & gửi duyệt'];
const visibleStage = stage => stage === 2 ? 1 : stage === 3 ? 2 : stage;
function Field({ label, value, onChange, options, multiline, ...props }) {
    const id = useId();
    return (
        <div className="v2-report-editor-field">
            <label htmlFor={id}>{label}</label>
            {options ? (
                <select id={id} {...props} value={value} onChange={(event) => onChange(event.target.value)}>
                    {options.map(([id, name, multiplier]) => (
                        <option key={id} value={id}>
                            {name}
                            {multiplier ? ` · ×${multiplier}` : ''}
                        </option>
                    ))}
                </select>
            ) : multiline ? (
                <textarea
                    id={id}
                    {...props}
                    rows={4}
                    value={value}
                    onChange={(event) => onChange(event.target.value)}
                />
            ) : (
                <input id={id} {...props} value={value} onChange={(event) => onChange(event.target.value)} />
            )}
        </div>
    );
}
const localDate = (value) =>
    value && Number.isFinite(Date.parse(value))
        ? new Intl.DateTimeFormat('sv-SE', {
              timeZone: 'Asia/Ho_Chi_Minh',
              year: 'numeric',
              month: '2-digit',
              day: '2-digit',
              hour: '2-digit',
              minute: '2-digit',
          })
              .format(new Date(value))
              .replace(' ', 'T')
        : '';

export default function ActivityApplicationPage({ api, workspace, base, semester, semesterCatalog, context, readOnly }) {
    const { clubAccess, user } = useAuth();
    const location = useLocation();
    const requestedId = new URLSearchParams(location.search).get('applicationId');
    const [formDraft, setDraft] = useState(() =>
        newActivityPlan(
            workspace?.clubId || context?.clubId || '',
            (workspace ? activitySemesterCode(semester) : '') ||
                context?.period ||
                semester?.reportPeriod ||
                semester?.invitationCode ||
                semester?.code ||
                semester?.id ||
                '',
        ),
    );
    const draft = prepareActivityPlan(formDraft);
    const [advanced, setAdvanced] = useState(false);
    const [stage, setStage] = useState(0);
    const [useCampusMap, setUseCampusMap] = useState(false);
    const [error, setError] = useState('');
    const [validationIssue, setValidationIssue] = useState(null);
    const formRef = useRef(null);
    const [busy, setBusy] = useState(false);
    const [loading, setLoading] = useState(Boolean(requestedId));
    const [receipt, setReceipt] = useState(null);
    const sessionKey = user?.id || user?.email || 'anonymous';
    const attachmentScope = `clubhub-description:${sessionKey}:application:${draft.clubId}:${draft.period}`;
    const descriptionDraft = useDescriptionDraft(`${attachmentScope}:${requestedId || 'new'}`);
    const editorial = useEditorialContent(api, 'application', receipt?.id || requestedId, sessionKey);
    const [retry, setRetry] = useState(0);
    const [loadError, setLoadError] = useState('');
    const [staffingRoster, setStaffingRoster] = useState(null);
    const [staffingError, setStaffingError] = useState('');
    const [staffingRetry, setStaffingRetry] = useState(0);
    const lock = useRef(false);
    const createKey = useRef(crypto.randomUUID());
    const submitKey = useRef(crypto.randomUUID());
    const savedPayload = useRef('');
    const pendingPayload = useRef('');
    const mounted = useRef(true);
    const access = clubAccess.find((item) => String(item.clubId) === String(draft.clubId));
    const hostName = workspace?.name || access?.clubName;
    const activityTypeLabel = ACTIVITY_TYPES.find(([type]) => type === draft.activityType)?.[1];
    const canUpdate = applicationPermission(access, 'activity.edit');
    const canEdit = requestedId ? canUpdate : applicationPermission(access, 'activity.create');
    const canSubmit = applicationPermission(access, 'activity.application.submit');
    const backTo = base ? workspaceSemesterPath(`${base}/activities`, semester) : '/v2/my-clubs';
    const applicationSemester = receipt?.period && semesterCatalog
        ? workspaceSemesterForPeriod(semesterCatalog.semesters, receipt.period) : semester;
    const semesterBlocked = semesterCatalog && !isActivityApplicationSemester(applicationSemester);
    const total = applicationEstimate(draft);
    const submitted = receipt?.status === 'SUBMITTED';
    const decided = receipt?.status === 'APPROVED' || receipt?.status === 'REJECTED';
    const resumeQuery = new URLSearchParams(location.search);
    if (receipt) resumeQuery.set('applicationId', receipt.id);
    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
        };
    }, []);
    useEffect(() => {
        if (!requestedId) return;
        let active = true;
        setLoading(true);
        setLoadError('');
        Promise.resolve()
            .then(async () => {
                if (!/^[1-9]\d*$/.test(requestedId)) throw new Error('Mã hồ sơ không hợp lệ.');
                const value = await api.getActivityApplication(requestedId);
                if (
                    !validReceipt(value) ||
                    !Object.hasOwn(applicationStatusLabels, value.status) ||
                    !Array.isArray(value.actions) ||
                    String(value.clubId) !== String(workspace?.clubId || context?.clubId)
                )
                    throw new Error('Hồ sơ không hợp lệ hoặc không thuộc CLB này.');
                const restored = {
                    ...newApplication(value.clubId, value.period),
                    ...value,
                    fundingEnabled: value.rawBudget != null,
                    staffing: value.staffing ?? [],
                    activityType: value.activityType ?? '',
                    discoveryTagDraft: value.tagSelection ? tagDraft(value.tagSelection) : undefined,
                    startTime: localDate(value.startTimeUtc),
                    endTime: localDate(value.endTimeUtc),
                    actions: value.actions.map((action) => newAction(action)),
                    recruitment: value.recruitment
                        ? {
                              ...value.recruitment,
                              enabled: true,
                              actionIds: value.recruitment.positions.map((position) => position.actionClientId),
                          }
                        : { enabled: false, visibility: 'PUBLIC', eligibility: 'SCHOOL_STUDENTS', actionIds: [] },
                };
                if (active) {
                    const automaticFunding = isAutomaticActivityPlan(restored);
                    setDraft({ ...restored, automaticFunding });
                    setAdvanced(!automaticFunding);
                    setUseCampusMap(Boolean(restored.venueIds?.length));
                    setReceipt(value);
                    savedPayload.current = JSON.stringify(applicationPayload(restored));
                }
            })
            .catch((issue) => {
                if (active) setLoadError(issue.message || 'Không thể tải hồ sơ.');
            })
            .finally(() => {
                if (active) setLoading(false);
            });
        return () => {
            active = false;
        };
    }, [api, requestedId, workspace?.clubId, context?.clubId, retry]);
    useEffect(() => {
        if (!canEdit || readOnly || semesterBlocked || submitted || decided || stage !== 1) return;
        let active = true;
        setStaffingRoster(null);
        setStaffingError('');
        api.request(`/api/activity-applications/staffing-candidates?clubId=${encodeURIComponent(draft.clubId)}`)
            .then((value) => {
                if (!Array.isArray(value?.items)) throw new Error('Danh sách thành viên không hợp lệ.');
                if (active) setStaffingRoster(value.items);
            })
            .catch((issue) => {
                if (active) setStaffingError(issue.message || 'Không tải được danh sách thành viên.');
            });
        return () => { active = false; };
    }, [api, canEdit, draft.clubId, readOnly, semesterBlocked, stage, staffingRetry, submitted, decided]);
    useEffect(() => {
        if (!validationIssue) return;
        const panel = formRef.current?.querySelector(`[data-step="${validationIssue.stage}"]`);
        const field = validationIssue.field
            ? panel?.querySelector(`[name="${validationIssue.field}"]`)
            : panel?.querySelector('input:not(:disabled), select:not(:disabled), textarea:not(:disabled)');
        field?.setAttribute('aria-invalid', 'true');
        field?.setAttribute('aria-describedby', 'activity-application-error');
        field?.focus();
        field?.scrollIntoView({ block: 'center' });
        return () => {
            field?.removeAttribute('aria-invalid');
            field?.removeAttribute('aria-describedby');
        };
    }, [validationIssue]);
    const navigateStep = (next) => {
        if (next > stage) {
            const issue = applicationValidationIssue(draft, next === 2 ? 2 : 0, Date.now(), true, staffingRoster ?? [], semester);
            if (issue) {
                setError(issue.message);
                setValidationIssue(issue);
                setStage(visibleStage(issue.stage));
                return;
            }
        }
        setError('');
        setValidationIssue(null);
        setStage(next);
    };
    const change = (key, value) => {
        setDraft((current) => ({ ...current, [key]: value }));
        setError('');
        setValidationIssue(null);
    };
    const changeAction = (id, key, value) =>
        setDraft((current) => ({
            ...current,
            actions: current.actions.map((action) => (action.clientId === id ? { ...action, [key]: value } : action)),
        }));
    const changeRecruitment = (key, value) => change('recruitment', { ...draft.recruitment, [key]: value });
    const addStaffing = (assignmentKind, value) => {
        if (!value) return;
        const member = staffingRoster?.find((row) => row.userId === Number(value) && row.assignmentKind === assignmentKind);
        if (!member) return;
        change('staffing', [...draft.staffing, { ...member, actionClientId: staffingAction(draft.actions, assignmentKind) }]);
    };
    const changeVenues = (venueIds, names) => {
        setDraft((current) => ({ ...current, venueIds, location: names }));
        setError('');
        setValidationIssue(null);
    };
    const save = async (submit) => {
        if (lock.current || !descriptionDraft.ready || readOnly || semesterBlocked || !canEdit || submitted || decided || (submit && !canSubmit)) return;
        // A draft can be saved before choosing the funding tier. The server
        // accepts either a complete funded plan or no funding fields at all.
        const savingDetailsOnly = !submit && draft.automaticFunding && draft.fundingEnabled
            && !draft.fundingAttributes?.tier && receipt?.rawBudget == null;
        const content = savingDetailsOnly ? { ...draft, fundingEnabled: false } : draft;
        const validation = applicationValidationIssue(content, 3, Date.now(), submit, staffingRoster ?? [], semester, !submit);
        if (validation) {
            setError(validation.message);
            setValidationIssue(validation);
            setStage(visibleStage(validation.stage));
            return;
        }
        lock.current = true;
        setBusy(true);
        setError('');
        let persistedId = receipt?.id;
        let savingAttachments = false;
        try {
            const payload = applicationPayload(content);
            const serialized = JSON.stringify(payload);
            if (receipt && savedPayload.current !== serialized && !canUpdate)
                throw new Error('Bạn không có quyền chỉnh sửa hồ sơ hoạt động đã lưu.');
            if (receipt && pendingPayload.current && pendingPayload.current !== serialized)
                createKey.current = crypto.randomUUID();
            pendingPayload.current = serialized;
            let value = receipt;
            if (!receipt || savedPayload.current !== serialized) {
                value = receipt
                    ? await api.updateActivityApplication(
                          receipt.id,
                          { ...payload, expectedVersion: receipt.version },
                          createKey.current,
                      )
                    : await api.createActivityApplication(payload, createKey.current);
                if (!validReceipt(value) || !['DRAFT', 'REVISION_REQUESTED'].includes(value.status))
                    throw new Error(
                        'Không tải được hồ sơ và dự toán Xperience Point. Vui lòng thử lại.',
                    );
                if (!mounted.current) return;
                setReceipt(value);
                persistedId = value.id;
                savedPayload.current = serialized;
                createKey.current = crypto.randomUUID();
                submitKey.current = crypto.randomUUID();
            }
            savingAttachments = true;
            const persistedDraftKey = `${attachmentScope}:${value.id}`;
            if (persistedDraftKey !== descriptionDraft.key && descriptionDraft.pending.length) {
                await writeEditorialDraft(persistedDraftKey, '', draft.description, descriptionDraft.pending)
                    .catch(() => {});
            }
            const savedFiles = await saveDescriptionFiles(api, 'application', value.id, draft.description, descriptionDraft.pending);
            if (savedFiles && mounted.current) editorial.refresh();
            await descriptionDraft.finish();
            if (persistedDraftKey !== descriptionDraft.key) await clearEditorialDraft(persistedDraftKey).catch(() => {});
            savingAttachments = false;
            if (submit) {
                const submittedId = value.id;
                value = await api.submitActivityApplication(
                    value.id,
                    { expectedVersion: value.version },
                    submitKey.current,
                );
                if (!validReceipt(value) || value.id !== submittedId || value.status !== 'SUBMITTED')
                    throw new Error('Server chưa xác nhận hồ sơ đã gửi CTSV.');
                if (mounted.current) setReceipt(value);
            }
        } catch (issue) {
            if (mounted.current && ['STAFFING_REQUIRED', 'INVALID_STAFFING', 'STAFFING_MEMBER_INELIGIBLE'].includes(issue.code)) {
                setStage(1);
            }
            if (mounted.current)
                setError(
                    savingAttachments && persistedId
                        ? `Đã lưu hồ sơ #${persistedId}. Chưa lưu được tệp đính kèm, vui lòng thử lại. ${issue.message || ''}`
                        : [404, 405, 501].includes(issue.status)
                        ? persistedId
                            ? `Hồ sơ #${persistedId} đã lưu nhưng chưa gửi được CTSV. Vui lòng thử lại.`
                            : 'Chưa thể lưu hoặc gửi hồ sơ. Bạn có thể xuất hồ sơ để giữ lại nội dung.'
                        : issue.message || 'Không thể lưu hồ sơ. Vui lòng thử lại.',
                );
        } finally {
            lock.current = false;
            if (mounted.current) setBusy(false);
        }
    };
    const exportDraft = () => {
        const content = JSON.stringify({ schemaVersion: 1, state: 'LOCAL_DRAFT', draft, estimate: total }, null, 2);
        const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }));
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = 'ho-so-hoat-dong.json';
        anchor.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    };
    if (readOnly || !canEdit || (workspace && context && String(workspace.clubId) !== String(context.clubId)))
        return <PageState status="forbidden" />;
    if (semesterCatalog?.loading) return <PageState status="loading" title="Đang tải học kỳ…" />;
    if (semesterBlocked) {
        const currentSemester = semesterCatalog.semesters.find(isActivityApplicationSemester);
        const archived = applicationSemester?.isCurrent === false;
        return (
            <div className="v2-report-editor v2-activity-application">
                <Link className="v2-text-link v2-report-editor-back" to={backTo}>
                    <ArrowLeft size={16} /> Về hoạt động CLB
                </Link>
                <PageState status="empty"
                    title={archived ? `${applicationSemester.label} là học kỳ lưu trữ` : 'Học kỳ chưa sẵn sàng cho hồ sơ hoạt động'}
                    description={semesterCatalog.error || (archived
                        ? 'Chỉ học kỳ đang hoạt động mới tiếp nhận hồ sơ mới hoặc cập nhật.'
                        : 'Cần một học kỳ đang hoạt động có ngày bắt đầu và kết thúc.')}
                />
                {!requestedId && currentSemester && (
                    <Link className="v2-button v2-button--primary"
                        to={reportTemplateUrl('create-activity', workspace.clubId, currentSemester, null, `${base}/reports`)}>
                        Tạo hoạt động · {currentSemester.label}
                    </Link>
                )}
            </div>
        );
    }
    if (loading) return <PageState status="loading" />;
    if (loadError) return <PageState status="error" description={loadError} onRetry={() => setRetry((n) => n + 1)} />;
    return (
        <div className="v2-report-editor v2-activity-application">
            <Link className="v2-text-link v2-report-editor-back" to={backTo}>
                <ArrowLeft size={16} /> Về hoạt động CLB
            </Link>
            <header className="v2-report-editor-heading">
                <div>
                    <span className="v2-report-editor-eyebrow">HỒ SƠ ĐỀ XUẤT HOẠT ĐỘNG</span>
                    <h1>{receipt?.title || 'Tạo hoạt động'}</h1>
                    <p>
                        {workspace?.name || access?.clubName} · Duyệt kế hoạch và ngân sách Xperience Point trước khi
                        triển khai
                    </p>
                </div>
                <span className="v2-application-badge">{applicationStatusLabels[receipt?.status || 'DRAFT']}</span>
            </header>
            {receipt?.status === 'REVISION_REQUESTED' && (
                <section className="v2-report-editor-card" role="status">
                    <h2>CTSV yêu cầu bổ sung</h2>
                    <p>{receipt.reviewReason || 'Xem ý kiến trong lịch sử hồ sơ trước khi cập nhật.'}</p>
                    <p>Sửa nội dung trên hồ sơ #{receipt.id} rồi gửi duyệt lại.</p>
                </section>
            )}
            <div className="v2-application-approval-path" aria-label="Hai bước duyệt">
                <span>
                    <strong>1. CTSV duyệt kế hoạch</strong>Thông tin, nhân sự và quỹ điểm
                </span>
                <ArrowRight size={18} />
                <span>
                    <strong>Triển khai hoạt động</strong>Ghi nhận lượt tham gia và phần việc
                </span>
                <ArrowRight size={18} />
                <span>
                    <strong>2. CTSV duyệt tổng kết</strong>Sau đó mới ghi nhận Xperience Point chính thức
                </span>
            </div>
            {decided ? (
                <section className="v2-report-editor-card" role="status">
                    <h2>Hồ sơ #{receipt.id} · {applicationStatusLabels[receipt.status]}</h2>
                    {receipt.status === 'REJECTED' && receipt.reviewReason && <p>{receipt.reviewReason}</p>}
                    {receipt.status === 'APPROVED' && Number.isSafeInteger(receipt.activityId) && receipt.activityId > 0 && (
                        <Link className="v2-button" to={base ? `${base}/activities/${receipt.activityId}` : `/activities/${receipt.activityId}`}>
                            Mở hoạt động
                        </Link>
                    )}
                </section>
            ) : submitted ? (
                <section className="v2-report-editor-card" role="status">
                    <CheckCircle2 size={32} />
                    <h2>Đã gửi hồ sơ #{receipt.id}</h2>
                    <p>
                        Xperience Point theo server: <strong>{applicationXpLabel(receipt)}</strong>. Hoạt động và tuyển
                        nhân sự chỉ được triển khai sau khi CTSV duyệt kế hoạch.
                    </p>
                    {receipt.venueIds?.length > 0 && <p><strong>Phòng đề xuất</strong> · {receipt.location}</p>}
                    <p>
                        Khi hoạt động kết thúc, báo cáo được sinh từ dữ liệu thực hiện; CTSV duyệt lần hai trước khi cấp
                        điểm.
                    </p>
                    <Link to={backTo} className="v2-button">
                        Về hoạt động CLB
                    </Link>
                </section>
            ) : (
                <form
                    ref={formRef}
                    noValidate
                    onSubmit={(event) => {
                        event.preventDefault();
                        if (stage < 2) navigateStep(stage + 1);
                        else save(true);
                    }}
                >
                    <nav className="v2-report-editor-steps" aria-label="Các bước tạo hoạt động">
                        {steps.map((label, index) => (
                            <button
                                type="button"
                                disabled={busy}
                                key={label}
                                aria-current={stage === index ? 'step' : undefined}
                                onClick={() => navigateStep(index)}
                            >
                                <span>{index + 1}</span>
                                {label}
                            </button>
                        ))}
                    </nav>
                    {error && (
                        <p id="activity-application-error" className="v2-report-editor-error" role="alert">
                            {error}
                        </p>
                    )}
                    {receipt && (
                        <p className="v2-report-editor-notice" role="status">
                            Hồ sơ #{receipt.id} đã lưu. {draft.fundingEnabled && receipt.rawBudget == null ? 'Chưa lưu dự toán. Chọn mức công sức và hoàn tất kế hoạch trước khi gửi duyệt.' : 'Dự toán Xperience Point:'}{' '}
                            {applicationXpLabel(receipt)}.{' '}
                            <Link to={`${location.pathname}?${resumeQuery}`}>Mở lại bản đã lưu</Link>
                        </p>
                    )}
                    <fieldset disabled={busy || Boolean(receipt && !canUpdate)} className="v2-application-fields">
                        <WorkspacePolicyStatus api={api} clubId={draft.clubId} semesterId={draft.period} />
                        <p className="v2-report-editor-notice">
                            Điểm đề xuất chỉ để tham khảo, chưa phải Xperience Point được ghi nhận.
                        </p>
                        <section hidden={stage !== 0} data-step="0" className="v2-report-editor-card">
                            <h2>Thông tin hoạt động</h2>
                            <Field
                                label="Tên hoạt động *"
                                name="title"
                                value={draft.title}
                                maxLength={200}
                                onChange={(v) => change('title', v)}
                                placeholder="Ví dụ: Workshop thiết kế sản phẩm"
                            />
                            <div className="v2-report-editor-grid">
                                <div><strong>Học kỳ</strong><p>{semester?.name || semester?.code || draft.period}</p></div>
                                <Field
                                    label="Quy mô hoạt động"
                                    name="scale"
                                    value={draft.scale}
                                    options={ACTIVITY_SCALES}
                                    onChange={(v) => change('scale', v)}
                                />
                                <Field
                                    label="Phạm vi hiển thị"
                                    name="isInternal"
                                    value={String(draft.isInternal !== false)}
                                    options={[["true", "Nội bộ CLB"], ["false", "Công khai cùng campus"]]}
                                    onChange={(v) => change('isInternal', v === 'true')}
                                />
                                <Field
                                    label="Thời gian bắt đầu *"
                                    type="datetime-local"
                                    name="startTime"
                                    value={draft.startTime}
                                    onChange={(v) => change('startTime', v)}
                                />
                                <Field
                                    label="Thời gian kết thúc *"
                                    type="datetime-local"
                                    name="endTime"
                                    value={draft.endTime}
                                    onChange={(v) => change('endTime', v)}
                                />
                            </div>
                            <p className="v2-report-editor-hint">Thời gian theo giờ Việt Nam (UTC+7).</p>
                            <Field label="Loại hoạt động *" name="activityType" value={draft.activityType}
                                options={[[ '', 'Chọn loại hoạt động' ], ...ACTIVITY_TYPES]} required
                                onChange={(value) => change('activityType', value)} />
                            <p className="v2-report-editor-hint">XP được ghi vào trụ cột tương ứng sau khi duyệt tổng kết.</p>
                            <DiscoveryTagFields customOnly automaticTags={[...new Set([activityTypeLabel, hostName].filter(Boolean))]}
                                draft={draft.discoveryTagDraft ?? tagDraft()}
                                onChange={(value) => change('discoveryTagDraft', value)}
                            />
                            <label className="v2-application-check v2-application-location-toggle">
                                <input type="checkbox" name={useCampusMap ? 'location' : undefined} checked={useCampusMap}
                                    onChange={(event) => {
                                        setUseCampusMap(event.target.checked);
                                        changeVenues([], '');
                                    }} />
                                Chọn phòng từ sơ đồ campus
                            </label>
                            {useCampusMap ? (
                                <ApplicationVenuePicker api={api} clubId={draft.clubId} selected={draft.venueIds ?? []}
                                    onChange={changeVenues} busy={busy || Boolean(receipt && !canUpdate)} />
                            ) : (
                                <Field label="Địa điểm *" name="location" value={draft.location} maxLength={200}
                                    onChange={(v) => change('location', v)} />
                            )}
                            <Field
                                label="Mục tiêu *"
                                name="objective"
                                value={draft.objective}
                                maxLength={2000}
                                multiline
                                onChange={(v) => change('objective', v)}
                            />
                            <RichDescriptionField id="activity-application-description" name="description" label="Nội dung hoạt động *"
                                value={draft.description} maxLength={2000} required disabled={busy || Boolean(receipt && !canUpdate)}
                                draft={descriptionDraft} editorial={editorial}
                                onChange={(value) => change('description', value)} />
                        </section>
                        <section hidden={stage !== 1} data-step="1" className="v2-report-editor-card">
                            <label className="v2-application-check">
                                <input type="checkbox" checked={draft.fundingEnabled}
                                    onChange={event => setDraft(current => ({
                                        ...current,
                                        fundingEnabled: event.target.checked,
                                        automaticFunding: event.target.checked && !current.fundingEnabled ? true : current.automaticFunding,
                                    }))} />
                                Đề xuất quỹ điểm trải nghiệm cho hoạt động
                            </label>
                            <FundingPlanFields api={api} draft={draft} change={change} setDraft={setDraft} estimate={total} />
                            <div className="v2-report-editor-card-heading">
                                <h2>Vai trò và số người dự kiến</h2>
                                <button
                                    type="button"
                                    className="v2-button"
                                    onClick={() => {
                                        setAdvanced(true);
                                        change('actions', [...draft.actions, newAction()]);
                                    }}
                                >
                                    <Plus size={16} /> Thêm phần việc
                                </button>
                            </div>
                            <p className="v2-report-editor-hint">Nhập số người theo từng vai trò, không tính một người hai lần cho cùng phần việc. {draft.fundingEnabled && 'Dự toán giả định hoàn thành đầy đủ và chưa có thưởng kết quả.'}</p>
                            <button type="button" className="v2-button" onClick={() => setAdvanced(value => !value)} aria-expanded={advanced}>
                                {advanced ? 'Ẩn thiết lập chi tiết' : 'Thiết lập chi tiết'}
                            </button>
                            {draft.actions.map((action, index) => {
                                const estimate = actionEstimate(action, draft.scale);
                                return (
                                    <article className="v2-application-action" key={action.clientId}>
                                        <div className="v2-report-editor-card-heading">
                                            <h3>
                                                {action.name || 'Phần việc chưa đặt tên'}
                                            </h3>
                                            <button
                                                type="button"
                                                className="v2-button"
                                                disabled={draft.actions.length === 1 || (draft.automaticFunding && ['Organizer', 'Leader'].includes(action.contributionRole) && draft.actions.filter(item => item.contributionRole === action.contributionRole).length === 1)}
                                                aria-label={`Xóa action ${index + 1}`}
                                                onClick={() => {
                                                    setDraft(current => ({
                                                        ...current,
                                                        actions: current.actions.filter(item => item.clientId !== action.clientId),
                                                        staffing: current.staffing.filter(item => item.actionClientId !== action.clientId),
                                                        recruitment: { ...current.recruitment, actionIds: current.recruitment.actionIds.filter(id => id !== action.clientId) },
                                                    }));
                                                }}
                                            >
                                                <Trash2 size={15} /> Xóa
                                            </button>
                                        </div>
                                        <div className="v2-report-editor-grid">
                                            {(advanced || !action.name) && <Field
                                                label="Tên phần việc"
                                                value={action.name}
                                                maxLength={120}
                                                onChange={(v) => changeAction(action.clientId, 'name', v)}
                                            />}
                                            {!draft.automaticFunding && draft.fundingEnabled && <Field
                                                label={`Điểm nền action ${index + 1}`}
                                                type="number"
                                                min="0.0001"
                                                step="0.0001"
                                                value={action.basePoints}
                                                onChange={(v) => changeAction(action.clientId, 'basePoints', v)}
                                            />}
                                            {(advanced || !draft.automaticFunding) && <Field
                                                label={`Vai trò action ${index + 1}`}
                                                value={action.contributionRole}
                                                options={ACTION_ROLES}
                                                onChange={(v) => changeAction(action.clientId, 'contributionRole', v)}
                                            />}
                                            {!draft.automaticFunding && <Field
                                                label={`Quy mô action ${index + 1}`}
                                                value={action.scaleSource === 'ACTIVITY' ? 'ACTIVITY' : action.scale}
                                                options={[['ACTIVITY', 'Kế thừa quy mô hoạt động'], ...ACTIVITY_SCALES]}
                                                onChange={(v) => {
                                                    changeAction(
                                                        action.clientId,
                                                        'scaleSource',
                                                        v === 'ACTIVITY' ? 'ACTIVITY' : 'OVERRIDE',
                                                    );
                                                    if (v !== 'ACTIVITY') changeAction(action.clientId, 'scale', v);
                                                }}
                                            />}
                                            {[
                                                ['expectedPeople', 'Số người dự kiến'],
                                                ['expectedOccurrencesPerPerson', 'Số lượt/người dự kiến'],
                                                ['maxAwardsPerPerson', 'Tối đa lượt được cấp/người'],
                                                ['maxAwardCount', 'Tối đa lượt cấp toàn action'],
                                            ].filter(([key]) => key === 'expectedPeople' || !draft.automaticFunding || (advanced && key === 'expectedOccurrencesPerPerson')).map(([key, label]) => (
                                                <Field
                                                    key={key}
                                                    label={label}
                                                    type="number"
                                                    min="1"
                                                    step="1"
                                                    value={action[key]}
                                                    onChange={(v) => changeAction(action.clientId, key, v)}
                                                />
                                            ))}
                                            {(advanced || !draft.automaticFunding) && <Field
                                                label="Cách xác minh phần việc"
                                                value={action.verificationMethod}
                                                options={[
                                                    ['ATTENDANCE', 'Điểm danh / check-in'],
                                                    ['WORK_REVIEW', 'Nghiệm thu phần việc'],
                                                ]}
                                                onChange={(v) => changeAction(action.clientId, 'verificationMethod', v)}
                                            />}
                                        </div>
                                        {draft.fundingEnabled && (!draft.automaticFunding || draft.fundingAttributes?.tier) && <p className="v2-application-action-total">
                                            {formatXp(estimate.perOccurrence)} Xperience Point/lượt ×{' '}
                                            {action.expectedPeople || 0} người ×{' '}
                                            {action.expectedOccurrencesPerPerson || 0} lượt ={' '}
                                            <strong>{formatXp(estimate.rawXp)} điểm thô dự kiến</strong>
                                        </p>}
                                        <small>
                                            Chỉ đề nghị cấp khi hoàn thành và có xác minh; chờ CTSV duyệt báo cáo kết
                                            thúc.
                                        </small>
                                    </article>
                                );
                            })}
                            <label className="v2-application-check">
                                <input
                                    type="checkbox"
                                    checked={draft.independentActionsConfirmed}
                                    onChange={(event) => change('independentActionsConfirmed', event.target.checked)}
                                />
                                <span>
                                    Tôi xác nhận các phần việc độc lập. Chủ trì / hỗ trợ không tính lại
                                    phần tham dự đã bao gồm trong điểm nền.
                                </span>
                            </label>
                        </section>
                        <section hidden={stage !== 1} data-step="2" className="v2-report-editor-card">
                            <h2>Phân công thành viên CLB</h2>
                            {staffingError && <p role="alert">{staffingError} <button type="button" onClick={() => setStaffingRetry((value) => value + 1)}>Thử lại</button></p>}
                            {!staffingRoster && !staffingError && <p role="status">Đang tải danh sách thành viên…</p>}
                            {STAFFING_KINDS.map(([kind, label, memberRole]) => (
                                <div key={kind}>
                                    <Field
                                        label={`${label} · ${memberRole} *`}
                                        name={`staffing-${kind}`}
                                        value=""
                                        disabled={!staffingRoster}
                                        onChange={(value) => addStaffing(kind, value)}
                                        options={[
                                            ['', 'Chọn thành viên'],
                                            ...(staffingRoster ?? [])
                                                .filter((row) => row.assignmentKind === kind && !draft.staffing.some((item) => item.userId === row.userId))
                                                .map((row) => [row.userId, row.displayName]),
                                        ]}
                                    />
                                    {draft.staffing.filter((row) => row.assignmentKind === kind).map((row) => (
                                        <div key={row.userId}>
                                            <Field
                                                label={`Phần việc của ${row.displayName || staffingRoster?.find((member) => member.userId === row.userId)?.displayName || `thành viên #${row.userId}`}`}
                                                name={`staffing-action-${kind}`}
                                                value={row.actionClientId}
                                                onChange={(value) => change('staffing', draft.staffing.map((item) =>
                                                    item.userId === row.userId ? { ...item, actionClientId: value } : item))}
                                                options={[[ '', 'Chọn phần việc' ], ...draft.actions.map((item) => [item.clientId, item.name])]}
                                            />
                                            <button type="button" className="v2-button" onClick={() => change('staffing', draft.staffing.filter((item) => item.userId !== row.userId))}>
                                                Bỏ phân công {row.displayName || `#${row.userId}`}
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            ))}
                            <h2>Tuyển bổ sung (tùy chọn)</h2>
                            <label className="v2-application-check">
                                <input
                                    type="checkbox"
                                    checked={draft.recruitment.enabled}
                                    onChange={(event) => changeRecruitment('enabled', event.target.checked)}
                                />
                                <span>Chuẩn bị nhiệm vụ tuyển nhân sự</span>
                            </label>
                            <p>
                                Một nhiệm vụ dùng chung tại “Nhiệm vụ & đóng góp” và tab “Tuyển dụng” của hoạt động. Chỉ
                                mở sau khi kế hoạch được duyệt.
                            </p>
                            {draft.recruitment.enabled && (
                                <>
                                    <div className="v2-report-editor-grid">
                                        <Field
                                            label="Hiển thị nhiệm vụ"
                                            value={draft.recruitment.visibility}
                                            options={[
                                                ['PUBLIC', 'Công khai'],
                                                ['PRIVATE', 'Riêng tư trong CLB'],
                                            ]}
                                            onChange={(v) =>
                                                change('recruitment', {
                                                    ...draft.recruitment,
                                                    visibility: v,
                                                    eligibility:
                                                        v === 'PRIVATE'
                                                            ? 'CLUB_MEMBERS'
                                                            : draft.recruitment.eligibility,
                                                })
                                            }
                                        />
                                        <Field
                                            label="Đối tượng được tham gia"
                                            value={draft.recruitment.eligibility}
                                            options={
                                                draft.recruitment.visibility === 'PRIVATE'
                                                    ? [['CLUB_MEMBERS', 'Thành viên CLB']]
                                                    : [
                                                          ['SCHOOL_STUDENTS', 'Sinh viên trường'],
                                                          ['CLUB_MEMBERS', 'Thành viên CLB'],
                                                      ]
                                            }
                                            onChange={(v) => changeRecruitment('eligibility', v)}
                                        />
                                    </div>
                                    <h3>Phần việc cần tuyển thêm</h3>
                                    {draft.actions.map((action) => (
                                        <label className="v2-application-check" key={action.clientId}>
                                            <input
                                                type="checkbox"
                                                checked={draft.recruitment.actionIds.includes(action.clientId)}
                                                onChange={(event) =>
                                                    changeRecruitment(
                                                        'actionIds',
                                                        event.target.checked
                                                            ? [...draft.recruitment.actionIds, action.clientId]
                                                            : draft.recruitment.actionIds.filter(
                                                                  (id) => id !== action.clientId,
                                                              ),
                                                    )
                                                }
                                            />
                                            <span>
                                                {action.name || 'Action chưa có tên'} · {Math.max(0, recruitmentCapacity(draft, action))} vị trí còn trống
                                            </span>
                                        </label>
                                    ))}
                                </>
                            )}
                            <p className="v2-report-editor-hint">
                                Tham gia vị trí tạo phân công staff, chưa được tính là hoàn thành và chưa nhận Xperience
                                Point. Vai trò hoạt động không cấp quyền quản trị CLB.
                            </p>
                        </section>
                        <section hidden={stage !== 2} data-step="3" className="v2-report-editor-card">
                            <h2>Kiểm tra hồ sơ trước khi gửi</h2>
                            <dl className="v2-report-editor-summary">
                                <div>
                                    <dt>Hoạt động</dt>
                                    <dd>{draft.title || 'Chưa nhập'}</dd>
                                </div>
                                <div>
                                    <dt>Kỳ / quy mô</dt>
                                    <dd>
                                        {draft.period || 'Chưa nhập'} ·{' '}
                                        {ACTIVITY_SCALES.find(([id]) => id === draft.scale)?.[1]}
                                    </dd>
                                </div>
                                <div>
                                    <dt>Loại hoạt động · Trụ cột XP</dt>
                                    <dd>{activityTypeLabel || 'Chưa chọn'}</dd>
                                </div>
                                <div>
                                    <dt>Quỹ điểm đề xuất</dt>
                                    <dd>{draft.fundingEnabled ? `${formatXp(draft.rawBudget)} điểm thô · ${draft.fundingAttributes?.tier}` : 'Không đề xuất quỹ điểm'}</dd>
                                </div>
                                <div>
                                    <dt>{draft.venueIds?.length ? 'Phòng đề xuất' : 'Địa điểm'}</dt>
                                    <dd>{draft.location || 'Chưa nhập'}</dd>
                                </div>
                                <div>
                                    <dt>Phân công nội bộ</dt>
                                    <dd>{draft.staffing.map((row) => {
                                        const name = row.displayName || staffingRoster?.find((member) => member.userId === row.userId)?.displayName;
                                        return `${row.assignmentKind === 'HOST' ? 'Host' : 'Staff'} · ${name || `#${row.userId}`}`;
                                    }).join(', ')}</dd>
                                </div>
                                <div>
                                    <dt>Tuyển bổ sung</dt>
                                    <dd>
                                        {draft.recruitment.enabled
                                            ? `${draft.recruitment.actionIds.length} vị trí theo action`
                                            : 'Không tạo nhiệm vụ'}
                                    </dd>
                                </div>
                            </dl>
                            <div className="v2-application-table">
                                <table>
                                    <thead>
                                        <tr>
                                            <th>Phần việc</th>
                                            <th>Xperience Point/lượt</th>
                                            <th>Người</th>
                                            <th>Lượt/người</th>
                                            <th>Dự kiến Xperience Point</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {draft.actions.map((action) => {
                                            const xp = actionEstimate(action, draft.scale);
                                            return (
                                                <tr key={action.clientId}>
                                                    <td>{action.name || 'Chưa nhập'}</td>
                                                    <td>{draft.fundingEnabled ? formatXp(xp.perOccurrence) : '—'}</td>
                                                    <td>{action.expectedPeople}</td>
                                                    <td>{action.expectedOccurrencesPerPerson}</td>
                                                    <td>{draft.fundingEnabled ? formatXp(xp.rawXp) : '—'}</td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                            <p>
                                CTSV duyệt kế hoạch{draft.fundingEnabled ? ' và quỹ điểm' : ''} trước khi hoạt động chạy. Báo cáo kết
                                thúc sẽ lấy dữ liệu thực hiện để tính Xperience Point thực tế; người lập chỉ chỉnh phần
                                thông tin.
                            </p>
                            <p className="v2-report-editor-hint">
                                {draft.fundingEnabled ? 'Quỹ điểm đề xuất được gửi cùng hồ sơ. CTSV kiểm tra quỹ và quyết định cấp điểm chính thức sau tổng kết.' : 'Hồ sơ không đề xuất quỹ điểm cho hoạt động.'}
                            </p>
                            {!draft.independentActionsConfirmed && (
                                <button className="v2-button" type="button" onClick={() => setStage(1)}>
                                    Kiểm tra và xác nhận quy tắc cộng dồn
                                </button>
                            )}
                        </section>
                    </fieldset>
                    <aside className="v2-application-total" aria-live="polite">
                        <div>
                            <span>Quỹ điểm đề xuất</span>
                            <strong>
                                {draft.fundingEnabled && draft.rawBudget !== '' && draft.rawBudget != null && Number.isFinite(Number(draft.rawBudget)) ? formatXp(draft.rawBudget) : '—'}{' '}
                                {draft.fundingEnabled && <small>điểm thô</small>}
                            </strong>
                        </div>
                        <p>
                            {draft.actions.length} phần việc · Xperience Point được duyệt và Xperience Point chính thức sẽ
                            có sau quyết định CTSV.
                        </p>
                    </aside>
                    <footer className="v2-report-editor-footer">
                        <div>
                            <button
                                type="button"
                                className="v2-button"
                                disabled={busy || stage === 0}
                                onClick={() => navigateStep(stage - 1)}
                            >
                                <ArrowLeft size={16} /> Quay lại
                            </button>
                            {stage < 2 && (
                                <button type="submit" className="v2-button v2-button--primary" disabled={busy || (stage === 1 && !staffingRoster)}>
                                    Tiếp tục <ArrowRight size={16} />
                                </button>
                            )}
                        </div>
                        <div>
                            <button type="button" className="v2-button" onClick={exportDraft}>
                                Xuất hồ sơ nháp
                            </button>
                            <button type="button" className="v2-button" disabled={busy} onClick={() => save(false)}>
                                <Save size={16} /> Lưu bản nháp
                            </button>
                            {stage === 2 && (
                                <button
                                    type="submit"
                                    className="v2-button v2-button--primary"
                                    disabled={busy || !canSubmit}
                                >
                                    <Send size={16} /> {busy ? 'Đang xử lý…' : 'Gửi CTSV duyệt kế hoạch'}
                                </button>
                            )}
                        </div>
                    </footer>
                </form>
            )}
        </div>
    );
}
