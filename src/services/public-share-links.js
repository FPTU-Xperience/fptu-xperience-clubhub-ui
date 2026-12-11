const defaultOrigin = 'https://fptux-clubhub-ui.pages.dev';

function shareUrl(path, origin) {
    try {
        const configured = new URL(origin);
        if (configured.protocol === 'https:' && !configured.username && !configured.password)
            return new URL(path, configured.origin);
    } catch {
        // Local builds share the deployed site by default.
    }
    return new URL(path, defaultOrigin);
}

export function publicShareLink(kind, id, origin = defaultOrigin) {
    if (kind !== 'club' && kind !== 'activity') return null;
    if (!/^[1-9]\d*$/.test(String(id)) || !Number.isSafeInteger(Number(id))) return null;
    return shareUrl(`/${kind}/${id}`, origin).href;
}

export function checkInShareLink(activityId, code, origin = defaultOrigin, flow) {
    const url = shareUrl(`/checkin/${encodeURIComponent(activityId)}`, origin);
    url.searchParams.set('code', code);
    if (flow === 'online' || flow === 'self') url.searchParams.set('flow', flow);
    return url.href;
}

export const isAttendanceCode = (code) => typeof code === 'string' && /^[A-Za-z0-9_-]{43}$/.test(code);

export function checkInShareCode(text, origin = defaultOrigin) {
    let url;
    try { url = new URL(text); } catch { return null; }
    const path = /^\/checkin\/([1-9]\d*)$/.exec(url.pathname);
    if (!path) return null;
    const activityId = Number(path[1]);
    const codes = url.searchParams.getAll('code');
    if (![shareUrl('/', origin).origin, defaultOrigin].includes(url.origin) || url.username || url.password || url.hash ||
        !Number.isSafeInteger(activityId) || codes.length !== 1 || !isAttendanceCode(codes[0])) {
        throw new Error('Liên kết điểm danh không hợp lệ. Hãy quét lại mã QR của ban tổ chức.');
    }
    return { activityId, code: codes[0] };
}

export function checkInSharePayload(text, origin = defaultOrigin) {
    try {
        const url = new URL(text);
        if (url.origin === shareUrl('/checkin', origin).origin && url.pathname === '/checkin' &&
            !url.username && !url.password) {
            const payload = new URLSearchParams(url.hash.slice(1)).get('qr');
            if (payload) return payload;
        }
    } catch {
        // The original attendance QR is JSON.
    }
    return text;
}
