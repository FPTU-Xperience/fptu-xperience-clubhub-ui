const guid = (value) => typeof value === 'string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value);
const date = (value) => typeof value === 'string' && Number.isFinite(Date.parse(value));
export const sessionStatus = (status) =>
    ({ SCHEDULED: 'Đã lên lịch', CLOSED: 'Đã đóng', CANCELLED: 'Đã hủy' })[status] || 'Chưa xác định';
export const sessionDate = (value) =>
    date(value) ? new Date(value).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) : 'Chưa xác định';
export function localSessionDate(value) {
    return date(value)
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
}
export function validateSessions(value, activityId, student = false) {
    if (
        String(value?.activityId) !== String(activityId) ||
        !Array.isArray(value.items) ||
        value.items.some(
            (row) =>
                !Number.isSafeInteger(row.id) ||
                row.id < 1 ||
                String(row.activityId) !== String(activityId) ||
                !guid(row.version) ||
                !date(student ? row.startTimeUtc : row.startTime) ||
                !date(student ? row.endTimeUtc : row.endTime) ||
                !['SCHEDULED', 'CLOSED', 'CANCELLED'].includes(row.status),
        ) ||
        new Set(value.items.map((row) => row.id)).size !== value.items.length ||
        (student && (!Number.isSafeInteger(value.totalPages) || value.totalPages < 0))
    )
        throw new Error('Chưa tải được danh sách phiên điểm danh. Hãy thử lại.');
    return value;
}
export function validateAttendanceRoster(value, activityId, sessionId, registeredUsers = false) {
    if (
        String(value?.activityId) !== String(activityId) ||
        value.sessionId !== sessionId ||
        !guid(value.sessionVersion) ||
        (registeredUsers && value.identityKind !== 'REGISTERED_USER') ||
        !Array.isArray(value.items) ||
        !Number.isSafeInteger(value.totalPages) ||
        value.totalPages < 0 ||
        value.items.some(
            (row) =>
                (!registeredUsers && (!Number.isSafeInteger(row.memberId) || row.memberId < 1)) ||
                (registeredUsers && row.memberId != null) ||
                !Number.isSafeInteger(row.userId) ||
                row.userId < 1 ||
                (row.attendance &&
                    (String(row.attendance.activityId) !== String(activityId) ||
                        row.attendance.sessionId !== sessionId ||
                        !guid(row.attendance.version))),
        ) ||
        (!registeredUsers && new Set(value.items.map((row) => row.memberId)).size !== value.items.length) ||
        new Set(value.items.map((row) => row.userId)).size !== value.items.length
    )
        throw new Error('Chưa tải được danh sách điểm danh của phiên này. Hãy tải lại phiên.');
    return value;
}
export function sessionPayload(draft, expectedVersion, editing = false) {
    if (!guid(expectedVersion)) throw new Error('Tải lại phiên hoặc hoạt động trước khi lưu.');
    const instant = (value) => {
        if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) throw new Error('Nhập đủ thời gian theo giờ Việt Nam.');
        const result = new Date(value + ':00+07:00');
        if (!Number.isFinite(result.getTime()) || localSessionDate(result.toISOString()) !== value)
            throw new Error('Thời gian phiên không hợp lệ.');
        return result.toISOString();
    };
    const startAt = instant(draft.startAt),
        endAt = instant(draft.endAt),
        opensAt = instant(draft.opensAt),
        closesAt = instant(draft.closesAt);
    if (opensAt >= closesAt) throw new Error('Giờ đóng điểm danh phải sau giờ mở điểm danh.');
    if (opensAt < startAt) throw new Error('Giờ mở điểm danh phải bằng hoặc sau giờ bắt đầu phiên.');
    if (closesAt > endAt) throw new Error('Giờ đóng điểm danh phải bằng hoặc trước giờ kết thúc phiên.');
    if (!['ONLINE', 'ONSITE'].includes(draft.mode))
        throw new Error('Chọn Trực tuyến hoặc Trực tiếp trong ô Hình thức.');
    return {
        expectedVersion,
        startAt,
        endAt,
        location: draft.location.trim(),
        ...(!editing && { timezone: 'Asia/Ho_Chi_Minh' }),
        attendancePolicy: {
            mode: draft.mode,
            opensAt,
            closesAt,
            geofence: null,
            manualConfirmationEnabled: draft.manualConfirmationEnabled === true,
            qrRotationSeconds: 300,
        },
    };
}
export function checkInPayload(session, challenge, location) {
    const value = challenge.trim();
    if (
        !Number.isSafeInteger(session?.id) ||
        session.id < 1 ||
        session?.sourceActions?.canCheckIn !== true ||
        !['ONLINE', 'ONSITE'].includes(session.attendanceWindow?.mode)
    )
        throw new Error('Bạn chưa thể điểm danh. Hãy tải lại để xem giờ mở điểm danh và trạng thái của phiên.');
    if (!value || value.length > 4096) throw new Error('Nhập mã xác thực hiện tại từ người tổ chức.');
    if (
        session.attendanceWindow.mode === 'ONSITE' &&
        (!location ||
            ![location.latitude, location.longitude, location.accuracyMeters].every(Number.isFinite) ||
            Math.abs(location.latitude) > 90 ||
            Math.abs(location.longitude) > 180 ||
            location.accuracyMeters < 0)
    )
        throw new Error('Lấy vị trí hiện tại trước khi điểm danh trực tiếp.');
    return { sessionId: session.id, challenge: value, ...(session.attendanceWindow.mode === 'ONSITE' && { location }) };
}
export function validateCheckIn(value, activityId, sessionId) {
    if (
        !Number.isSafeInteger(value?.attendanceId) ||
        value.attendanceId < 1 ||
        String(value.activityId) !== String(activityId) ||
        value.sessionId !== sessionId ||
        value.status !== 'VERIFIED' ||
        !guid(value.version)
    )
        throw new Error('Chưa xác nhận được lượt điểm danh. Hãy tải lại phiên và kiểm tra kết quả trước khi thử lại.');
    return value;
}

