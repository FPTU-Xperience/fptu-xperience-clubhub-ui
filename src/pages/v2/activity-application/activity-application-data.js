import { clubCapability } from '../../../services/club-capabilities.js';
import { ACTIVITY_TYPES, tagDraft, tagSelectionPayload } from '../../../services/discovery-tags.js';
export const ACTION_ROLES = [
    ['Participant', 'Người tham gia', 1],
    ['Contributor', 'Người đóng góp', 1.6],
    ['Product', 'Tạo sản phẩm', 2.2],
    ['Organizer', 'Ban tổ chức / hỗ trợ', 3],
    ['Leader', 'Chủ trì', 4],
];
export const ACTIVITY_SCALES = [
    ['Club', 'Nội bộ CLB', 1],
    ['Campus', 'Toàn trường / cơ sở', 1.3],
    ['FptEducation', 'FPT Education', 1.6],
    ['National', 'Toàn quốc', 2.2],
    ['International', 'Quốc tế', 3],
];
// Appendix A2 / FPTU Xperience proposal, page 3.
export const EFFORT_TIERS = [
    ['T1', 'Tối đa 2 giờ', 10],
    ['T2', 'Nửa ngày', 25],
    ['T3', '8–30 giờ', 60],
    ['T4', '30–100 giờ', 150],
    ['T5', 'Dự án cả kỳ', 400],
];
export const formatXp = (value) => new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 4 }).format(value);
export const activityTimeUtc = (value) => new Date(`${value}:00+07:00`).toISOString();
export function applicationLocationName(draft) {
    if (draft.isContest && draft.contestRequiresAttendance === false) return 'Trực tuyến';
    const location = draft.location?.trim() ?? '';
    return draft.mapPoint && /^(?:Google Maps|Tọa độ) · -?\d+(?:\.\d+)?, -?\d+(?:\.\d+)?$/.test(location) ? '' : location;
}
export const newAction = (values = {}) => ({
    clientId: crypto.randomUUID(),
    name: '',
    basePoints: 50,
    contributionRole: 'Participant',
    scaleSource: 'ACTIVITY',
    scale: 'Club',
    expectedPeople: 1,
    expectedOccurrencesPerPerson: 1,
    maxAwardsPerPerson: 1,
    maxAwardCount: 1,
    verificationMethod: 'WORK_REVIEW',
    completionMode: 'FULL_ONLY',
    stackingRule: 'ADDITIVE',
    ...values,
});
export const newApplication = (clubId, period = '') => ({
    clubId,
    period,
    title: '',
    description: '',
    objective: '',
    location: '',
    activityType: '',
    isContest: false,
    venueIds: [],
    startTime: '',
    endTime: '',
    scale: 'Club',
    independentActionsConfirmed: false,
    isInternal: true,
    actions: [
        newAction({ name: 'Check-in', expectedPeople: 100, maxAwardCount: 100, verificationMethod: 'ATTENDANCE' }),
        newAction({ name: 'Staff supporting', contributionRole: 'Organizer', expectedPeople: 10, maxAwardCount: 10 }),
        newAction({ name: 'Hosting', basePoints: 75, contributionRole: 'Leader', expectedPeople: 2, maxAwardCount: 2 }),
    ],
    staffing: [],
    recruitment: { enabled: false, visibility: 'PUBLIC', eligibility: 'SCHOOL_STUDENTS', actionIds: [] },
});
export function newActivityPlan(clubId, period) {
    const draft = newApplication(clubId, period);
    return {
        ...draft,
        fundingEnabled: true,
        automaticFunding: true,
        fundingAttributes: { tier: '', pillarWeights: [] },
        actions: [
            newAction({ name: 'Tham gia hoạt động', verificationMethod: 'ATTENDANCE' }),
            newAction({ name: 'Hỗ trợ tổ chức', contributionRole: 'Organizer' }),
            newAction({ name: 'Chủ trì hoạt động', contributionRole: 'Leader' }),
        ],
    };
}
export const STAFFING_KINDS = [
    ['HOST', 'Host', 'Chủ nhiệm, Phó chủ nhiệm, Thư ký hoặc thành viên Event', 'Leader'],
    ['STAFF', 'Staff', 'thành viên thường', 'Organizer'],
];
export const newApplicationObjective = (description = '') => ({ title: '', description });

