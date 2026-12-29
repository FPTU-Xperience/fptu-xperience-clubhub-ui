import PersonProfileLink from '../../../components/v2/PersonProfileLink';
import { createContext, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useEditorialContent } from '../../../components/v2/common/EditorialContent';
import { saveDescriptionFiles, useDescriptionDraft } from '../../../components/v2/common/description-attachments';
import { clearEditorialDraft, writeEditorialDraft } from '../../../components/v2/common/editorial-draft-storage';
import RichDescriptionField from '../../../components/v2/common/RichDescriptionField';
import { DiscoveryTagDraftSection } from '../../../components/v2/DiscoveryTagFields';
import { ACTIVITY_TYPES, tagDraft } from '../../../services/discovery-tags';
import { EFFORT_TIERS } from '../../../services/experience-tiers';
import { Link, useLocation } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Building2, CheckCircle2, DoorOpen, MapPin, Plus, RefreshCw, Save, Send, Trash2 } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import PageState from '../../../components/v2/PageState';
import {
    ACTION_ROLES,
    ACTIVITY_SCALES,
    STAFFING_KINDS,
    actionEstimate,
    applicationEstimate,
    applicationLocationName,
    applicationPayload,
    applicationPermission,
    changeContestAttendance,
    formatXp,
    newAction,
    newApplication,
    newApplicationObjective,
    prepareActivityPlan,
    isAutomaticActivityPlan,
    newFixedApplication,
    readApplicationObjectives,
    upgradeActivityDraft,
    recruitingStaff,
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
import FixedActionPlan, { FixedRecruitment } from './FixedActionPlan';
import ApplicationVenuePicker from './ApplicationVenuePicker';
import ApplicationDateTimePicker from './ApplicationDateTimePicker';
import ApplicationMapPicker from './ApplicationMapPicker';
import FundingPlanFields from './FundingPlanFields';
import { applicationResumeUrl, applicationStatusLabels } from './application-inbox.js';
import ActivityApplicationDetails from './ActivityApplicationDetails';
import { applicationDraftKey, readApplicationDraft, writeApplicationDraft } from './application-local-draft.js';
import { reportTemplateUrl } from '../report-detail-page/report-templates';
import { activitySemesterCode, isActivityApplicationSemester, workspaceSemesterForPeriod, workspaceSemesterPath } from '../club-workspace-page/workspace-semester-data';

const standardSteps = ['Nhân sự & điểm trải nghiệm', 'Kiểm tra & gửi duyệt'];
const ValidationContext = createContext(null);
const applicationErrors = {
    INVALID_ACTION: 'Kiểm tra tên hành động, XP mỗi người và số người dự kiến ở bước Hành động & dự toán XP.',
    INVALID_APPLICATION: 'Kiểm tra thông tin hoạt động và số lượng hành động trước khi gửi lại.',
    INVALID_JSON: 'Máy chủ không đọc được dữ liệu hồ sơ. Vui lòng kiểm tra phiên bản API trước khi thử lại.',
    INVALID_SCHEDULE: 'Thời gian kết thúc phải sau thời gian bắt đầu.',
    OUTSIDE_SEMESTER: 'Lịch dự kiến phải nằm trong học kỳ hiện tại.',
    APPLICATION_SCHEDULE_EXPIRED: 'Thời gian bắt đầu đã qua. Cập nhật lịch dự kiến trước khi gửi.',
    INVALID_STAFFING: 'Kiểm tra số lượng và hành động của các thành viên đã phân công.',
    INVALID_POSITION: 'Kiểm tra các hành động tuyển bổ sung và số chỗ còn trống.',
};
const fixedSteps = ['Hành động & dự toán XP', 'Phân công nhân sự', 'Kiểm tra & gửi duyệt'];
const bookingStatus = {
    PENDING: 'Chờ CTSV xác nhận', CONFIRMED: 'Đã xác nhận', UNAVAILABLE: 'Không bố trí được phòng',
    CANCELLED: 'Đã hủy', SESSION_CHANGED: 'Lịch đã thay đổi', EXPIRED: 'Đã hết hạn',
};
function Field({ label, value, onChange, options, multiline, ...props }) {
    const id = useId();
    const issue = useContext(ValidationContext);
    const fieldError = props.name && issue?.field === props.name ? issue.message : null;
    const errorId = `${id}-error`;
    const invalid = fieldError ? { 'aria-invalid': true, 'aria-describedby': errorId } : {};
    return (
        <div className="v2-report-editor-field">
            <label htmlFor={id}>{label}</label>
            {options ? (
                <select id={id} {...props} {...invalid} value={value} onChange={(event) => onChange(event.target.value)}>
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
                    {...invalid}
                    rows={4}
                    value={value}
                    onChange={(event) => onChange(event.target.value)}
                />
            ) : props.type === 'datetime-local' ? (
                <ApplicationDateTimePicker id={id} name={props.name} label={label} value={value}
                    onChange={onChange} invalid={Boolean(fieldError)} describedBy={fieldError ? `${id}-error` : undefined} />
            ) : (
                <input id={id} {...props} {...invalid} value={value} onChange={(event) => onChange(event.target.value)} />
            )}
            {fieldError && <small id={errorId} className="v2-application-field-error" data-field-error role="alert">{fieldError}</small>}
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
        newFixedApplication(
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
    const draft = useMemo(() => prepareActivityPlan(formDraft), [formDraft]);
    const isContest = draft.isContest === true;
    const onlineContest = isContest && draft.contestRequiresAttendance === false;
    const eventNoun = isContest ? 'cuộc thi' : 'hoạt động';
    const infoTitle = `Thông tin ${eventNoun}`;
    const objectives = draft.fixedActionXp ? readApplicationObjectives(draft) : [];
    const steps = [infoTitle, ...(draft.fixedActionXp ? fixedSteps : standardSteps)];
    const staffingStage = draft.fixedActionXp ? 2 : 1;
    const reviewStage = steps.length - 1;
    const visibleStage = (validationStage) => !draft.fixedActionXp && validationStage >= 2 ? validationStage - 1 : validationStage;
    const showsXp = !draft.withoutXp && (draft.fixedActionXp || draft.fundingEnabled);
    const [advanced, setAdvanced] = useState(false);
    const [stage, setStage] = useState(0);
    const [useCampusMap, setUseCampusMap] = useState(false);
    const [error, setError] = useState('');
    const [draftMessage, setDraftMessage] = useState('');
    const [toast, setToast] = useState('');
    const [staffingSearch, setStaffingSearch] = useState({});
    const [validationIssue, setValidationIssue] = useState(null);
    const formRef = useRef(null);
    const [busy, setBusy] = useState(false);
    const [loading, setLoading] = useState(Boolean(requestedId));
    const [receipt, setReceipt] = useState(null);
    const [submissionNotice, setSubmissionNotice] = useState(null);
    const [bookingRefreshing, setBookingRefreshing] = useState(false);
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
    const savedDraft = useRef(formDraft);
    const sourceVersion = useRef(null);
    const pendingPayload = useRef('');
    const mounted = useRef(true);
    const access = clubAccess.find((item) => String(item.clubId) === String(draft.clubId));
    const hostName = workspace?.name || access?.clubName;
    const activityTypeLabel = ACTIVITY_TYPES.find(([type]) => type === draft.activityType)?.[1];
    const canUpdate = applicationPermission(access, 'activity.edit');
    const canEdit = requestedId ? canUpdate : applicationPermission(access, 'activity.create');
    const canSubmit = applicationPermission(access, 'activity.application.submit');
    const backTo = base ? workspaceSemesterPath(`${base}/activities?view=applications`, semester) : '/v2/my-clubs';
    const applicationSemester = receipt?.period && semesterCatalog
        ? workspaceSemesterForPeriod(semesterCatalog.semesters, receipt.period) : semester;
    const semesterBlocked = semesterCatalog && !isActivityApplicationSemester(applicationSemester);
    const total = applicationEstimate(draft);
    const effortLabel = EFFORT_TIERS.find(([id]) => id === draft.fundingAttributes?.tier)?.[1];
    const requestedFunding = [`${formatXp(draft.rawBudget)} điểm thô`, effortLabel].filter(Boolean).join(' · ');
    const submitted = receipt?.status === 'SUBMITTED';
    const decided = receipt?.status === 'APPROVED' || receipt?.status === 'REJECTED';
    const viewDetails = submitted || decided;
    const showSubmissionNotice = submitted && submissionNotice?.id === receipt.id
        && submissionNotice.locationKey === location.key;
    const draftKey = applicationDraftKey(user?.id, draft.clubId, semester?.id, requestedId);
    const currentDraftKey = applicationDraftKey(user?.id, draft.clubId, semester?.id, receipt?.id || requestedId);
    const canKeepDraft = canEdit && !readOnly && !semesterBlocked && !semesterCatalog?.loading && !submitted && !decided;
    useEffect(() => {
        if (!toast) return;
        const timer = setTimeout(() => setToast(''), 3500);
        return () => clearTimeout(timer);
    }, [toast]);
    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
        };
    }, []);
    useEffect(() => {
        if (requestedId || !canEdit || readOnly || !draftKey) return;
        const local = readApplicationDraft(draftKey);
        if (local) {
            setDraft(upgradeActivityDraft(local.draft));
            setUseCampusMap(Boolean(local.draft.venueIds?.length));
        }
    }, [draftKey, requestedId, canEdit, readOnly]);
    useLayoutEffect(() => {
        if (!canKeepDraft || loading || loadError || formDraft === savedDraft.current || !currentDraftKey) return;
        const saved = writeApplicationDraft(currentDraftKey, { draft: formDraft, version: sourceVersion.current });
        setDraftMessage(saved ? '' : 'Không thể tự lưu trên thiết bị này. Hãy lưu bản nháp trước khi rời trang.');
    }, [canKeepDraft, currentDraftKey, formDraft, loading, loadError]);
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
                    String(value.id) !== requestedId ||
                    !Object.hasOwn(applicationStatusLabels, value.status) ||
                    !Array.isArray(value.actions) ||
                    String(value.clubId) !== String(workspace?.clubId || context?.clubId)
                )
                    throw new Error('Hồ sơ không hợp lệ hoặc không thuộc CLB này.');
                const { objectiveDetails, ...application } = value;
                const restored = {
                    ...newApplication(value.clubId, value.period),
                    ...application,
                    objectives: readApplicationObjectives({ ...application, objectiveDetails }),
                    fundingEnabled: value.rawBudget != null,
                    staffing: value.staffing ?? [],
                    activityType: value.activityType ?? '',
                    isContest: value.isContest === true,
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
                    const editable = ['DRAFT', 'REVISION_REQUESTED'].includes(value.status);
                    const local = editable ? readApplicationDraft(draftKey) : null;
                    const automaticFunding = !restored.fixedActionXp && isAutomaticActivityPlan(restored);
                    const serverDraft = { ...restored, automaticFunding };
                    const restoredDraft = local?.draft ?? (value.status === 'DRAFT' && !automaticFunding && !restored.fundingEnabled
                        ? upgradeActivityDraft(serverDraft) : serverDraft);
                    savedDraft.current = local ? serverDraft : restoredDraft;
                    sourceVersion.current = local?.version ?? value.version;
                    setDraft(restoredDraft);
                    setAdvanced(!restoredDraft.automaticFunding);
                    setUseCampusMap(Boolean(restoredDraft.venueIds?.length));
                    setReceipt(value);
                    savedPayload.current = JSON.stringify(applicationPayload(restored, { allowIncomplete: true }));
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
    }, [api, requestedId, workspace?.clubId, context?.clubId, retry, draftKey]);
    useEffect(() => {
        if (!canEdit || readOnly || semesterBlocked || submitted || decided || stage !== staffingStage) return;
        let active = true;
        setStaffingRoster(null);
        setStaffingError('');
        api.request(`/api/activity-applications/staffing-candidates?clubId=${encodeURIComponent(draft.clubId)}`)
            .then((value) => {
                if (!Array.isArray(value?.items)) throw new Error('Chưa tải được danh sách thành viên để phân công.');
                if (active) setStaffingRoster(value.items);
            })
            .catch((issue) => {
                if (active) setStaffingError(issue.message || 'Không tải được danh sách thành viên.');
            });
        return () => { active = false; };
    }, [api, canEdit, draft.clubId, readOnly, semesterBlocked, stage, staffingStage, staffingRetry, submitted, decided]);
    useEffect(() => {
        if (!validationIssue) return;
        const panel = formRef.current?.querySelector(`[data-step="${validationIssue.stage}"]`);
        const field = validationIssue.field
            ? panel?.querySelector(`[name="${validationIssue.field}"]`)
            : panel?.querySelector('input:not(:disabled), select:not(:disabled), textarea:not(:disabled)');
        const needsDescription = field && !field.hasAttribute('aria-invalid');
        const previousDescription = field?.getAttribute('aria-describedby');
        if (needsDescription) {
            field.setAttribute('aria-invalid', 'true');
            field.setAttribute('aria-describedby', [previousDescription, 'activity-application-error'].filter(Boolean).join(' '));
        }
        field?.focus();
        field?.scrollIntoView({ block: 'center' });
        return () => {
            if (needsDescription && field.getAttribute('aria-describedby')?.includes('activity-application-error')) {
                field.removeAttribute('aria-invalid');
                if (previousDescription) field.setAttribute('aria-describedby', previousDescription);
                else field.removeAttribute('aria-describedby');
            }
        };
    }, [validationIssue]);
    const validateStep = (step) => {
        const issue = applicationValidationIssue(draft, step, Date.now(), true, staffingRoster ?? [], semester);
        if (issue?.stage === 0 && issue.field !== 'location') return issue;
        if (!onlineContest && draft.fixedActionXp && !draft.venueIds?.length && !draft.mapPoint)
            return { stage: 0, field: 'location', message: useCampusMap ? 'Chọn ít nhất một phòng campus.' : 'Ghim địa điểm trên bản đồ.' };
        return issue;
    };
    const navigateStep = (next) => {
        if (next > stage) {
            const issue = validateStep(next === reviewStage ? 2 : next - 1);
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
    const updateDraft = (update) => {
        setDraft(update);
        setError('');
        setValidationIssue(null);
    };
    const change = (key, value) => updateDraft((current) => ({ ...current, [key]: value }));
    const changeObjective = (index, field, value) => updateDraft((current) => ({
        ...current,
        objectives: readApplicationObjectives(current).map((item, position) =>
            position === index ? { ...item, [field]: value } : item),
    }));
    const changeAction = (id, key, value) =>
        updateDraft((current) => ({
            ...current,
            actions: current.actions.map((action) => (action.clientId === id ? { ...action, [key]: value } : action)),
        }));
    const changeRecruitment = (key, value) => change('recruitment', { ...draft.recruitment, [key]: value });
    const addStaffing = (assignmentKind, value) => {
        if (!value) return;
        const member = staffingRoster?.find((row) => row.userId === Number(value) && row.assignmentKind === assignmentKind);
        if (!member || draft.staffing.some((row) => row.userId === member.userId)) return;
        change('staffing', [...draft.staffing, { ...member, actionClientId: staffingAction(draft.actions, assignmentKind) }]);
        setStaffingSearch((current) => ({ ...current, [assignmentKind]: '' }));
    };
    const changeVenues = (venueIds, names) => {
        setDraft((current) => ({ ...current, venueIds, location: names, mapPoint: null }));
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
        const validation = submit ? validateStep() : draft.fixedActionXp ? null
            : applicationValidationIssue(content, 3, Date.now(), false, staffingRoster ?? [], semester, true);
        if (validation) {
            setError(validation.message);
            setValidationIssue(validation);
            setStage(visibleStage(validation.stage));
            return;
        }
        lock.current = true;
        setBusy(true);
        setError('');
        setValidationIssue(null);
        const keptLocally = (!submit || formDraft !== savedDraft.current) &&
            writeApplicationDraft(currentDraftKey, { draft: formDraft, version: sourceVersion.current });
        let persistedId = receipt?.id;
        let savingAttachments = false;
        try {
            const payload = applicationPayload(content, { allowIncomplete: !submit });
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
                          { ...payload, expectedVersion: sourceVersion.current ?? receipt.version },
                          createKey.current,
                      )
                    : await api.createActivityApplication(payload, createKey.current);
                if (!validReceipt(value) || !['DRAFT', 'REVISION_REQUESTED'].includes(value.status))
                    throw new Error(
                        'Chưa xác nhận được hồ sơ và dự toán đã lưu. Hãy mở lại hồ sơ để kiểm tra trước khi thử lại.',
                    );
                if (!mounted.current) return;
                setReceipt(value);
                persistedId = value.id;
                savedPayload.current = serialized;
                savedDraft.current = formDraft;
                sourceVersion.current = value.version;
                writeApplicationDraft(currentDraftKey, null);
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
            if (!submit) {
                savedDraft.current = formDraft;
                writeApplicationDraft(currentDraftKey, null);
                setDraftMessage('');
                setToast('Đã lưu bản nháp');
            }
            if (submit) {
                const submittedId = value.id;
                const firstSubmission = value.status === 'DRAFT' && (value.revision ?? 1) === 1;
                value = await api.submitActivityApplication(
                    value.id,
                    { expectedVersion: value.version },
                    submitKey.current,
                );
                if (!validReceipt(value) || value.id !== submittedId || value.status !== 'SUBMITTED')
                    throw new Error('Chưa xác nhận được hồ sơ đã gửi cho CTSV. Hãy mở lại hồ sơ để kiểm tra trạng thái trước khi gửi lại.');
                if (mounted.current) {
                    writeApplicationDraft(currentDraftKey, null);
                    setReceipt(value);
                    if (firstSubmission) setSubmissionNotice({ id: value.id, locationKey: location.key });
                }
            }
        } catch (issue) {
            const contestJsonError = issue.code === 'INVALID_JSON' && content.isContest === true
                ? 'Máy chủ từ chối dữ liệu hồ sơ cuộc thi. Cần cập nhật API hỗ trợ khai báo cuộc thi trước khi gửi.' : '';
            if (mounted.current && !submit && keptLocally && !savingAttachments) {
                setDraftMessage(contestJsonError || (issue.status === 409
                    ? 'Hồ sơ trên hệ thống đã thay đổi. Bản chỉnh sửa vẫn được lưu trên thiết bị này.'
                    : ''));
                if (issue.status !== 409) setToast('Đã lưu bản nháp trên thiết bị này');
                return;
            }
            if (mounted.current && submit && ['STAFFING_REQUIRED', 'INVALID_STAFFING', 'STAFFING_MEMBER_INELIGIBLE'].includes(issue.code)) {
                setStage(staffingStage);
            }
            if (mounted.current)
                setError(
                    savingAttachments && persistedId
                        ? `Đã lưu hồ sơ #${persistedId}. Chưa lưu được tệp đính kèm, vui lòng thử lại. ${issue.message || ''}`
                        : [404, 405, 501].includes(issue.status)
                        ? persistedId
                            ? `Hồ sơ #${persistedId} đã lưu nhưng chưa gửi được CTSV. Vui lòng thử lại.`
                            : 'Chưa thể lưu hoặc gửi hồ sơ. Vui lòng thử lại.'
                        : contestJsonError || applicationErrors[issue.code] || issue.message || 'Không thể lưu hồ sơ. Vui lòng thử lại.',
                );
        } finally {
            lock.current = false;
            if (mounted.current) setBusy(false);
        }
    };
    if (readOnly || (!requestedId && !canEdit) || (workspace && context && String(workspace.clubId) !== String(context.clubId)))
        return <PageState status="forbidden" />;
    if (semesterCatalog?.loading) return <PageState status="loading" title="Đang tải học kỳ…" />;
    if (loading || (requestedId && !loadError && String(receipt?.id) !== requestedId)) return <PageState status="loading" />;
    if (loadError) return <PageState status="error" description={loadError} onRetry={() => setRetry((n) => n + 1)} />;
    if (!viewDetails && !canEdit) return <PageState status="forbidden" />;
    if (semesterBlocked && !viewDetails) {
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
    return (
        <div className="v2-report-editor v2-activity-application">
            <Link className="v2-text-link v2-report-editor-back" to={backTo}>
                <ArrowLeft size={16} /> Về hoạt động CLB
            </Link>
            <header className="v2-report-editor-heading">
                <div>
                    <span className="v2-report-editor-eyebrow">{`Hồ sơ đề xuất ${eventNoun}`.toLocaleUpperCase('vi-VN')}</span>
                    <h1>{receipt?.title || `Tạo ${eventNoun}`}</h1>
                    <p>
                        {workspace?.name || access?.clubName} · Duyệt kế hoạch trước khi triển khai
                    </p>
                </div>
                <span className="v2-application-badge">{applicationStatusLabels[receipt?.status || 'DRAFT']}</span>
            </header>
            {!decided && !submitted && (
                <button type="button" role="switch" className="v2-application-kind-toggle" aria-label="Cuộc thi"
                    aria-checked={isContest} disabled={busy || readOnly || !canEdit || Boolean(receipt && !canUpdate)}
                    onClick={() => updateDraft((current) => ({
                        ...(isContest && onlineContest ? changeContestAttendance(current, true) : current), isContest: !isContest,
                    }))}>
                    <span aria-hidden="true">Hoạt động</span>
                    <span aria-hidden="true">Cuộc thi</span>
                </button>
            )}
            {receipt?.status === 'REVISION_REQUESTED' && (
                <section className="v2-report-editor-card" role="status">
                    <h2>CTSV yêu cầu bổ sung</h2>
                    <p>{receipt.reviewReason || 'Xem ý kiến trong lịch sử hồ sơ trước khi cập nhật.'}</p>
                    <p>Sửa nội dung trên hồ sơ #{receipt.id} rồi gửi duyệt lại.</p>
                </section>
            )}
            <div className="v2-application-approval-path" aria-label="Hai bước duyệt">
                <span>
                    <strong>1. CTSV duyệt kế hoạch</strong>{showsXp ? 'Thông tin, nhân sự và quỹ điểm' : 'Thông tin và nhân sự'}
                </span>
                <ArrowRight size={18} />
                <span>
                    <strong>Triển khai {eventNoun}</strong>Ghi nhận lượt tham gia và hành động
                </span>
                <ArrowRight size={18} />
                <span>
                    <strong>2. CTSV duyệt tổng kết</strong>{showsXp ? 'Sau đó mới ghi nhận Xperience Point chính thức' : 'Xác nhận kết quả tổ chức'}
                </span>
            </div>
            {receipt?.booking?.request && (
                <section className="v2-application-booking" aria-label="Đặt phòng theo hồ sơ">
                    <header>
                        <span className="v2-booking-icon"><DoorOpen size={21} aria-hidden="true" /></span>
                        <div><h2>Đặt phòng theo hồ sơ</h2><p>Yêu cầu #{receipt.booking.request.id}</p></div>
                        <span className="v2-booking-status" data-status={receipt.booking.request.venueStatus} role="status">
                            {bookingStatus[receipt.booking.request.venueStatus] || 'Chưa có trạng thái'}
                        </span>
                        <button type="button" className="v2-button v2-booking-refresh" aria-label="Tải lại trạng thái đặt phòng"
                            disabled={loading || busy || bookingRefreshing} onClick={async () => {
                                setBookingRefreshing(true);
                                try {
                                    const fresh = await api.getActivityApplication(receipt.id);
                                    if (fresh?.id === receipt.id) setReceipt((current) => current?.id === fresh.id ? { ...current, booking: fresh.booking } : current);
                                } catch (issue) {
                                    setToast(issue.message || 'Không thể tải trạng thái đặt phòng.');
                                } finally {
                                    setBookingRefreshing(false);
                                }
                            }}><RefreshCw size={16} aria-hidden="true" /> {bookingRefreshing ? 'Đang tải…' : 'Tải lại'}</button>
                    </header>
                    <dl>
                        <div><dt>Phòng đề xuất</dt><dd>{receipt.location || '—'}</dd></div>
                        <div><dt>Phòng xác nhận</dt><dd>{receipt.booking.confirmedVenues?.join(', ') || '—'}</dd></div>
                    </dl>
                </section>
            )}
            {toast && <div className="v2-application-toast" role="status">{toast}</div>}
            {showSubmissionNotice ? (
                <section className="v2-report-editor-card" role="status">
                    <CheckCircle2 size={32} />
                    <h2>Đã gửi hồ sơ #{receipt.id}</h2>
                    {!receipt.withoutXp && <p>
                        Xperience Point theo server: <strong>{applicationXpLabel(receipt)}</strong>. {isContest ? 'Cuộc thi' : 'Hoạt động'} và tuyển
                        nhân sự chỉ được triển khai sau khi CTSV duyệt kế hoạch.
                    </p>}
                    {receipt.withoutXp && <p>Không chấm XP cho {eventNoun}. Chờ CTSV duyệt kế hoạch trước khi triển khai.</p>}
                    {receipt.venueIds?.length > 0 && <p><strong>Phòng đề xuất</strong> · {receipt.location}</p>}
                    {!receipt.withoutXp && <p>
                        Khi {eventNoun} kết thúc, báo cáo được sinh từ dữ liệu thực hiện; CTSV duyệt lần hai trước khi cấp
                        điểm.
                    </p>}
                    <div className="v2-report-editor-footer">
                        <div>
                            <Link className="v2-button v2-button--primary"
                                to={applicationResumeUrl(location.pathname + location.search, receipt.id, semester?.id)}
                                replace onClick={() => setSubmissionNotice(null)}>Xem hồ sơ</Link>
                            <Link to={backTo} className="v2-button">Về hoạt động CLB</Link>
                        </div>
                    </div>
                </section>
            ) : viewDetails ? (
                <ActivityApplicationDetails receipt={receipt} editorial={editorial} eventNoun={eventNoun}
                    activityTypeLabel={activityTypeLabel} base={base} />
            ) : (
                <form
                    ref={formRef}
                    noValidate
                    onSubmit={(event) => {
                        event.preventDefault();
                        if (stage < reviewStage) navigateStep(stage + 1);
                        else save(true);
                    }}
                >
                    <nav className="v2-report-editor-steps" aria-label={`Các bước tạo ${eventNoun}`}>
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
                    <ValidationContext.Provider value={validationIssue}>
                    <fieldset disabled={busy || Boolean(receipt && !canUpdate)} className="v2-application-fields">
                        <section hidden={stage !== 0} data-step="0" className="v2-report-editor-card">
                            <h2>{infoTitle}</h2>
                            <Field
                                label={`Tên ${eventNoun} *`}
                                name="title"
                                value={draft.title}
                                maxLength={200}
                                onChange={(v) => change('title', v)}
                                placeholder={isContest ? 'Ví dụ: Cuộc thi thiết kế sản phẩm' : 'Ví dụ: Workshop thiết kế sản phẩm'}
                            />
                            <Field label={`Loại ${eventNoun} *`} name="activityType" value={draft.activityType}
                                options={[[ '', `Chọn loại ${eventNoun}` ], ...ACTIVITY_TYPES]} required
                                onChange={(value) => change('activityType', value)} />
                            <Field label={`Quy mô ${eventNoun}`} name="scale" value={draft.scale}
                                options={ACTIVITY_SCALES.map(([key, label]) => [key, key === 'Club' ? 'Cấp CLB' : label])}
                                onChange={(value) => change('scale', value)} />
                            <Field label="Ai có thể xem sau khi công bố?" name="isInternal"
                                value={String(draft.isInternal !== false)}
                                options={[[ 'true', 'Chỉ thành viên CLB' ], [ 'false', 'Người dùng cùng campus' ]]}
                                onChange={(value) => change('isInternal', value === 'true')} />
                            <h3>Lịch dự kiến</h3>
                            <div className="v2-report-editor-grid">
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
                            <DiscoveryTagDraftSection automaticTags={[activityTypeLabel, hostName]}
                                draft={draft.discoveryTagDraft ?? tagDraft()}
                                onChange={(value) => change('discoveryTagDraft', value)}
                            />
                            {isContest && <label className="v2-application-check">
                                <input type="checkbox" checked={!onlineContest}
                                    onChange={(event) => {
                                        const required = event.target.checked;
                                        updateDraft((current) => changeContestAttendance(current, required));
                                    }} /> Yêu cầu điểm danh
                            </label>}
                            {onlineContest ? <p className="v2-report-editor-hint">Thí sinh nộp bài trực tuyến trong ClubHub.</p> : <fieldset className="v2-application-venue">
                                <legend>Địa điểm dự kiến <span aria-hidden="true">*</span></legend>
                                <div className="v2-application-venue-modes" role="group" aria-label="Cách khai địa điểm">
                                    {[[false, draft.fixedActionXp ? 'Ghim trên bản đồ' : 'Nhập địa điểm', MapPin], [true, 'Chọn phòng campus', Building2]].map(([campus, label, Icon]) => (
                                        <button key={label} type="button" aria-pressed={campus === useCampusMap}
                                            name={campus === useCampusMap && (campus || (draft.fixedActionXp && !draft.mapPoint)) ? 'location' : undefined}
                                            onClick={() => {
                                                if (campus === useCampusMap) return;
                                                setUseCampusMap(campus);
                                                changeVenues([], '');
                                            }}>
                                            <Icon size={18} aria-hidden="true" /> {label}
                                        </button>
                                    ))}
                                </div>
                                {validationIssue?.field === 'location' && (useCampusMap || (draft.fixedActionXp && !draft.mapPoint))
                                    && <small className="v2-application-field-error">{validationIssue.message}</small>}
                                {useCampusMap ? (
                                    <ApplicationVenuePicker api={api} clubId={draft.clubId} selected={draft.venueIds ?? []}
                                        onChange={changeVenues} busy={busy || Boolean(receipt && !canUpdate)} />
                                ) : draft.fixedActionXp ? (<>
                                    <ApplicationMapPicker point={draft.mapPoint} disabled={busy || Boolean(receipt && !canUpdate)}
                                        onSelect={(point, name) => updateDraft((current) => ({
                                            ...current,
                                            mapPoint: point,
                                            venueIds: [],
                                            location: current.mapPoint?.latitude === point.latitude && current.mapPoint?.longitude === point.longitude
                                                ? applicationLocationName(current) || name : name,
                                        }))} />
                                    {draft.mapPoint && <Field label="Tên địa điểm hoặc địa chỉ *" name="location" maxLength={200}
                                        value={applicationLocationName(draft)} onChange={(value) => change('location', value)} />}
                                </>) : (
                                    <Field label="Tên địa điểm hoặc địa chỉ" name="location" value={draft.location} maxLength={200}
                                        onChange={(value) => change('location', value)} />
                                )}
                            </fieldset>}
                            <RichDescriptionField id="activity-application-description" name="description" label={`Nội dung ${eventNoun} *`}
                                value={draft.description} maxLength={2000} required disabled={busy || Boolean(receipt && !canUpdate)}
                                draft={descriptionDraft} editorial={editorial}
                                onChange={(value) => change('description', value)} />
                            {draft.fixedActionXp ? <div className="v2-proposed-objectives">
                                <h3>Mục tiêu</h3>
                                {objectives.map(({ title, description }, index) => <div className="v2-action-plan-card"
                                    key={index} role="group" aria-label={`Mục tiêu ${index + 1}`}>
                                    <Field label="Tiêu đề" name={`objective-title-${index}`} maxLength={120}
                                        placeholder={`Mục tiêu ${index + 1}`} value={title}
                                        onChange={(value) => changeObjective(index, 'title', value)} />
                                    <Field label="Nội dung mục tiêu" name={`objective-description-${index}`}
                                        maxLength={2000} multiline value={description}
                                        onChange={(value) => changeObjective(index, 'description', value)} />
                                    <button type="button" className="v2-button" disabled={objectives.length === 1}
                                        onClick={() => change('objectives', objectives.filter((_, position) => position !== index))}>Xóa mục tiêu</button>
                                </div>)}
                                <button type="button" className="v2-button" disabled={objectives.length >= 20}
                                    onClick={() => change('objectives', [...objectives, newApplicationObjective()])}><Plus size={16} /> Thêm mục tiêu</button>
                            </div> : <Field label="Mục tiêu *" name="objective" value={draft.objective} maxLength={2000}
                                multiline onChange={(value) => change('objective', value)} />}
                        </section>
                        <section hidden={stage !== 1} data-step="1" className="v2-report-editor-card">
                            {draft.fixedActionXp ? <FixedActionPlan draft={draft} Field={Field} update={updateDraft}
                                changeAction={changeAction} /> : <>
                            <label className="v2-application-check">
                                <input type="checkbox" checked={draft.fundingEnabled}
                                    onChange={event => setDraft(current => ({
                                        ...current,
                                        fundingEnabled: event.target.checked,
                                        automaticFunding: event.target.checked && !current.fundingEnabled ? true : current.automaticFunding,
                                    }))} />
                                Đề xuất quỹ điểm trải nghiệm cho {eventNoun}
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
                                    <Plus size={16} /> Thêm hành động
                                </button>
                            </div>
                            <p className="v2-report-editor-hint">Nhập số người theo từng vai trò, không tính một người hai lần cho cùng hành động. {draft.fundingEnabled && 'Dự toán giả định hoàn thành đầy đủ và chưa có thưởng kết quả.'}</p>
                            <button type="button" className="v2-button" onClick={() => setAdvanced(value => !value)} aria-expanded={advanced}>
                                {advanced ? 'Ẩn thiết lập chi tiết' : 'Thiết lập chi tiết'}
                            </button>
                            {draft.actions.map((action, index) => {
                                const estimate = actionEstimate(action, draft.scale);
                                return (
                                    <article className="v2-application-action" key={action.clientId}>
                                        <div className="v2-report-editor-card-heading">
                                            <h3>
                                                {action.name || 'Hành động chưa đặt tên'}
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
                                                label="Tên hành động"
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
                                                label={`Quy mô hành động ${index + 1}`}
                                                value={action.scaleSource === 'ACTIVITY' ? 'ACTIVITY' : action.scale}
                                                options={[['ACTIVITY', `Kế thừa quy mô ${eventNoun}`], ...ACTIVITY_SCALES]}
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
                                                label="Cách xác minh hành động"
                                                value={action.verificationMethod}
                                                options={[
                                                    ['ATTENDANCE', 'Điểm danh / check-in'],
                                                    ['WORK_REVIEW', 'Nghiệm thu hành động'],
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
                                    Tôi xác nhận các hành động độc lập. Chủ trì / hỗ trợ không tính lại
                                    phần tham dự đã bao gồm trong điểm nền.
                                </span>
                            </label>
                            </>}
                        </section>
                        <section hidden={stage !== staffingStage} data-step="2" className="v2-report-editor-card">
                            <h2>Phân công thành viên CLB</h2>
                            {staffingError && <p role="alert">{staffingError} <button type="button" onClick={() => setStaffingRetry((value) => value + 1)}>Thử lại</button></p>}
                            {!staffingRoster && !staffingError && <p role="status">Đang tải danh sách thành viên…</p>}
                            {draft.fixedActionXp && !draft.includeStaff && <button type="button" className="v2-button" onClick={() => navigateStep(1)}>
                                Thêm Staff ở bước dự toán
                            </button>}
                            <div className={draft.fixedActionXp ? 'v2-application-staffing-grid' : undefined}>
                            {STAFFING_KINDS.filter(([kind]) => !draft.fixedActionXp || draft.includeStaff || kind !== 'STAFF').map(([kind, label, memberRole]) => {
                                const assigned = draft.staffing.filter((row) => row.assignmentKind === kind);
                                const actionId = staffingAction(draft.actions, kind);
                                const capacity = Number(draft.actions.find((action) => action.clientId === actionId)?.expectedPeople) || 0;
                                const filled = draft.fixedActionXp && capacity > 0 && assigned.length >= capacity;
                                const eligible = (staffingRoster ?? []).filter((row) => row.assignmentKind === kind);
                                const available = eligible.filter((row) => !draft.staffing.some((item) => item.userId === row.userId));
                                const search = draft.fixedActionXp ? (staffingSearch[kind] || '').trim().toLocaleLowerCase('vi') : '';
                                const choices = available.filter((row) => !search || row.displayName?.toLocaleLowerCase('vi').includes(search));
                                let status;
                                if (filled) status = `Đã đủ số lượng ${label}. Bỏ phân công hiện tại để chọn người khác.`;
                                else if (staffingRoster && eligible.length === 0) status = `CLB chưa có thành viên đủ điều kiện làm ${label}.`;
                                else if (staffingRoster && available.length === 0) status = `Các thành viên đủ điều kiện làm ${label} đều đã được phân công.`;
                                else if (staffingRoster && choices.length === 0 && search) status = 'Không tìm thấy thành viên khớp với từ khóa.';

                                return (
                                    <div key={kind} className={draft.fixedActionXp ? 'v2-action-plan-card' : undefined}>
                                        {draft.fixedActionXp && <h3>{label} · {assigned.length}/{capacity}</h3>}
                                        {draft.fixedActionXp && !filled && available.length > 0 && (
                                            <Field label="Tìm thành viên" value={staffingSearch[kind] || ''}
                                                onChange={(value) => setStaffingSearch((current) => ({ ...current, [kind]: value }))} />
                                        )}
                                        {!filled && <Field
                                            label={`${label} · ${memberRole}${kind === 'STAFF' && recruitingStaff(draft) ? ' (không bắt buộc)' : ' *'}`}
                                            name={`staffing-${kind}`}
                                            value=""
                                            disabled={choices.length === 0}
                                            onChange={(value) => addStaffing(kind, value)}
                                            options={[[ '', 'Chọn thành viên' ], ...choices.map((row) => [row.userId, row.displayName])]}
                                        />}
                                        {status && <small role="status">{status}</small>}
                                        {assigned.map((row) => (
                                            <div key={row.userId} className={draft.fixedActionXp ? 'v2-application-assignment' : undefined}>
                                                {draft.fixedActionXp ? <span><PersonProfileLink userId={row.userId}>
                                                    {row.displayName || `#${row.userId}`}
                                                </PersonProfileLink></span> : <Field
                                                    label={`Hành động của ${row.displayName || staffingRoster?.find((member) => member.userId === row.userId)?.displayName || `thành viên #${row.userId}`}`}
                                                    name={`staffing-action-${kind}`}
                                                    value={row.actionClientId}
                                                    onChange={(value) => change('staffing', draft.staffing.map((item) =>
                                                        item.userId === row.userId ? { ...item, actionClientId: value } : item))}
                                                    options={[[ '', 'Chọn hành động' ], ...draft.actions.map((item) => [item.clientId, item.name])]}
                                                />}
                                                <button type="button" className="v2-button" onClick={() => change('staffing', draft.staffing.filter((item) => item.userId !== row.userId))}>
                                                    {draft.fixedActionXp ? 'Bỏ phân công' : `Bỏ phân công ${row.displayName || `#${row.userId}`}`}
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                );
                            })}
                            </div>
                            {draft.fixedActionXp ? <FixedRecruitment draft={draft} Field={Field} update={updateDraft} /> : <>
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
                                Một nhiệm vụ dùng chung tại “Phân công và Tuyển mộ” và tab “Tuyển dụng” của {eventNoun}. Chỉ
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
                                    <h3>Hành động cần tuyển thêm</h3>
                                    {draft.actions.filter((action) => action.contributionRole !== 'Leader').map((action) => (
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
                                                {action.name || 'Hành động chưa có tên'} · {Math.max(0, recruitmentCapacity(draft, action))} vị trí còn trống
                                            </span>
                                        </label>
                                    ))}
                                </>
                            )}
                            <p className="v2-report-editor-hint">
                                Tham gia vị trí tạo phân công staff, chưa được tính là hoàn thành và chưa nhận Xperience
                                Point. Vai trò trong {eventNoun} không cấp quyền quản trị CLB.
                            </p>
                            </>}
                        </section>
                        <section hidden={stage !== reviewStage} data-step="3" className="v2-report-editor-card">
                            <h2>Kiểm tra hồ sơ trước khi gửi</h2>
                            <dl className="v2-report-editor-summary">
                                <div>
                                    <dt>{isContest ? 'Cuộc thi' : 'Hoạt động'}</dt>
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
                                    <dt>Loại {eventNoun} · Trụ cột XP</dt>
                                    <dd>{activityTypeLabel || 'Chưa chọn'}</dd>
                                </div>
                                {draft.isContest && <div><dt>Hình thức cuộc thi</dt><dd>{onlineContest ? 'Nộp bài trực tuyến' : 'Yêu cầu điểm danh'}</dd></div>}
                                <div>
                                    <dt>Quỹ điểm đề xuất</dt>
                                    <dd>{draft.withoutXp ? 'Không chấm XP' : draft.fixedActionXp ? formatXp(total.rawXp) + ' XP dự kiến' : draft.fundingEnabled ? requestedFunding : 'Không đề xuất quỹ điểm'}</dd>
                                </div>
                                <div>
                                    <dt>{!onlineContest && draft.venueIds?.length ? 'Phòng đề xuất' : 'Địa điểm'}</dt>
                                    <dd>{applicationLocationName(draft) || 'Chưa nhập'}</dd>
                                </div>
                                <div>
                                    <dt>Phân công nội bộ</dt>
                                    <dd>{draft.staffing.map((row, index) => {
                                        const name = row.displayName || staffingRoster?.find((member) => member.userId === row.userId)?.displayName;
                                        return <span key={row.userId}>
                                            {index > 0 ? ', ' : ''}{row.assignmentKind === 'HOST' ? 'Host' : 'Staff'} ·{' '}
                                            <PersonProfileLink userId={row.userId}>{name || `#${row.userId}`}</PersonProfileLink>
                                        </span>;
                                    })}</dd>
                                </div>
                                <div>
                                    <dt>Tuyển bổ sung</dt>
                                    <dd>
                                        {draft.recruitment.enabled
                                            ? `${draft.recruitment.actionIds.length} vị trí theo hành động`
                                            : 'Không tạo nhiệm vụ'}
                                    </dd>
                                </div>
                            </dl>
                            <div className="v2-application-table">
                                <table>
                                    <thead>
                                        <tr>
                                            <th>Hành động</th>
                                            {showsXp && <th>{draft.fixedActionXp ? 'XP mỗi người' : 'Xperience Point/lượt'}</th>}
                                            <th>Người</th>
                                            {!draft.fixedActionXp && <th>Lượt/người</th>}
                                            {showsXp && <th>Dự kiến Xperience Point</th>}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {draft.actions.map((action) => {
                                            const xp = actionEstimate(action, draft.scale, draft.fixedActionXp);
                                            return (
                                                <tr key={action.clientId}>
                                                    <td>{action.name || 'Chưa nhập'}</td>
                                                    {showsXp && <td>{formatXp(xp.perOccurrence)}</td>}
                                                    <td>{action.expectedPeople}</td>
                                                    {!draft.fixedActionXp && <td>{action.expectedOccurrencesPerPerson}</td>}
                                                    {showsXp && <td>{formatXp(xp.rawXp)}</td>}
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                            {showsXp && <p>
                                CTSV duyệt kế hoạch{draft.fundingEnabled ? ' và quỹ điểm' : ''} trước khi {eventNoun} bắt đầu. Báo cáo kết
                                thúc sẽ lấy dữ liệu thực hiện để tính Xperience Point thực tế; người lập chỉ chỉnh phần
                                thông tin.
                            </p>}
                            <p className="v2-report-editor-hint">{draft.withoutXp
                                ? 'Hoạt động không giữ quỹ hay cấp XP.' : draft.fixedActionXp
                                ? 'XP lúc lập hồ sơ là mức kiến nghị. CTSV quyết toán sau tổng kết và có thể giảm XP theo tỷ lệ nếu tổng kiến nghị vượt quỹ đã duyệt.'
                                : draft.fundingEnabled
                                    ? 'Quỹ điểm đề xuất được gửi cùng hồ sơ. CTSV kiểm tra quỹ và quyết định cấp điểm chính thức sau tổng kết.'
                                    : `Hồ sơ không đề xuất quỹ điểm cho ${eventNoun}.`}</p>
                            {!draft.independentActionsConfirmed && (
                                <button className="v2-button" type="button" onClick={() => setStage(1)}>
                                    Kiểm tra và xác nhận quy tắc cộng dồn
                                </button>
                            )}
                        </section>
                    </fieldset>
                    </ValidationContext.Provider>
                    {!draft.withoutXp && (!draft.fixedActionXp || stage === 1 || stage === reviewStage) && <aside className="v2-application-total" aria-live="polite">
                        <div>
                            <span>{draft.fixedActionXp ? 'Tổng XP dự kiến' : 'Quỹ điểm đề xuất'}</span>
                            <strong>
                                {draft.fixedActionXp ? formatXp(total.rawXp) : draft.fundingEnabled && draft.rawBudget !== '' && draft.rawBudget != null && Number.isFinite(Number(draft.rawBudget)) ? formatXp(draft.rawBudget) : '—'}{' '}
                                {!draft.fixedActionXp && draft.fundingEnabled && <small>điểm thô</small>}
                            </strong>
                        </div>
                        <p>
                            {draft.actions.length} hành động · Xperience Point được duyệt và Xperience Point chính thức sẽ
                            có sau quyết định CTSV.
                        </p>
                    </aside>}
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
                            {stage < reviewStage && (
                                <button type="submit" className="v2-button v2-button--primary" disabled={busy || (stage === staffingStage && !staffingRoster)}>
                                    Tiếp tục <ArrowRight size={16} />
                                </button>
                            )}
                        </div>
                        <div>
                            <button type="button" className="v2-button" disabled={busy} onClick={() => save(false)}>
                                <Save size={16} /> Lưu bản nháp
                            </button>
                            {stage === reviewStage && (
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
                    {draftMessage && <p className="v2-report-editor-hint" role="status">{draftMessage}</p>}
                </form>
            )}
        </div>
    );
}