export function validateManualAttendance(value, activityId, sessionId, status, attendanceId = null) {
    const row = Array.isArray(value?.items) && value.items.length === 1 ? value.items[0] : null;
    if (
        !row ||
        row.activityId !== Number(activityId) ||
        row.sessionId !== sessionId ||
        row.attendanceStatus !== status ||
        !Number.isSafeInteger(row.attendanceId) ||
        row.attendanceId < 1 ||
        !guid(row.version) ||
        (attendanceId != null && row.attendanceId !== attendanceId) ||
        (['Present', 'Late'].includes(status) && row.status !== 'VERIFIED')
    )
        throw new Error('Chưa xác nhận được thay đổi. Hãy tải lại danh sách và kiểm tra trạng thái điểm danh.');
    return row;
}
export async function sessionMutation(api, activityId, path, body, key, method = 'POST', signal) {
    return api.request(`/api/activities/${encodeURIComponent(activityId)}/${path}`, {
        method,
        headers: { 'Idempotency-Key': key },
        body: JSON.stringify(body),
        ...(signal && { signal }),
    });
}
export function validateSessionMutation(value, activityId, previousVersion, creating = false) {
    const next = creating ? value?.activityVersion : value?.version;
    if (
        !guid(next) ||
        next === previousVersion ||
        String(value?.activityId) !== String(activityId) ||
        (creating ? !Array.isArray(value.items) || value.items.length < 1 : !Number.isSafeInteger(value.id))
    )
        throw new Error('Chưa xác nhận được thay đổi của phiên. Hãy tải lại danh sách phiên trước khi thử lại.');
    return value;
}
export function attendanceError(error) {
    if (error?.code === 'SOURCE_SNAPSHOT_UNAVAILABLE')
        return 'Dữ liệu điểm danh của phiên chưa sẵn sàng. Liên hệ ban tổ chức nếu tải lại vẫn gặp lỗi.';
    if (error?.status === 503)
        return 'Tạm thời không tải được dữ liệu điểm danh. Vui lòng thử lại.';
    if (error?.code === 'ATTENDANCE_CODE_USED') return 'Mã này đã được dùng hoặc bạn đã điểm danh. Hãy kiểm tra trạng thái điểm danh của bạn.';
    if (error?.code === 'REGISTRATION_REQUIRED') return 'Bạn cần đăng ký hoạt động trước khi điểm danh.';
    if (error?.code === 'ATTENDANCE_CLOSED') return 'Phiên này hiện đã đóng điểm danh.';
    if (error?.code === 'INVALID_ATTENDANCE_CHALLENGE' || /QR is invalid|invalid.*challenge|expired.*session/i.test(error?.message || ''))
        return 'Mã xác thực không hợp lệ, đã hết hạn hoặc thuộc phiên khác. Lấy mã mới từ người tổ chức.';
    if (/geofence|accurate location/i.test(error?.message || ''))
        return 'Bạn đang ngoài khu vực điểm danh hoặc GPS chưa đủ chính xác. Hãy lấy lại vị trí hoặc gửi minh chứng cho ban tổ chức.';
    if ([404, 405, 501].includes(error?.status)) return 'Hiện chưa thể điểm danh cho phiên này. Hãy liên hệ ban tổ chức nếu bạn cần hỗ trợ.';
    if (error?.status === 409) return 'Thông tin phiên hoặc giờ điểm danh vừa thay đổi. Hãy tải lại phiên trước khi thử lại.';
    if (error?.status === 403) return 'Tài khoản của bạn chưa thể điểm danh cho phiên này. Hãy liên hệ ban tổ chức để kiểm tra quyền tham gia.';
    return error?.message || 'Không thể tải hoặc cập nhật điểm danh.';
}

export function sessionListError(error) {
    if (error?.code === 'REGISTRATION_REQUIRED') return 'Bạn cần đăng ký hoạt động để xem lịch điểm danh.';
    if (error?.code === 'SOURCE_AUTHORITY_UNAVAILABLE')
        return 'Hệ thống chưa kiểm tra được quyền xem lịch điểm danh. Vui lòng thử lại sau.';
    if (error?.status === 401) return 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại để xem lịch điểm danh.';
    if (error?.status === 403)
        return 'Tài khoản của bạn hiện không có quyền xem lịch điểm danh của hoạt động này. Hãy liên hệ ban tổ chức nếu cần kiểm tra.';
    if (error?.status === 404)
        return 'Lịch điểm danh của hoạt động này hiện không khả dụng. Hãy tải lại trang hoạt động để kiểm tra.';
    if (error?.code === 'SOURCE_SNAPSHOT_UNAVAILABLE' || error?.status === 503) return attendanceError(error);
    return 'Chưa tải được lịch điểm danh. Hãy thử lại.';
}
