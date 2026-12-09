export const applicationStatusLabels = {
    DRAFT: 'Bản nháp',
    REVISION_REQUESTED: 'Cần bổ sung',
    SUBMITTED: 'Chờ CTSV duyệt',
    APPROVED: 'Đã duyệt',
    REJECTED: 'Đã từ chối',
};

export function applicationInboxPage(value, clubId) {
    if (
        !Array.isArray(value?.items) ||
        !Number.isInteger(value.totalItems) ||
        !Number.isInteger(value.totalPages) ||
        value.items.some(
            (row) =>
                !Number.isSafeInteger(row.id) ||
                row.id <= 0 ||
                String(row.clubId) !== String(clubId) ||
                !Object.hasOwn(applicationStatusLabels, row.status),
        )
    )
        throw new Error('Danh sách hồ sơ hoạt động không hợp lệ.');
    return value;
}

export function applicationResumeUrl(editorUrl, id, semesterId) {
    if (!Number.isSafeInteger(id) || id <= 0) throw new Error('Mã hồ sơ không hợp lệ.');
    const [path, query = ''] = editorUrl.split('?');
    const params = new URLSearchParams(query);
    params.set('applicationId', String(id));
    if (semesterId) params.set('semester', String(semesterId));
    return `${path}?${params}`;
}
