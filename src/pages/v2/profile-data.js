import { normalizeInitialsDesign, DEFAULT_INITIALS_DESIGN } from '../../components/media/initials-design.js';
import { getAvatarFrames } from './profile-page/cover-cosmetics.js';
import { useCallback, useEffect, useRef, useState } from 'react';
import { isPaletteColor } from '../../components/media/color-palette.js';
import { formatBirthDate, parseBirthDate } from './profile-date.js';
import { getCoverColors, getCoverShapes, canUseCoverItem, readCoverInventory } from './profile-page/cover-cosmetics.js';

import { normalizeCoverTransform, normalizeCoverText, normalizeShapeHsl } from './profile-page/cover-design.js';
import { usePublicMediaRevision } from '../../services/use-public-media-revision.js';
import { canonicalProfileSnapshot, selfProfilePatch } from '../../services/self-profile-contract.js';
import { loadProfileActivityStats, rankProfileClubs } from './profile-page/profile-club-ranking.js';

export const PROFILE_STORAGE_VERSION = 1;
const MAX_DISPLAY_NAME = 120;
const MAX_HEADLINE = 160;
const MAX_ABOUT = 2000;
const MAX_LIST_ITEMS = 30;
const MAX_LIST_ITEM_LENGTH = 100;
const PHONE_NUMBER_PATTERN = /^[0-9+ ()-]{1,20}$/;

const clone = (value) => structuredClone(value);
const accountIdentity = (user) => {
    const identity = user?.id ?? user?.email;
    return identity === undefined || identity === null || identity === '' ? '' : String(identity);
};
const text = (value, fallback = '') => String(value ?? fallback).trim();

function initials(value) {
    const result = text(value)
        .split(/\s+/)
        .filter(Boolean)
        .map((word) => word[0])
        .join('')
        .slice(0, 2)
        .toUpperCase();
    return result || 'SV';
}

function normalizeList(value, field) {
    const values = Array.isArray(value) ? value : typeof value === 'string' ? value.split(',') : [];
    if (values.length > MAX_LIST_ITEMS) throw new Error(`${field} chỉ được có tối đa ${MAX_LIST_ITEMS} mục.`);
    const normalized = [...new Set(values.map((item) => text(item)).filter(Boolean))];
    if (normalized.some((item) => item.length > MAX_LIST_ITEM_LENGTH)) {
        throw new Error(`Mỗi mục ${field.toLowerCase()} tối đa ${MAX_LIST_ITEM_LENGTH} ký tự.`);
    }
    return normalized;
}

