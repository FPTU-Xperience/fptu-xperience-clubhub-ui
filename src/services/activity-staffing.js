export function validateStaffing(value, activityId) {
    if (
        String(value?.activityId) !== String(activityId) ||
        !Number.isSafeInteger(value?.version) ||
        value.version < 1 ||
        !Array.isArray(value.actions) ||
        !Array.isArray(value.assignments) ||
        (value.publicAssignments != null && !Array.isArray(value.publicAssignments)) ||
        (value.applications != null && !Array.isArray(value.applications)) ||
        (value.availableEvidenceResources != null && !Array.isArray(value.availableEvidenceResources)) ||
        (value.recruitment != null && !Array.isArray(value.recruitment.positions)) ||
        (value.eligibleAssignees != null && !Array.isArray(value.eligibleAssignees)) ||
        value.assignments.some((assignment) => assignment.completions != null && !Array.isArray(assignment.completions))
    )
        throw new Error('Chưa tải được thông tin phân công và tuyển nhân sự. Hãy thử lại.');
    return value;
}
export async function getActivityStaffing(api, activityId) {
    return validateStaffing(
        await api.request(`/api/activities/${encodeURIComponent(activityId)}/staffing`),
        activityId,
    );
}

export function hasRecruitmentPositions(staffing) {
    return (staffing?.recruitment?.positions?.length ?? 0) > 0;
}

export async function mutateActivityStaffing(api, activityId, path, body, key, method = 'POST') {
    return api.request(`/api/activities/${encodeURIComponent(activityId)}/${path}`, {
        method,
        headers: { 'Idempotency-Key': key },
        body: JSON.stringify(body),
    });
}
export function validateStaffingMutationReceipt(value, activityId, previousVersion) {
    if (
        !value ||
        typeof value.id !== 'string' ||
        !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value.id) ||
        (value.activityId != null && String(value.activityId) !== String(activityId)) ||
        !Number.isSafeInteger(value.version) ||
        value.version <= previousVersion
    )
        throw new Error('Chưa xác nhận được thay đổi. Hãy tải lại để kiểm tra trước khi thử lại.');
    return value;
}
export function recruitmentPayload(draft, actions) {
    if (!draft.title.trim()) throw new Error('Nhập tên đợt tuyển nhân sự.');
    if (
        !['PUBLIC', 'PRIVATE'].includes(draft.visibility) ||
        !['SCHOOL_STUDENTS', 'CLUB_MEMBERS'].includes(draft.eligibility) ||
        (draft.visibility === 'PRIVATE' && draft.eligibility !== 'CLUB_MEMBERS')
    )
        throw new Error('Chọn chế độ hiển thị và người được đăng ký. Khi chọn Riêng tư trong CLB, chỉ Thành viên CLB được đăng ký.');
    const positions = draft.positions
        .filter((position) => position.selected)
        .map((position) => ({
            actionRuleId: position.actionRuleId,
            capacity: Number(position.capacity),
            assignmentKind: position.assignmentKind,
        }));
    if (!positions.length) throw new Error('Chọn ít nhất một nhiệm vụ để mở tuyển.');
    for (const position of positions)
        if (
            !actions.some((action) => String(action.id) === String(position.actionRuleId)) ||
            !Number.isSafeInteger(position.capacity) ||
            position.capacity < 1 ||
            !['HOST', 'STAFF'].includes(position.assignmentKind)
        )
            throw new Error('Với mỗi vị trí, hãy chọn nhiệm vụ, nhập ít nhất 1 người và chọn Host hoặc Staff.');
    return {
        title: draft.title.trim(),
        description: draft.description.trim(),
        visibility: draft.visibility,
        eligibility: draft.eligibility,
        positions,
    };
}
const reviewMessages = {
    INVALID_REVIEW: 'Nhập lý do trước khi từ chối đơn đăng ký.',
    POSITION_FULL: 'Vị trí này đã đủ người.',
    ACTION_FULL: 'Hành động này đã đủ người theo kế hoạch.',
    HOST_REQUIRED: 'Hoạt động cần ít nhất một Host.',
    ASSIGNMENT_HAS_COMPLETIONS: 'Phân công đã có lượt thực hiện nên không thể đổi người.',
    POSITION_UNAVAILABLE: 'Vị trí này không còn mở.',
    RECRUITMENT_CLOSED: 'Đợt tuyển nhân sự đã ngừng nhận đơn.',
};

export const staffingError = (issue) =>
    reviewMessages[issue?.code] || ([404, 405, 501].includes(issue?.status)
        ? 'Hiện chưa dùng được tính năng phân công và tuyển nhân sự. Hãy tải lại để kiểm tra thay đổi trước khi thử lại.'
        : issue?.message || 'Chưa thể tải hoặc cập nhật thông tin nhân sự. Hãy thử lại.');
