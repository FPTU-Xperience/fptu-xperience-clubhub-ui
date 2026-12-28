export const EXPERIENCE_CATEGORIES = [
    ['Academic', 'Học thuật'],
    ['Research', 'Nghiên cứu'],
    ['Global', 'Hội nhập quốc tế'],
    ['CultureSports', 'Văn hóa & thể thao'],
    ['Community', 'Cộng đồng'],
    ['Entrepreneurship', 'Khởi nghiệp'],
    ['RealWorldWork', 'Kinh nghiệm làm việc thực tế'],
];
export const EXPERIENCE_STATES = {
    SUBMITTED: 'Chờ xét duyệt',
    APPROVED: 'Đã ghi nhận',
    REJECTED: 'Không thông qua',
    REVISION_REQUESTED: 'Cần bổ sung minh chứng',
    REVOKED: 'Đã thu hồi',
};
// Reference labels mirror the CTSV declaration review and ExperienceScoringCalculator.
// Only the option codes are sent to the server; CTSV determines the awarded points.
export const EXPERIENCE_TIERS = [
    ['T1', 'T1 · 10 điểm nền'],
    ['T2', 'T2 · 25 điểm nền'],
    ['T3', 'T3 · 60 điểm nền'],
    ['T4', 'T4 · 150 điểm nền'],
    ['T5', 'T5 · 400 điểm nền'],
];
export const EXPERIENCE_ROLES = [
    ['Participant', 'Người tham gia · ×1,0'],
    ['Contributor', 'Người đóng góp · ×1,6'],
    ['Product', 'Tạo sản phẩm · ×2,2'],
    ['Organizer', 'Người tổ chức · ×3,0'],
    ['Leader', 'Người dẫn dắt · ×4,0'],
];
export const EXPERIENCE_SCALES = [
    ['Club', 'Câu lạc bộ · ×1,0'],
    ['Campus', 'Cơ sở · ×1,3'],
    ['FptEducation', 'FPT Education · ×1,6'],
    ['National', 'Quốc gia · ×2,2'],
    ['International', 'Quốc tế · ×3,0'],
];
export const EXPERIENCE_RESULTS = [
    ['None', 'Hoàn thành / tham gia · +0%'],
    ['Finalist', 'Vào vòng chung kết · +30%'],
    ['Prize', 'Đạt giải · +60%'],
    ['RealWorldOutput', 'Có sản phẩm / kết quả thực tế · +100%'],
];
export const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const blankExperience = (semesterId = '') => ({
    title: '',
    kind: 'competition',
    organizationSource: '',
    semesterId,
    occurredDate: '',
    category: 'Academic',
    description: '',
    tier: 'T1',
    role: 'Participant',
    scale: 'National',
    result: 'None',
    referenceMode: 'DIRECT',
    referenceClubId: '',
});
export function validateEvidenceFile(file) {
    const types = { 'application/pdf': /\.pdf$/i, 'image/png': /\.png$/i, 'image/jpeg': /\.jpe?g$/i };
    if (!types[file?.type]?.test(file.name) || file.size <= 0 || file.size > 10 * 1024 * 1024)
        throw new Error('Chọn minh chứng PDF, PNG hoặc JPEG, tối đa 10 MB mỗi tệp.');
}
export function validateExperience(form, files, now = Date.now()) {
    if (
        !['DIRECT', 'CLUB'].includes(form.referenceMode) ||
        (form.referenceMode === 'CLUB' &&
            (!Number.isSafeInteger(Number(form.referenceClubId)) || Number(form.referenceClubId) <= 0))
    )
        throw new Error('Chọn hình thức gửi và CLB bạn đang trực thuộc.');
    if (
        !form.title.trim() ||
        form.title.trim().length > 200 ||
        (!form.isRevision && !form.organizationSource.trim()) ||
        !form.semesterId.trim()
    )
        throw new Error('Nhập tên trải nghiệm, đơn vị tổ chức/cấp chứng nhận và học kỳ.');
    if (!['competition', 'certificate', 'qualification', 'other'].includes(form.kind))
        throw new Error('Chọn hình thức trải nghiệm.');
    const occurredAt = Date.parse(`${form.occurredDate}T00:00:00+07:00`);
    if (
        !/^\d{4}-\d{2}-\d{2}$/.test(form.occurredDate) ||
        !Number.isFinite(occurredAt) ||
        new Date(occurredAt + 7 * 60 * 60 * 1000).toISOString().slice(0, 10) !== form.occurredDate ||
        occurredAt > now
    )
        throw new Error('Ngày trải nghiệm phải hợp lệ và không ở tương lai.');
    if (!form.description.trim() || form.description.trim().length > 1800)
        throw new Error('Mô tả kết quả và minh chứng trong tối đa 1.800 ký tự.');
    if (
        !EXPERIENCE_CATEGORIES.some(([id]) => id === form.category) ||
        !EXPERIENCE_TIERS.some(([id]) => id === form.tier) ||
        !EXPERIENCE_ROLES.some(([id]) => id === form.role) ||
        !EXPERIENCE_SCALES.some(([id]) => id === form.scale) ||
        !EXPERIENCE_RESULTS.some(([id]) => id === form.result)
    )
        throw new Error('Chọn thuộc tính trải nghiệm hợp lệ.');
    if (!files.length || files.length > 10) throw new Error('Cần từ 1 đến 10 minh chứng để gửi xét duyệt.');
    files.forEach(({ file, evidenceId }) => {
        if (!GUID.test(evidenceId)) validateEvidenceFile(file);
    });
}
export function experiencePayload(form, evidenceRefs) {
    if (
        !evidenceRefs.length ||
        evidenceRefs.length > 10 ||
        evidenceRefs.some((id) => !GUID.test(id)) ||
        new Set(evidenceRefs).size !== evidenceRefs.length
    )
        throw new Error('Chưa xác nhận đầy đủ các minh chứng đã tải lên.');
    if (
        !['DIRECT', 'CLUB'].includes(form.referenceMode) ||
        (form.referenceMode === 'CLUB' &&
            (!Number.isSafeInteger(Number(form.referenceClubId)) || Number(form.referenceClubId) <= 0))
    )
        throw new Error('Chọn một CLB bạn đang tham gia để gửi hồ sơ.');
    const kind = {
        competition: 'Thi đấu / cuộc thi bên ngoài',
        certificate: 'Chứng chỉ',
        qualification: 'Văn bằng',
        other: 'Trải nghiệm khác',
    }[form.kind];
    return {
        title: form.title.trim(),
        category: form.category,
        organizationSource: form.organizationSource.trim(),
        isOutsideClub: true,
        clubId: null,
        ...(form.referenceMode === 'CLUB' ? { referringClubId: Number(form.referenceClubId) } : {}),
        evidenceUrl: '',
        evidenceDescription: `${kind}\n${form.description.trim()}`,
        roleProposed: form.role,
        startDate: form.occurredDate,
        endDate: form.occurredDate,
        semesterId: form.semesterId.trim(),
        occurredAt: `${form.occurredDate}T00:00:00+07:00`,
        proposedAttributes: {
            tier: form.tier,
            role: form.role,
            scale: form.scale,
            result: form.result,
            pillarWeights: [{ pillar: form.category, weight: 1 }],
        },
        evidenceRefs,
    };
}
export function experiencePage(value, userId) {
    if (
        !Array.isArray(value?.items) ||
        !Number.isSafeInteger(value.total) ||
        value.total < 0 ||
        !Number.isSafeInteger(value.totalPages) ||
        value.totalPages < 0 ||
        new Set(value.items.map((row) => row.id)).size !== value.items.length ||
        value.items.some(
            (row) =>
                !GUID.test(row.id) ||
                String(row.userId) !== String(userId) ||
                !row.title ||
                !row.status ||
                (row.status === 'APPROVED' &&
                    row.isAuthoritative !== false &&
                    (!Number.isFinite(row.rawPoints) || row.rawPoints < 0)),
        )
    )
        throw new Error('Không đọc được danh sách trải nghiệm cá nhân hợp lệ.');
    return { ...value, totalPages: Math.max(1, value.totalPages) };
}
export function createPersonalExperienceClient(api, userId) {
    return {
        async upgrade(record, payload, key) {
            if (!record.canUpgradeLegacy || !/^[0-9a-f]{64}$/i.test(record.legacyVersion ?? ''))
                throw new Error('Tải lại hồ sơ cũ trước khi bổ sung.');
            const row = await api.request(`/api/v1/declarations/${encodeURIComponent(record.id)}/upgrade`, {
                method: 'POST', headers: { 'Idempotency-Key': key },
                body: JSON.stringify({ expectedLegacyVersion: record.legacyVersion, submission: payload }),
            });
            if (row?.id !== record.id || String(row.userId) !== String(userId) || row.status !== 'SUBMITTED' || !GUID.test(row.version))
                throw new Error('Chưa xác nhận được hồ sơ đã bổ sung. Tải lại trước khi thử tiếp.');
            return row;
        },
        async revise(record, payload, key) {
            const row = await api.request(`/api/contributions/${encodeURIComponent(record.id)}`, {
                method: 'PATCH',
                headers: { 'Idempotency-Key': key },
                body: JSON.stringify({
                    expectedVersion: record.version,
                    proposedAttributes: payload.proposedAttributes,
                    message: payload.evidenceDescription,
                    evidenceRefs: payload.evidenceRefs,
                }),
            });
            if (
                String(row?.id) !== String(record.id) ||
                String(row?.userId) !== String(userId) ||
                row.status !== 'SUBMITTED' ||
                !GUID.test(row.version) ||
                row.version === record.version ||
                (record.referringClubId &&
                    (row.referringClubId !== record.referringClubId ||
                        row.clubReviewStatus !== 'PENDING' ||
                        row.ctsvSubmissionStatus !== 'NOT_SUBMITTED'))
            )
                throw new Error('Chưa xác nhận được bản bổ sung. Tải lại hồ sơ trước khi thử tiếp.');
            return row;
        },
        async list(params) {
            const query = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== '' && v != null));
            const page = experiencePage(await api.request(`/api/v1/declarations/me?${query}`), userId);
            if (page.items.some((row) => !['EXTERNAL', 'REAL_WORLD'].includes(row.sourceType)))
                throw new Error('Danh sách hồ sơ tự khai chưa đúng phạm vi.');
            return page;
        },
        async summary() {
            const data = await api.request('/api/v1/declarations/me/summary');
            if (
                String(data?.userId) !== String(userId) ||
                typeof data.semesterId !== 'string' ||
                !data.semesterId ||
                !Number.isSafeInteger(data.recognizedContributionCount) ||
                data.recognizedContributionCount < 0 ||
                !Number.isFinite(data.rawExperiencePoints)
            )
                throw new Error('Không đọc được báo cáo Xperience Point cá nhân hợp lệ.');
            return data;
        },
        async detail(row) {
            const data = await api.request(
                `${row.sourceNamespace === 'LEGACY_DECLARATION' ? '/api/v1/declarations' : '/api/contributions'}/${encodeURIComponent(row.id)}`,
            );
            const record = data.contribution || data;
            if (String(record.id) !== String(row.id) || String(record.userId ?? record.studentId) !== String(userId))
                throw new Error('Trải nghiệm không thuộc tài khoản hiện tại.');
            if (!['EXTERNAL', 'REAL_WORLD'].includes(record.sourceType) && record.isOutsideClub !== true)
                throw new Error('Xem các trải nghiệm từ hoạt động trong Hồ sơ → Hành trình.');
            return { ...data, contribution: record };
        },
        async submit(payload, key) {
            const row = await api.request('/api/v1/declarations/', {
                method: 'POST',
                headers: { 'Idempotency-Key': key },
                body: JSON.stringify(payload),
            });
            if (
                !GUID.test(row?.id) ||
                !GUID.test(row.version) ||
                String(row.userId) !== String(userId) ||
                row.status !== 'SUBMITTED' ||
                (payload.referringClubId != null &&
                    (row.referringClubId !== payload.referringClubId ||
                        row.clubReviewStatus !== 'PENDING' ||
                        row.ctsvSubmissionStatus !== 'NOT_SUBMITTED')) ||
                (payload.referringClubId == null && row.referringClubId != null)
            )
                throw new Error('Chưa xác nhận được kết quả gửi trải nghiệm. Kiểm tra danh sách trước khi thử lại.');
            return row;
        },
    };
}