function editableProfile(value, fallback, storage = globalThis.localStorage) {
    const displayName = value.displayName === undefined ? fallback.displayName : text(value.displayName);
    const headline = value.headline === undefined ? fallback.headline : text(value.headline);
    const about = value.about === undefined ? fallback.about : text(value.about);
    const skills = value.skills === undefined ? fallback.skills : normalizeList(value.skills, 'Kỹ năng');
    const interests = value.interests === undefined ? fallback.interests : normalizeList(value.interests, 'Sở thích');
    const avatarUrl = value.avatarUrl === undefined ? fallback.avatarUrl : text(value.avatarUrl);
    const avatarMode = value.avatarMode ?? fallback.avatarMode ?? 'image';
    if (!['image', 'default'].includes(avatarMode)) throw new Error('Loại ảnh đại diện không hợp lệ.');
    const avatarDesign = normalizeInitialsDesign(value.avatarDesign, fallback.avatarDesign);
    const avatarFrame = text(value.avatarFrame ?? fallback.avatarFrame ?? 'none');
    const avatarFrameUsePalette = value.avatarFrameUsePalette ?? fallback.avatarFrameUsePalette ?? false;
    const coverShapeUsePalette = value.coverShapeUsePalette ?? fallback.coverShapeUsePalette ?? false;
    if (typeof avatarFrameUsePalette !== 'boolean' || typeof coverShapeUsePalette !== 'boolean')
        throw new Error('Cài đặt bộ màu SVG không hợp lệ.');
    if (!getAvatarFrames(storage).some((frame) => frame.id === avatarFrame))
        throw new Error('Khung ảnh đại diện không hợp lệ.');
    const coverPreset = value.coverPreset === undefined ? fallback.coverPreset : text(value.coverPreset);
    const coverShape = value.coverShape === undefined ? fallback.coverShape || 'petals' : text(value.coverShape);
    const coverBackgroundPaint = value.coverBackgroundPaint ?? fallback.coverBackgroundPaint ?? '';
    if (typeof coverBackgroundPaint !== 'string' || (coverBackgroundPaint && !isPaletteColor(coverBackgroundPaint)))
        throw new Error('Màu nền ảnh bìa không hợp lệ.');
    const coverBackgroundColor =
        coverPreset !== 'custom'
            ? coverPreset
            : text(value.coverBackgroundColor ?? fallback.coverBackgroundColor ?? 'default');
    if (!getCoverColors(storage).some((item) => item.id === coverBackgroundColor))
        throw new Error('Màu nền ảnh bìa không hợp lệ.');

    if (!displayName) throw new Error('Vui lòng nhập tên hiển thị.');
    if (displayName.length > MAX_DISPLAY_NAME) throw new Error(`Tên hiển thị tối đa ${MAX_DISPLAY_NAME} ký tự.`);
    if (headline.length > MAX_HEADLINE) throw new Error(`Tiêu đề tối đa ${MAX_HEADLINE} ký tự.`);
    if (about.length > MAX_ABOUT) throw new Error(`Giới thiệu tối đa ${MAX_ABOUT} ký tự.`);
    if (avatarUrl && (avatarUrl.length > 1000 || !/^https:\/\//i.test(avatarUrl))) {
        throw new Error('Đường dẫn ảnh đại diện không hợp lệ.');
    }
    if (![...getCoverColors(storage).map((item) => item.id), 'custom'].includes(coverPreset)) {
        throw new Error('Mẫu ảnh bìa không hợp lệ.');
    }
    if (!getCoverShapes(storage).some((item) => item.id === coverShape)) throw new Error('Badge ảnh bìa không hợp lệ.');

    return {
        displayName,
        headline,
        about,
        skills,
        interests,
        avatarUrl,
        avatarFrame,
        avatarFrameUsePalette,
        coverShapeUsePalette,
        avatarMode,
        avatarDesign,
        coverPreset,
        coverShape,
        coverBackgroundColor,
        coverBackgroundPaint,
        coverShapeTransform: normalizeCoverTransform(value.coverShapeTransform, fallback.coverShapeTransform),
        coverShapeHsl: normalizeShapeHsl(value.coverShapeHsl, fallback.coverShapeHsl),
        coverText: normalizeCoverText(value.coverText, fallback.coverText),
    };
}

function editablePersonal(value, fallback) {
    const dateOfBirth = value.dateOfBirth === undefined ? fallback.dateOfBirth : text(value.dateOfBirth);
    const phoneNumber = value.phoneNumber === undefined ? fallback.phoneNumber : text(value.phoneNumber);
    const address = value.address === undefined ? fallback.address : text(value.address);

    if (dateOfBirth && !/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth)) {
        throw new Error('Ngày sinh không hợp lệ.');
    }
    if (dateOfBirth) parseBirthDate(formatBirthDate(dateOfBirth));
    if (phoneNumber && !PHONE_NUMBER_PATTERN.test(phoneNumber)) {
        throw new Error('Số điện thoại tối đa 20 ký tự, chỉ gồm chữ số, +, khoảng trắng, dấu ngoặc và dấu gạch ngang.');
    }
    if (address.length > 300) throw new Error('Địa chỉ tối đa 300 ký tự.');

    return { dateOfBirth, phoneNumber, address };
}