export function readApplicationObjectives({ objective, objectives, objectiveDetails }) {
    const items = objectiveDetails?.length ? objectiveDetails : objectives;
    return items?.length
        ? items.map((item) => typeof item === 'string' ? newApplicationObjective(item) : item)
        : [newApplicationObjective(objective || '')];
}

export function newFixedApplication(clubId, period) {
    return {
        ...newApplication(clubId, period), fixedActionXp: true, includeStaff: false, objectives: [newApplicationObjective()],
        independentActionsConfirmed: true,
        actions: [
            newAction({ name: 'Check-in', verificationMethod: 'ATTENDANCE', expectedPeople: 100, maxAwardCount: 100 }),
            newAction({ name: 'Chủ trì hoạt động', contributionRole: 'Leader', basePoints: 75 }),
        ],
        recruitment: { enabled: false, visibility: 'PRIVATE', eligibility: 'CLUB_MEMBERS', actionIds: [] },
    };
}

export function staffingRange(attendees, role) {
    const suggested = Math.max(1, Math.ceil((Number(attendees) || 0) / (role === 'Leader' ? 200 : 100)));
    return { suggested, min: Math.ceil(suggested * 0.5), max: Math.floor(suggested * 1.5) };
}

export const plannedParticipant = (actions) => actions.find((action) => action.verificationMethod === 'ATTENDANCE')
    ?? actions.find((action) => action.contributionRole === 'Participant');

export const actionAllowsZeroXp = (draft, action) =>
    draft.fixedActionXp === true && action.verificationMethod === 'ATTENDANCE';

export function changeContestAttendance(draft, required) {
    const participant = plannedParticipant(draft.actions);
    return { ...draft, contestRequiresAttendance: required, actions: draft.actions.map((action) => action === participant
        ? { ...action, name: required ? 'Check-in' : 'Nộp bài thi', verificationMethod: required ? 'ATTENDANCE' : 'WORK_REVIEW' }
        : action) };
}

export const isCustomFixedAction = (action) =>
    action.verificationMethod !== 'ATTENDANCE' && !['Participant', 'Leader', 'Organizer'].includes(action.contributionRole);

export function hasActionPeopleLimit(action, attendees) {
    return isCustomFixedAction(action)
        && (action.hasPeopleLimit ?? (attendees != null && Number(action.expectedPeople) !== Number(attendees)));
}

export function changePlannedAttendees(actions, previous, value) {
    return actions.map((action) => {
        if (hasActionPeopleLimit(action, previous)) return { ...action, hasPeopleLimit: true };
        if (!['Leader', 'Organizer'].includes(action.contributionRole)) return { ...action, expectedPeople: value };
        const before = staffingRange(previous, action.contributionRole);
        const after = staffingRange(value, action.contributionRole);
        const count = Number(action.expectedPeople);
        return { ...action, expectedPeople: count === before.suggested ? after.suggested
            : Math.max(after.min, Math.min(after.max, count)) };
    });
}

export function upgradeActivityDraft(draft) {
    if (draft.fixedActionXp || draft.actions.filter((action) => action.verificationMethod === 'ATTENDANCE').length > 1)
        return draft;
    const findRoleAction = (kind, role) => draft.actions.find((action) => action.contributionRole === role)
        ?? draft.actions.find((action) => draft.staffing.some((row) => row.assignmentKind === kind && row.actionClientId === action.clientId));
    const checkIn = draft.actions.find((action) => action.verificationMethod === 'ATTENDANCE');
    const host = findRoleAction('HOST', 'Leader');
    const staff = findRoleAction('STAFF', 'Organizer');
    const attendees = checkIn?.expectedPeople || 100;
    const standard = newFixedApplication(draft.clubId, draft.period);
    const used = new Set();
    const prepare = (previous, defaults) => {
        if (!previous) return defaults;
        if (used.has(previous.clientId)) return { ...defaults, basePoints: previous.basePoints };
        used.add(previous.clientId);
        return { ...defaults, clientId: previous.clientId, basePoints: previous.basePoints };
    };
    const attendeeAction = prepare(checkIn, { ...standard.actions[0], expectedPeople: attendees });
    const hostAction = prepare(host, { ...standard.actions[1], expectedPeople: staffingRange(attendees, 'Leader').suggested });
    const staffAction = staff ? prepare(staff, newAction({ name: 'Hỗ trợ hoạt động', contributionRole: 'Organizer',
        expectedPeople: staffingRange(attendees, 'Organizer').suggested })) : null;
    const actions = [attendeeAction, hostAction, ...(staffAction ? [staffAction] : []), ...draft.actions
        .filter((action) => !used.has(action.clientId))
        .map((action) => ({ ...action, contributionRole: 'Contributor', expectedPeople: attendees }))];
    const actionIds = draft.recruitment.actionIds.filter((id) => id !== hostAction.clientId && id !== attendeeAction.clientId && actions.some((action) => action.clientId === id));
    return {
        ...draft, fixedActionXp: true, includeStaff: Boolean(staffAction), independentActionsConfirmed: true,
        objectives: [newApplicationObjective(draft.objective)], actions,
        staffing: draft.staffing.filter((row) => row.assignmentKind === 'HOST' || staffAction).map((row) => ({
            ...row, actionClientId: row.assignmentKind === 'HOST' ? hostAction.clientId : staffAction.clientId,
        })),
        recruitment: { ...draft.recruitment, actionIds, enabled: draft.recruitment.enabled && actionIds.length > 0,
            visibility: draft.recruitment.eligibility === 'CLUB_MEMBERS' ? 'PRIVATE' : 'PUBLIC' },
    };
}

