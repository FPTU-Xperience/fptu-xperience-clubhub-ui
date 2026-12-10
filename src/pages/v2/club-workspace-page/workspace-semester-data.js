// Temporary development catalog. Production must receive Admin-owned metadata.
export const DEVELOPMENT_WORKSPACE_SEMESTERS = [
    {
        id: 'FA2026',
        label: 'Fall 2026',
        code: 'FA2026',
        year: 2026,
        term: 'FA',
        invitationCode: 'FALL2026',
        isCurrent: true,
        editable: true,
    },
    {
        id: 'SU2026',
        label: 'Summer 2026',
        code: 'SU2026',
        year: 2026,
        term: 'SU',
        invitationCode: 'SUMMER2026',
        isCurrent: false,
        editable: false,
    },
];

export function workspaceSemesterQuery(semester, resource) {
    if (!semester) return {};
    if (resource === 'reports') return semester.reportPeriod ? { period: semester.reportPeriod } : {};
    if (resource === 'activities') {
        const start = Date.parse(semester.startUtc),
            end = Date.parse(semester.endUtc);
        return Number.isFinite(start) && Number.isFinite(end) && start < end
            ? { from: semester.startUtc, to: semester.endUtc }
            : {};
    }
    return {};
}
export const workspaceSemesterKey = (semester) =>
    semester
        ? JSON.stringify([semester.id, semester.startUtc, semester.endUtc, semester.reportPeriod])
        : 'unconfigured';

export const activitySemesterCode = (semester) =>
    semester?.semesterId || semester?.invitationCode || semester?.code || semester?.id || '';

export function isActivityApplicationSemester(semester) {
    const start = Date.parse(semester?.startUtc);
    const end = Date.parse(semester?.endUtc);
    return semester?.isCurrent === true && Number.isFinite(start) && Number.isFinite(end) && start <= end;
}

export function workspaceSemesterForPeriod(semesters, period) {
    const normalized = period?.trim().toLowerCase();
    if (!normalized) return null;
    return semesters.find((semester) =>
        [semester.id, activitySemesterCode(semester), semester.reportPeriod].some(
            (value) => String(value ?? '').toLowerCase() === normalized,
        ),
    ) ?? null;
}

export function workspaceSemesterPath(path, semester) {
    if (!semester?.id) return path;
    const hashAt = path.indexOf('#');
    const hash = hashAt < 0 ? '' : path.slice(hashAt);
    const target = hashAt < 0 ? path : path.slice(0, hashAt);
    const queryAt = target.indexOf('?');
    const pathname = queryAt < 0 ? target : target.slice(0, queryAt);
    const params = new URLSearchParams(queryAt < 0 ? '' : target.slice(queryAt + 1));
    params.set('semester', String(semester.id));
    return `${pathname}?${params}${hash}`;
}