function editableAcademic(value, fallback) {
    const fields = {
        campus: ['Campus', 120],
        major: ['Ngành học', 120],
        year: ['Khóa học', 30],
        studentCode: ['Mã sinh viên', 30],
    };
    const academic = { ...fallback };
    for (const [field, [label, limit]] of Object.entries(fields)) {
        academic[field] = value[field] === undefined ? fallback[field] : text(value[field]);
        if (academic[field].length > limit) throw new Error(`${label} tối đa ${limit} ký tự.`);
    }
    return academic;
}

export function profileStorageKey(user) {
    const identity = accountIdentity(user);
    return identity ? `clubhub:v2:profile:${identity}` : null;
}

export function createInitialProfile(user) {
    if (!accountIdentity(user)) throw new Error('Không thể tải hồ sơ khi chưa có tài khoản.');
    const displayName = text(user?.name || user?.fullName, 'Sinh viên FPTU');
    return {
        profile: {
            displayName,
            avatarUrl: text(user?.avatarUrl),
            coverPreset: 'default',
            avatarFrame: 'none',
            avatarMode: 'image',
            avatarDesign: { ...DEFAULT_INITIALS_DESIGN },
            coverShape: 'petals',
            initials: text(user?.avatar, initials(displayName)),
            headline: '',
            about: '',
            interests: [],
            skills: [],
        },
        personal: {
            dateOfBirth: '',
            phoneNumber: '',
            address: '',
        },
        academic: {
            campus: '',
            major: '',
            year: '',
            studentCode: '',
        },
        participations: [],
        summary: {
            clubCount: null,
            activityCount: null,
            recognizedContributionTotal: null,
            contributionRecordCount: null,
            experiencePillars: { current: [], previous: [] },
        },
        evidence: [],
        terms: [],
    };
}

function isPersistedProfile(value) {
    return value?.version === PROFILE_STORAGE_VERSION && value?.profile && typeof value.profile === 'object';
}

function storageFor(storage) {
    if (!storage?.getItem || !storage?.setItem) throw new Error('Bộ nhớ hồ sơ tạm thời hiện chưa khả dụng.');
    return storage;
}

function savedProfileRecord(user, storage) {
    const key = profileStorageKey(user);
    if (!key) return null;
    try {
        const stored = storageFor(storage).getItem(key);
        const value = stored ? JSON.parse(stored) : null;
        return isPersistedProfile(value) ? value : null;
    } catch {
        return null;
    }
}

export function readProfile(user, storage = globalThis.localStorage) {
    const seed = createInitialProfile(user);
    const saved = savedProfileRecord(user, storage);
    if (!saved) return clone(seed);
    try {
        const restored = { ...saved.profile };
        const colors = getCoverColors(storage);
        // Retired local rewards must not discard unrelated profile text or personal fields.
        if (restored.coverPreset !== 'custom' && !colors.some((item) => item.id === restored.coverPreset))
            restored.coverPreset = seed.profile.coverPreset;
        if (!colors.some((item) => item.id === restored.coverBackgroundColor))
            restored.coverBackgroundColor = seed.profile.coverBackgroundColor;
        if (!getCoverShapes(storage).some((item) => item.id === restored.coverShape))
            restored.coverShape = seed.profile.coverShape;
        if (!getAvatarFrames(storage).some((item) => item.id === restored.avatarFrame))
            restored.avatarFrame = seed.profile.avatarFrame;
        return {
            ...seed,
            profile: {
                ...seed.profile,
                ...editableProfile(restored, seed.profile, storage),
            },
            personal: editablePersonal(saved.personal || {}, seed.personal),
            academic: editableAcademic(saved.academic || {}, seed.academic),
        };
    } catch {
        return clone(seed);
    }
}