export function staffingAction(actions, kind) {
    const preferredRole = STAFFING_KINDS.find(([id]) => id === kind)?.[3];
    return actions.find((action) => action.contributionRole === preferredRole)?.clientId ?? actions[0]?.clientId ?? '';
}
export const recruitmentCapacity = (draft, action) =>
    Number(action.expectedPeople) - draft.staffing.filter((row) => row.actionClientId === action.clientId).length;
export function recruitingStaff(draft) {
    return draft.recruitment.enabled && draft.actions.some((action) =>
        action.contributionRole === 'Organizer' && draft.recruitment.actionIds.includes(action.clientId));
}
function staffingIssue(draft, candidates) {
    const rows = draft.staffing;
    for (const [kind, label, memberRole] of STAFFING_KINDS) {
        if (kind === 'STAFF' && ((draft.fixedActionXp && !draft.includeStaff) || recruitingStaff(draft))) continue;
        if (!rows.some((row) => row.assignmentKind === kind))
            return { message: `Chọn ít nhất một ${memberRole} làm ${label}.`, field: `staffing-${kind}` };
    }
    if (new Set(rows.map((row) => row.userId)).size !== rows.length)
        return { message: 'Mỗi thành viên chỉ được chọn một lần trong phân công nội bộ.' };
    for (const row of rows) {
        if (candidates && !candidates.some((member) => member.userId === row.userId && member.assignmentKind === row.assignmentKind))
            return { message: 'Thành viên đã chọn không còn đủ điều kiện. Vui lòng chọn lại.', field: `staffing-${row.assignmentKind}` };
        const action = draft.actions.find((item) => item.clientId === row.actionClientId);
        if (!action) return { message: 'Chọn hành động cho từng người được phân công.', field: `staffing-action-${row.assignmentKind}` };
        if (rows.filter((item) => item.actionClientId === action.clientId).length > Number(action.expectedPeople))
            return { message: `Số người phân công cho ${action.name} vượt số người dự kiến.`, field: `staffing-action-${row.assignmentKind}` };
    }
    return null;
}
export function actionEstimate(action, activityScale, fixedActionXp = false) {
    if (fixedActionXp) {
        const points = Number(action.basePoints);
        return { perOccurrence: points, rawXp: points * Number(action.expectedPeople) };
    }
    const role = ACTION_ROLES.find(([id]) => id === action.contributionRole)?.[2];
    const scale = ACTIVITY_SCALES.find(
        ([id]) => id === (action.scaleSource === 'ACTIVITY' ? activityScale : action.scale),
    )?.[2];
    const unit = Number(action.basePoints) * Math.min(role * scale, 8);
    const total = unit * Number(action.expectedPeople) * Number(action.expectedOccurrencesPerPerson);
    return { roleMultiplier: role, scaleMultiplier: scale, perOccurrence: unit, rawXp: total };
}
export function applicationEstimate(draft) {
    const actions = draft.actions.map((action) => ({
        clientId: action.clientId,
        ...actionEstimate(action, draft.scale, draft.fixedActionXp),
    }));
    return { actions, rawXp: actions.reduce((sum, item) => sum + item.rawXp, 0) };
}
// New plans use the same base points, role and scale as funded settlement.
// Keep saved legacy plans editable with their original approved assumptions.
export function prepareActivityPlan(draft) {
    if (!draft.automaticFunding) return draft;
    const base = EFFORT_TIERS.find(([tier]) => tier === draft.fundingAttributes?.tier)?.[2];
    const actions = draft.actions.map(action => ({
        ...action,
        basePoints: base ?? action.basePoints,
        scaleSource: 'ACTIVITY',
        scale: null,
        maxAwardsPerPerson: Number(action.expectedOccurrencesPerPerson),
        maxAwardCount: Number(action.expectedPeople) * Number(action.expectedOccurrencesPerPerson),
    }));
    const total = applicationEstimate({ ...draft, actions }).rawXp;
    return {
        ...draft,
        actions,
        fundingAttributes: {
            ...draft.fundingAttributes,
            pillarWeights: ACTIVITY_TYPES.some(([key]) => key === draft.activityType)
                ? [{ pillar: draft.activityType, weight: 1 }]
                : [],
        },
        rawBudget: base && Number.isFinite(total) ? Number(total.toFixed(4)) : '',
    };
}

