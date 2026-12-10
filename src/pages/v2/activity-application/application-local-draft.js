export function applicationDraftKey(userId, clubId, semesterId, applicationId) {
    if (!userId || !clubId || !semesterId) return null;
    return `fptux:activity-draft:${[userId, clubId, semesterId, applicationId || 'new'].map(encodeURIComponent).join(':')}`;
}

export function readApplicationDraft(key) {
    if (!key) return null;
    try {
        const saved = JSON.parse(window.localStorage.getItem(key));
        return saved?.draft && Array.isArray(saved.draft.actions) && Array.isArray(saved.draft.staffing)
            ? saved : null;
    } catch {
        return null;
    }
}

export function writeApplicationDraft(key, value) {
    if (!key) return false;
    try {
        if (value) window.localStorage.setItem(key, JSON.stringify(value));
        else window.localStorage.removeItem(key);
        return true;
    } catch {
        return false;
    }
}