export function saveProfile(user, patch, storage = globalThis.localStorage) {
    const key = profileStorageKey(user);
    if (!key) throw new Error('Không thể lưu hồ sơ khi chưa có tài khoản.');
    const current = readProfile(user, storage);
    const profile = editableProfile(patch || {}, current.profile, storage);
    const inventory = readCoverInventory(user, storage);
    if (
        !canUseCoverItem('color', profile.coverBackgroundColor, inventory, storage) ||
        !canUseCoverItem('shape', profile.coverShape, inventory, storage)
    ) {
        throw new Error('Bạn cần đổi màu hoặc badge này tại Kho quà của CLB trước khi sử dụng.');
    }
    if (!canUseCoverItem('frame', profile.avatarFrame, inventory, storage))
        throw new Error('Bạn cần đổi khung này tại Kho quà của CLB trước khi sử dụng.');
    const personal = editablePersonal(patch?.personal || {}, current.personal);
    const academic = editableAcademic(patch?.academic || {}, current.academic);
    const record = { version: PROFILE_STORAGE_VERSION, profile, personal, academic, savedAt: new Date().toISOString() };
    storageFor(storage).setItem(key, JSON.stringify(record));
    if (typeof window !== 'undefined')
        window.dispatchEvent(new CustomEvent('clubhub:profile-updated', { detail: { key } }));
    return readProfile(user, storage);
}

export function previewProfile(current, patch) {
    return {
        ...clone(current),
        profile: { ...current.profile, ...editableProfile(patch || {}, current.profile) },
        personal: editablePersonal(patch?.personal || {}, current.personal),
        academic: editableAcademic(patch?.academic || {}, current.academic),
    };
}

export function readProfileFromMemberships(user, memberships, storage = globalThis.localStorage) {
    const current = readProfile(user, storage);
    if (savedProfileRecord(user, storage)) return current;
    if (user?.id === undefined || user?.id === null) return current;
    const own = (Array.isArray(memberships) ? memberships : []).filter(
        (member) => String(member.userId) === String(user.id),
    );
    own.sort(
        (a, b) =>
            String(b.requestedAtUtc || '').localeCompare(String(a.requestedAtUtc || '')) || Number(b.id) - Number(a.id),
    );
    const member = own[0];
    if (!member) return current;
    try {
        return previewProfile(current, {
            displayName: member.fullName || current.profile.displayName,
            about: member.personalInfo || '',
            interests: member.hobbies || [],
            skills: member.skills || [],
            personal: {
                dateOfBirth: member.dateOfBirth || '',
                phoneNumber: member.phoneNumber || '',
                address: member.address || '',
            },
        });
    } catch {
        return current;
    }
}

export function projectOwnMemberProfile(member, user, snapshot) {
    if (member.profileSource === 'user-profile' || !snapshot || !user?.id || String(member.userId) !== String(user.id))
        return member;
    return {
        ...member,
        fullName: snapshot.profile.displayName,
        phoneNumber: snapshot.personal.phoneNumber,
        address: snapshot.personal.address,
        dateOfBirth: snapshot.personal.dateOfBirth,
        hobbies: snapshot.profile.interests.join(', '),
        skills: snapshot.profile.skills.join(', '),
        profileAbout: snapshot.profile.about,
        profileSource: 'local-self',
    };
}

export function mapMemberProfileDetail(detail) {
    const member = { ...detail.member, profileSource: detail.profileSource || 'application-snapshot' };
    const current = detail.currentProfile?.profile;
    if (member.profileSource === 'user-profile' && current) {
        member.hobbies = (current.interests || []).join(', ');
        member.skills = (current.skills || []).join(', ');
        member.profileAbout = current.about || '';
    }
    return member;
}

export function toSharedProfile(snapshot) {
    const shared = clone(snapshot);
    delete shared.personal;
    shared.academic.studentCode = '';
    shared.summary.recognizedContributionTotal = null;
    shared.summary.contributionRecordCount = null;
    shared.evidence = [];
    if (shared.profile.artwork) {
        for (const kind of ['avatar', 'cover']) {
            const entry = shared.profile.artwork[kind];
            if (entry) {
                delete entry.editor;
                delete entry.sourceUrl;
            }
        }
    }
    return shared;
}

