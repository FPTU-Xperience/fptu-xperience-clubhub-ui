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

export function checkInShareLink(activityId, payload, origin = defaultOrigin) {
    const url = shareUrl('/checkin', origin);
    url.searchParams.set('activityId', String(activityId));
    url.hash = `qr=${encodeURIComponent(payload)}`;
    return url.href;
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