// New saved plans can continue using automatic estimation when their stored
// fields still exactly match the canonical plan. Existing custom budgets stay intact.
export function isAutomaticActivityPlan(draft) {
    if (!draft.actions?.length) return false;
    const prepared = prepareActivityPlan({ ...draft, automaticFunding: true });
    return (!draft.fundingEnabled || (
        Number(prepared.rawBudget) === Number(draft.rawBudget)
        && prepared.fundingAttributes.pillarWeights.length > 0
        && JSON.stringify(prepared.fundingAttributes.pillarWeights) === JSON.stringify(draft.fundingAttributes?.pillarWeights)))
        && draft.actions.every((action, index) => {
            const derived = prepared.actions[index];
            return action.basePoints === derived.basePoints
                && action.scaleSource === derived.scaleSource
                && action.maxAwardsPerPerson === derived.maxAwardsPerPerson
                && action.maxAwardCount === derived.maxAwardCount;
        });
}
export function applicationPermission(access, permission) {
    if (!access) return false;
    if (Array.isArray(access.permissions)) return access.permissions.includes(permission);
    return clubCapability(access, 'event.registrations.manage');
}
const infoFields = [
    ['period', 'kỳ hoạt động', 40],
    ['title', 'tên hoạt động', 200],
    ['location', 'địa điểm hoạt động', 200],
    ['description', 'nội dung hoạt động', 2000],
    ['objective', 'mục tiêu hoạt động', 2000],
];
function activityInfoIssue(draft, now, requireComplete = false, semester, partial = false) {
    if (!Number.isSafeInteger(Number(draft.clubId)) || Number(draft.clubId) <= 0)
        return { message: 'CLB không hợp lệ.' };
    for (const [field, label, limit] of infoFields) {
        if (field === 'objective' && draft.fixedActionXp) {
            if (requireComplete && !readApplicationObjectives(draft).some(({ title, description }) => title.trim() || description.trim()))
                return { field: 'objective-title-0', message: 'Nhập ít nhất một mục tiêu.' };
            continue;
        }
        if (field === 'location' && draft.venueIds?.length) continue;
        const value = field === 'location' ? applicationLocationName(draft) : draft[field].trim();
        if (field === 'location' && draft.mapPoint && requireComplete && !value)
            return { field, message: 'Nhập tên địa điểm hoặc địa chỉ của vị trí đã ghim.' };
        if (!value && (!partial || field === 'period') && (field !== 'objective' || requireComplete))
            return { field, message: `Vui lòng nhập ${label}.` };
        if (value.length > limit)
            return { field, message: `Giới hạn cho ${label} là ${limit.toLocaleString('vi-VN')} ký tự.` };
    }
    if (!ACTIVITY_TYPES.some(([type]) => type === draft.activityType))
        return { field: 'activityType', message: 'Vui lòng chọn loại hoạt động.' };
    const start = Date.parse(`${draft.startTime}:00+07:00`);
    const end = Date.parse(`${draft.endTime}:00+07:00`);
    if ((!partial || draft.startTime) && (!Number.isFinite(start) || (!partial && start <= now)))
        return { field: 'startTime', message: 'Thời gian bắt đầu phải ở tương lai.' };
    if ((!partial || draft.endTime) && (!Number.isFinite(end) || (Number.isFinite(start) && end <= start)))
        return { field: 'endTime', message: 'Thời gian kết thúc phải sau thời gian bắt đầu.' };
    if ([semester?.code, semester?.id, semester?.reportPeriod, semester?.invitationCode]
        .some((id) => String(id ?? '').toLowerCase() === draft.period.trim().toLowerCase())) {
        if (start < Date.parse(semester.startUtc))
            return { field: 'startTime', message: 'Chọn ngày bắt đầu trong học kỳ đã chọn.' };
        if (end >= Date.parse(semester.endUtc) + 24 * 60 * 60 * 1000)
            return { field: 'endTime', message: 'Chọn ngày kết thúc trong học kỳ đã chọn.' };
    }
    if (!ACTIVITY_SCALES.some(([id]) => id === draft.scale))
        return { field: 'scale', message: 'Chọn quy mô hoạt động trong danh sách.' };
    return null;
}
function actionXpIssue(draft, action) {
    if (draft.withoutXp) return '';
    const allowsZero = actionAllowsZeroXp(draft, action);
    const points = Number(action.basePoints);
    if (String(action.basePoints ?? '').trim() === '' || !Number.isFinite(points) || points < 0 || (points === 0 && !allowsZero))
        return allowsZero ? 'Nhập XP mỗi người từ 0 trở lên.' : 'XP mỗi người phải lớn hơn 0.';
    if (points > 100000 || Number(points.toFixed(4)) !== points)
        return 'XP mỗi người tối đa 100.000 và có tối đa 4 chữ số thập phân.';
    return '';
}

