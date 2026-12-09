import { useCallback, useEffect, useRef, useState } from 'react';
import { watchNotificationInbox } from '../../services/notification-stream.js';

const firstDefined = (...values) => values.find((value) => value !== undefined && value !== null);
const MAX_HEADER_NOTIFICATIONS = 6;

export function mapHeaderNotification(raw = {}) {
    if (!raw || typeof raw !== 'object') return null;
    const id = firstDefined(raw.id, raw.notificationId);
    if (id === undefined || id === null || id === '') return null;
    return {
        id: String(id),
        title: String(firstDefined(raw.title, raw.subject, 'Cập nhật mới')),
        message: String(firstDefined(raw.message, raw.content, '')),
        createdAt: String(firstDefined(raw.createdAtUtc, raw.createdAt, raw.createdOn, '')),
        isRead: Boolean(firstDefined(raw.isRead, false)),
        ...(typeof raw.targetPath === 'string' &&
            /^\/(?:activit(?:y|ies)\/[1-9]\d*|club\/[1-9]\d*|reports\/[1-9]\d*|personal-experience|my-clubs(?:\?section=(?:applications|nominations))?)$/.test(raw.targetPath)
            ? { targetPath: raw.targetPath } : {}),
    };
}

export function unwrapHeaderNotifications(value) {
    if (Array.isArray(value)) return value;
    return [value?.items, value?.content, value?.data].find(Array.isArray) || [];
}

export function selectHeaderNotifications(value) {
    return unwrapHeaderNotifications(value)
        .map(mapHeaderNotification)
        .filter(Boolean)
        .sort((left, right) => {
            const leftTime = Date.parse(left.createdAt);
            const rightTime = Date.parse(right.createdAt);
            if (Number.isNaN(leftTime) || Number.isNaN(rightTime)) return 0;
            return rightTime - leftTime;
        })
        .slice(0, MAX_HEADER_NOTIFICATIONS);
}

export function classifyHeaderNotificationError(error) {
    if (error?.status === 401) return 'unauthorized';
    if (error?.status === 403) return 'forbidden';
    if (error?.status === 404) return 'unavailable';
    return 'error';
}

export function createHeaderRequestGate() {
    let current = 0;
    return {
        next(sessionKey) {
            current += 1;
            return { id: current, sessionKey };
        },
        isCurrent(request, sessionKey) {
            return request?.id === current && request?.sessionKey === sessionKey;
        },
        invalidate() {
            current += 1;
        },
    };
}

// Share an in-flight preload across StrictMode and rail remounts. Cache only briefly.
const notificationRequests = new WeakMap();
export function loadHeaderNotifications(api, sessionKey, refresh = false) {
    if (typeof api?.getNotificationInbox !== 'function' && typeof api?.getNotifications !== 'function')
        return Promise.reject({ status: 404 });
    let cache = notificationRequests.get(api);
    if (!cache) { cache = new Map(); notificationRequests.set(api, cache); }
    const existing = cache.get(sessionKey);
    if (existing && (!refresh || existing.pending) && (existing.pending || Date.now() - existing.createdAt < 30000)) return existing.promise;
    const entry = { pending: true, createdAt: Date.now() };
    entry.promise = Promise.resolve().then(() => typeof api.getNotificationInbox === 'function'
        ? api.getNotificationInbox(sessionKey) : api.getNotifications(false)).finally(() => { entry.pending = false; });
    cache.set(sessionKey, entry);
    entry.promise.catch(() => { if (cache.get(sessionKey) === entry) cache.delete(sessionKey); });
    return entry.promise;
}

export function useHeaderNotifications(api, sessionKey) {
    const [isOpen, setIsOpen] = useState(false);
    const [result, setResult] = useState({ status: 'idle', data: [], error: null });
    const [mutation, setMutation] = useState(null);
    const actionInFlight = useRef(null);
    const refreshRef = useRef(null);

    useEffect(() => {
        setIsOpen(false);
        if (!sessionKey) return undefined;
        let active = true;
        let loading = false;
        let queued = false;
        setResult({ sessionKey, status: 'loading', data: [], error: null });
        const reload = async (force = true) => {
            if (loading) { queued = true; return; }
            loading = true;
            try {
                const value = await loadHeaderNotifications(api, sessionKey, force);
                if (!active) return;
                if (!Array.isArray(value) && ![value?.items, value?.content, value?.data].some(Array.isArray))
                    throw new Error('Invalid notification inbox response');
                const data = selectHeaderNotifications(value);
                const unreadCount = Number.isSafeInteger(value?.unreadCount) && value.unreadCount >= 0
                    ? value.unreadCount : unwrapHeaderNotifications(value).filter((row) => row && !row.isRead).length;
                setResult({ sessionKey, status: data.length ? 'populated' : 'empty', data, unreadCount, legacy: value?.legacy });
            } catch (error) {
                if (!active) return;
                const status = classifyHeaderNotificationError(error);
                setResult((previous) => status === 'error' && (previous.status === 'populated' || previous.status === 'empty')
                    ? { ...previous, refreshError: true } : { sessionKey, status, data: [], error });
            } finally {
                loading = false;
                if (active && queued) {
                    queued = false;
                    void reload();
                }
            }
        };
        refreshRef.current = reload;
        void reload(false);
        const stop = typeof api?.openNotificationStream === 'function'
            ? watchNotificationInbox((signal) => api.openNotificationStream(signal), reload) : undefined;
        return () => {
            active = false;
            refreshRef.current = null;
            actionInFlight.current = null;
            stop?.();
        };
    }, [api, sessionKey]);

    const open = useCallback(() => setIsOpen(true), []);
    const close = useCallback(() => setIsOpen(false), []);
    const retry = useCallback(() => { void refreshRef.current?.(); }, []);
    const current = result.sessionKey === sessionKey ? result : { status: sessionKey ? 'loading' : 'unauthorized', data: [], error: null };
    const markRead = async (id) => {
        if (actionInFlight.current?.sessionKey === sessionKey || current.legacy) return;
        const operation = { sessionKey };
        actionInFlight.current = operation;
        setMutation({ sessionKey, busy: true });
        try {
            await api.markInboxRead(id);
            notificationRequests.get(api)?.delete(sessionKey);
            if (actionInFlight.current === operation) retry();
        } catch {
            if (actionInFlight.current === operation)
                setMutation({ sessionKey, error: 'Không thể cập nhật trạng thái đã đọc. Vui lòng thử lại.' });
        } finally {
            if (actionInFlight.current === operation) {
                actionInFlight.current = null;
                setMutation((value) => value?.sessionKey === sessionKey ? { ...value, busy: false } : value);
            }
        }
    };

    return { ...current, isOpen, open, close, retry, unreadCount: current.unreadCount ?? 0,
        markRead, mutation: mutation?.sessionKey === sessionKey ? mutation : null };
}