export function mapProfileMemberships(rows) {
    if (!Array.isArray(rows)) return [];
    return rows
        .filter((item) => String(item.status).toUpperCase() === 'APPROVED' && item.clubId && item.clubName)
        .map((item) => ({
            clubId: item.clubId,
            clubName: item.clubName,
            clubCode: item.clubCode || item.club?.code || '',
            logoUrl: item.logoUrl || item.clubLogoUrl || item.club?.logoUrl || '',
            role: item.role || 'MEMBER',
        }));
}

export async function loadProfileMemberships(api) {
    return mapProfileMemberships(await api.getMyMemberships());
}

export function useProfileMemberships(api, sessionKey) {
    const mediaRevision = usePublicMediaRevision('club');
    const [result, setResult] = useState({ sessionKey, status: 'loading', data: [] });
    useEffect(() => {
        const controller = new AbortController();
        setResult({ sessionKey, status: 'loading', data: [] });
        Promise.allSettled([loadProfileMemberships(api), loadProfileActivityStats(api, controller.signal)]).then(
            ([memberships, activity]) => {
                if (controller.signal.aborted) return;
                const stats = activity.status === 'fulfilled' ? activity.value : null;
                setResult({
                    sessionKey,
                    status: memberships.status === 'fulfilled' ? 'ready' : 'error',
                    data: memberships.status === 'fulfilled' ? rankProfileClubs(memberships.value, stats) : [],
                    activityCount: stats?.activityCount ?? null,
                });
            },
        );
        return () => controller.abort();
    }, [api, sessionKey, mediaRevision]);
    return result.sessionKey === sessionKey ? result : { status: 'loading', data: [] };
}

export function classifyProfileError(error) {
    if (error?.status === 401) return 'unauthorized';
    if (error?.status === 403) return 'forbidden';
    if (error?.status === 404) return 'empty';
    return 'error';
}

export function createProfileRequestGate() {
    let current = 0;
    return {
        next: (sessionKey) => ({ id: ++current, sessionKey }),
        isCurrent: (request, sessionKey) => request?.id === current && request?.sessionKey === sessionKey,
        invalidate: () => ++current,
    };
}