export function validateApplication(draft, now = Date.now(), throughStage = 3, partial = false) {
    const issue = activityInfoIssue(draft, now, false, undefined, partial);
    if (issue) return issue.message;
    if (throughStage === 0) return '';
    if (!draft.actions.length || draft.actions.length > 100) return 'Hồ sơ cần từ 1 đến 100 hành động.';
    if (new Set(draft.actions.map((action) => action.clientId)).size !== draft.actions.length)
        return 'Mã hành động bị trùng.';
    for (const action of draft.actions) {
        if (!partial && !action.name.trim()) return 'Nhập tên cho tất cả hành động.';
        if (action.name.trim().length > 200) return 'Tên hành động tối đa 200 ký tự.';
        const xpIssue = actionXpIssue(draft, action);
        if (xpIssue) return xpIssue;
        if (
            !['ACTIVITY', 'OVERRIDE'].includes(action.scaleSource) ||
            !Number.isFinite(actionEstimate(draft.withoutXp ? { ...action, basePoints: 0 } : action, draft.scale, draft.fixedActionXp).rawXp)
        )
            return 'Vai trò hoặc quy mô hành động không hợp lệ.';
        const limits = { expectedPeople: 100000, expectedOccurrencesPerPerson: 1000, maxAwardsPerPerson: 1000, maxAwardCount: 1000000 };
        for (const [field, limit] of Object.entries(limits)) {
            if (draft.fixedActionXp && field !== 'expectedPeople') continue;
            if (!Number.isSafeInteger(Number(action[field])) || Number(action[field]) <= 0)
                return `Số người, số lượt và giới hạn của ${action.name} phải là số nguyên dương.`;
            if (Number(action[field]) > limit)
                return `Số người, số lượt hoặc giới hạn của ${action.name} vượt mức cho phép.`;
        }
        if (
            !['ATTENDANCE', 'WORK_REVIEW'].includes(action.verificationMethod) ||
            action.completionMode !== 'FULL_ONLY' ||
            action.stackingRule !== 'ADDITIVE'
        )
            return 'Chính sách hành động không được hỗ trợ trong hồ sơ này.';
    }
    if (!draft.withoutXp && (
        !Number.isFinite(applicationEstimate(draft).rawXp) ||
        applicationEstimate(draft).rawXp > Number.MAX_SAFE_INTEGER
    ))
        return 'Tổng Xperience Point vượt giới hạn tính toán. Vui lòng giảm số lượng hoặc điểm nền.';
    if (!partial && !draft.independentActionsConfirmed)
        return 'Xác nhận các hành động độc lập để tránh cộng trùng Xperience Point.';
    if (throughStage === 1) return '';
    if (draft.recruitment.enabled) {
        if (draft.actions.some((action) => action.contributionRole === 'Leader' && draft.recruitment.actionIds.includes(action.clientId)))
            return 'Host phải là thành viên CLB, không được tuyển bổ sung.';
        if (
            !draft.recruitment.actionIds.length ||
            draft.recruitment.actionIds.some((id) => !draft.actions.some((action) => action.clientId === id))
        )
            return 'Chọn ít nhất một hành động cần tuyển nhân sự.';
        if (
            !['PUBLIC', 'PRIVATE'].includes(draft.recruitment.visibility) ||
            !['SCHOOL_STUDENTS', 'CLUB_MEMBERS'].includes(draft.recruitment.eligibility)
        )
            return 'Chọn Nội bộ CLB hoặc Toàn trường cho mục Ai có thể đăng ký.';
        if (draft.recruitment.visibility === 'PRIVATE' && draft.recruitment.eligibility !== 'CLUB_MEMBERS')
            return 'Tuyển riêng tư chỉ dành cho thành viên CLB.';
        if (draft.actions.some((action) => draft.recruitment.actionIds.includes(action.clientId) && recruitmentCapacity(draft, action) <= 0))
            return 'Chọn hành động còn vị trí trống để tuyển bổ sung.';
    }
    return '';
}
// Return the owning step so both step navigation and final submit validate the same draft.
export function applicationValidationIssue(draft, throughStage = 3, now = Date.now(), requireComplete = false, candidates, semester, partial = false) {
    const infoIssue = activityInfoIssue(draft, now, requireComplete, semester, partial);
    if (infoIssue) return { ...infoIssue, stage: 0 };
    if (draft.fixedActionXp && throughStage >= 1) {
        const attendees = plannedParticipant(draft.actions)?.expectedPeople;
        for (const [index, action] of draft.actions.entries()) {
            if (!action.name.trim()) return { stage: 1, field: `action-name-${index}`, message: 'Nhập tên hành động.' };
            const xpIssue = actionXpIssue(draft, action);
            if (xpIssue) return { stage: 1, field: `action-xp-${index}`, message: xpIssue };
            const count = Number(action.expectedPeople);
            if (!Number.isInteger(count) || count < 1 || count > 100000)
                return { stage: 1, field: hasActionPeopleLimit(action, attendees) ? `action-count-${index}` : 'expectedPeople',
                    message: 'Số người dự kiến phải là số nguyên từ 1 đến 100.000.' };
            if (['Leader', 'Organizer'].includes(action.contributionRole)) {
                const { min, max } = staffingRange(attendees, action.contributionRole);
                if (count < min || count > max)
                    return { stage: 1, field: `action-count-${index}`, message: `Chọn số lượng từ ${min} đến ${max} người.` };
            }
        }
    }
    if (!draft.fixedActionXp && draft.fundingEnabled && throughStage >= 1) {
        if (draft.automaticFunding && !EFFORT_TIERS.some(([tier]) => tier === draft.fundingAttributes?.tier))
            return { stage: 1, field: 'fundingTier', message: 'Chọn mức công sức phù hợp với hoạt động.' };
        const budget = Number(draft.rawBudget);
        if (!Number.isFinite(budget) || budget <= 0 || budget > 1_000_000_000 || Math.abs(budget * 10000 - Math.round(budget * 10000)) > 0.00001)
            return { stage: 1, field: 'rawBudget', message: 'Nhập dự toán điểm lớn hơn 0 và có tối đa 4 chữ số sau dấu thập phân.' };
        if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(draft.policyVersion ?? ''))
            return { stage: 1, field: 'policyVersion', message: 'Chọn chính sách học kỳ đã được phê duyệt.' };
        if (!['T1', 'T2', 'T3', 'T4', 'T5'].includes(draft.fundingAttributes?.tier) || !draft.fundingAttributes?.pillarWeights?.length)
            return { stage: 1, field: 'fundingTier', message: 'Chọn mức đóng góp và trụ cột để tính dự toán điểm.' };
    }
    for (let stage = 1; stage <= Math.min(throughStage, 2); stage++) {
        const message = validateApplication(draft, now, stage, partial);
        if (message) return { message, stage };
        if (stage === 2 && requireComplete) {
            const issue = staffingIssue(draft, candidates);
            if (issue) return { ...issue, stage };
        }
    }
    return null;
}
export function applicationPayload(draft, { allowIncomplete = false } = {}) {
    const onlineContest = draft.isContest && draft.contestRequiresAttendance === false;
    const toUtc = (value) => !value || allowIncomplete && !Number.isFinite(Date.parse(`${value}:00+07:00`))
        ? null : activityTimeUtc(value);
    const objectives = draft.fixedActionXp ? readApplicationObjectives(draft)
        .map(({ title, description }) => ({ title: title.trim(), description: description.trim() }))
        .filter(({ title, description }) => title || description) : [];
    const attendees = plannedParticipant(draft.actions)?.expectedPeople;
    return {
        clubId: Number(draft.clubId),
        period: draft.period.trim(),
        title: draft.title.trim(),
        activityType: draft.activityType,
        ...(draft.isContest === true && { isContest: true, contestRequiresAttendance: draft.contestRequiresAttendance !== false }),
        description: draft.description.trim(),
        objective: draft.objective.trim(),
        ...(draft.fixedActionXp && {
            fixedActionXp: true,
            ...(draft.withoutXp && { withoutXp: true }),
            includeStaff: draft.includeStaff,
            objectives: objectives.map(({ title, description }) => [title, description].filter(Boolean).join(' · ')),
            ...(objectives.some(({ title }) => title) && { objectiveDetails: objectives }),
        }),
        location: !onlineContest && draft.venueIds?.length ? '' : applicationLocationName(draft),
        ...(!onlineContest && draft.venueIds?.length && { venueIds: draft.venueIds }),
        ...(!onlineContest && draft.mapPoint && { mapPoint: draft.mapPoint }),
        startTimeUtc: toUtc(draft.startTime),
        endTimeUtc: toUtc(draft.endTime),
        scale: draft.scale,
        ...(!draft.fixedActionXp && draft.fundingEnabled && {
            rawBudget: Number(draft.rawBudget), policyVersion: draft.policyVersion,
            fundingAttributes: { ...draft.fundingAttributes, role: 'Participant', scale: draft.scale, result: 'None' },
        }),
        independentActionsConfirmed: draft.independentActionsConfirmed,
        isInternal: draft.isInternal !== false,
        tagSelection: { custom: tagSelectionPayload({ ...tagDraft(), customText: draft.discoveryTagDraft?.customText ?? '' }).custom },
        actions: draft.actions.map((action) => ({
            clientId: action.clientId,
            name: action.name.trim(),
            basePoints: draft.withoutXp ? 0 : Number(action.basePoints),
            contributionRole: action.contributionRole,
            scaleSource: action.scaleSource,
            scale: action.scaleSource === 'ACTIVITY' ? null : action.scale,
            expectedPeople: Number(action.expectedPeople),
            ...(draft.fixedActionXp && hasActionPeopleLimit(action, attendees) && { hasPeopleLimit: true }),
            expectedOccurrencesPerPerson: draft.fixedActionXp ? 1 : Number(action.expectedOccurrencesPerPerson),
            maxAwardsPerPerson: draft.fixedActionXp ? 1 : Number(action.maxAwardsPerPerson),
            maxAwardCount: Number(draft.fixedActionXp ? action.expectedPeople : action.maxAwardCount),
            verificationMethod: action.verificationMethod,
            completionMode: action.completionMode,
            stackingRule: action.stackingRule,
        })),
        staffing: draft.staffing
            .filter((row) => draft.actions.some((action) => action.clientId === row.actionClientId))
            .map(({ userId, actionClientId, assignmentKind }) => ({ userId, actionClientId, assignmentKind })),
        recruitment: draft.recruitment.enabled
            ? {
                  visibility: draft.recruitment.visibility,
                  eligibility: draft.recruitment.eligibility,
                  positions: draft.recruitment.actionIds.map((id) => ({
                      actionClientId: id,
                      capacity: recruitmentCapacity(draft, draft.actions.find((action) => action.clientId === id)),
                  })),
              }
            : null,
    }; // Totals and multipliers are server-derived, never accepted as authoritative client input.
}
