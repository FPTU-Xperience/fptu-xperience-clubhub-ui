const dateTime = new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh',
});

function formatDate(value) {
    const timestamp = Date.parse(value);
    return Number.isFinite(timestamp) ? dateTime.format(timestamp) : '';
}

export function registrationMessages(activity, blockers) {
    const opensAt = formatDate(activity.registrationOpensAt);
    const closesAt = formatDate(activity.registrationClosesAt);
    const messages = {
        ACTIVITY_CANCELLED: 'Hoạt động đã bị hủy.',
        ACTIVITY_COMPLETED: 'Hoạt động đã kết thúc.',
        ACTIVITY_POSTPONED: 'Hoạt động đang tạm hoãn.',
        ACTIVITY_NOT_PUBLISHED: 'Hoạt động chưa được công bố.',
        ACTIVITY_STARTED: 'Hoạt động đã bắt đầu và không còn nhận đăng ký.',
        REGISTRATION_NOT_OPEN: opensAt ? `Đăng ký sẽ mở lúc ${opensAt}.` : 'Chưa đến thời gian mở đăng ký.',
        REGISTRATION_ENDED: closesAt ? `Hạn đăng ký đã kết thúc lúc ${closesAt}.` : 'Đã hết hạn đăng ký.',
        REGISTRATION_CLOSED: 'Đăng ký đã đóng.',
        APPROVED_MEMBERSHIP_REQUIRED: 'Bạn cần là thành viên đã được duyệt của CLB tổ chức.',
        MEMBERSHIP_STARTED_TOO_LATE: 'Bạn cần là thành viên của CLB từ trước thời điểm hoạt động bắt đầu.',
        CAMPUS_MISMATCH: 'Hoạt động chỉ nhận đăng ký từ sinh viên cùng campus với đơn vị tổ chức.',
    };
    return [...new Set(blockers)].filter(code => Object.hasOwn(messages, code)).map(code => messages[code]);
}

export function unavailableRegistrationMessage(activity, now = Date.now()) {
    if (activity.registrationBlockers?.length) return registrationMessages(activity, activity.registrationBlockers).join(' ');

    const blockers = [];
    if (['POSTPONED', 'CANCELLED', 'COMPLETED'].includes(activity.status)) {
        blockers.push(`ACTIVITY_${activity.status}`);
    } else if (activity.publicationStatus === 'CLOSED') {
        blockers.push('REGISTRATION_CLOSED');
    } else if (activity.isPublished === false) {
        blockers.push('ACTIVITY_NOT_PUBLISHED');
    } else if (activity.publicationStatus !== 'LEGACY') {
        if (Date.parse(activity.registrationClosesAt) <= now) blockers.push('REGISTRATION_ENDED');
        else if (Date.parse(activity.registrationOpensAt) > now) blockers.push('REGISTRATION_NOT_OPEN');
        else if (activity.status === 'LIVE' && Date.parse(activity.startTime) <= now) blockers.push('ACTIVITY_STARTED');
    }
    return registrationMessages(activity, blockers).join(' ');
}