export function useProfile(user, sessionKey, api) {
    const gate = useRef(null);
    const savingCosmetics = useRef(false);
    const loadedSession = useRef(null);
    if (!gate.current) gate.current = createProfileRequestGate();
    const [version, setVersion] = useState(0);
    const [result, setResult] = useState({ status: 'loading', data: null, error: null });

    useEffect(() => {
        if (!accountIdentity(user)) {
            setResult({ status: 'unauthorized', data: null, error: null });
            return undefined;
        }
        const request = gate.current.next(sessionKey);
        const sameSession = loadedSession.current === sessionKey;
        loadedSession.current = sessionKey;
        setResult((current) =>
            sameSession && current.status === 'populated' ? current : { status: 'loading', data: null, error: null },
        );
        Promise.resolve()
            .then(async () => {
                const [profile, avatarFramePreference] = await Promise.all([
                    api.request('/api/users/me/profile'),
                    api.request('/api/users/me/cosmetics/avatar-frame').catch(() => null),
                ]);
                const snapshot = canonicalProfileSnapshot(user, readProfile(user), profile);
                snapshot.profile.avatarFrame = avatarFramePreference?.frameId || 'none';
                return { ...snapshot, avatarFramePreference };
            })
            .then((data) => {
                if (gate.current.isCurrent(request, sessionKey)) setResult({ status: 'populated', data, error: null });
            })
            .catch((error) => {
                if (gate.current.isCurrent(request, sessionKey))
                    setResult({ status: classifyProfileError(error), data: null, error });
            });
        return () => gate.current.invalidate();
    }, [sessionKey, user, api, version]);

    useEffect(() => {
        const key = profileStorageKey(user);
        const updated = (event) => {
            if (savingCosmetics.current && event.type === 'clubhub:profile-updated') return;
            if (
                key &&
                (event.key === key || event.detail?.key === key || (event.type === 'storage' && event.key === null))
            ) {
                gate.current.invalidate();
                setVersion((value) => value + 1);
            }
        };
        window.addEventListener('storage', updated);
        window.addEventListener('clubhub:profile-updated', updated);
        return () => {
            window.removeEventListener('storage', updated);
            window.removeEventListener('clubhub:profile-updated', updated);
        };
    }, [user]);

    const retry = useCallback(() => setVersion((value) => value + 1), []);
    useEffect(() => {
        const refresh = () => {
            if (document.visibilityState === 'visible' && !savingCosmetics.current) retry();
        };
        window.addEventListener('focus', refresh);
        document.addEventListener('visibilitychange', refresh);
        return () => {
            window.removeEventListener('focus', refresh);
            document.removeEventListener('visibilitychange', refresh);
        };
    }, [retry]);
    const save = useCallback(
        async (patch, expectedVersion = null) => {
            if (!result.data?.version) throw new Error('Hãy tải hồ sơ từ máy chủ trước khi lưu.');
            const snapshot = previewProfile(result.data, patch);
            const request = gate.current.next(sessionKey);
            const wire = selfProfilePatch(result.data, patch);
            if (wire && expectedVersion) wire.expectedVersion = expectedVersion;
            const response = wire
                ? await api.request('/api/users/me/profile', {
                      method: 'PATCH',
                      headers: { 'Idempotency-Key': crypto.randomUUID() },
                      body: JSON.stringify(wire),
                  })
                : null;
            if (!gate.current.isCurrent(request, sessionKey)) throw new Error('Phiên chỉnh sửa hồ sơ đã thay đổi.');
            let avatarFramePreference = result.data.avatarFramePreference;
            if (Object.hasOwn(patch, 'avatarFrame') && avatarFramePreference?.frameId !== patch.avatarFrame) {
                const frameId = snapshot.profile.avatarFrame;
                const current = avatarFramePreference ?? (await api.request('/api/users/me/cosmetics/avatar-frame'));
                avatarFramePreference = await api.request('/api/users/me/cosmetics/avatar-frame', {
                    method: 'PUT',
                    headers: { 'Idempotency-Key': crypto.randomUUID() },
                    body: JSON.stringify({ frameId, expectedVersion: current.version }),
                });
                if (avatarFramePreference?.frameId !== frameId)
                    throw new Error('Máy chủ chưa xác nhận lựa chọn khung.');
            }
            if (!gate.current.isCurrent(request, sessionKey)) throw new Error('Phiên chỉnh sửa hồ sơ đã thay đổi.');
            // Keep the other device-specific presentation settings in the existing profile cache.
            const cosmeticFields = [
                'avatarMode',
                'avatarDesign',
                'avatarFrameUsePalette',
                'coverPreset',
                'coverShape',
                'coverShapeUsePalette',
                'coverBackgroundColor',
                'coverBackgroundPaint',
                'coverShapeTransform',
                'coverShapeHsl',
                'coverText',
            ];
            const cosmetics = Object.fromEntries(
                cosmeticFields
                    .filter((name) => Object.hasOwn(patch, name))
                    .map((name) => [name, snapshot.profile[name]]),
            );
            if (Object.keys(cosmetics).length) {
                // This hook already has the acknowledged server response. Its
                // own synchronous notification must not invalidate this save.
                savingCosmetics.current = true;
                try {
                    saveProfile(user, cosmetics);
                } finally {
                    savingCosmetics.current = false;
                }
            }
            const data = response ? canonicalProfileSnapshot(user, snapshot, response) : snapshot;
            if (avatarFramePreference?.frameId) data.profile.avatarFrame = avatarFramePreference.frameId;
            data.avatarFramePreference = avatarFramePreference;
            setResult({ status: 'populated', data, error: null });
            return data;
        },
        [user, result.data, api, sessionKey],
    );
    return { ...result, retry, save };
}
