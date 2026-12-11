import { workspaceSemesterPath } from '../../pages/v2/club-workspace-page/workspace-semester-data.js';

const publicTargets = new Map([
    ['activities', '/activities'],
    ['schedule', '/my-schedule'],
    ['clubs', '/clubs'],
    ['my-clubs', '/my-clubs'],
    ['club-formation', '/my-clubs?section=formation'],
    ['declarations', '/personal-experience'],
    ['profile', '/profile'],
    ['quests', '/quests'],
    ['study-schedule', '/study-schedule'],
    ['home', '/'],
]);

const workspaceTargets = new Map([
    ['club-home', ''],
    ['club-reports', 'reports'],
    ['club-activities', 'activities'],
    ['club-contributions', 'quests'],
    ['club-declarations', 'student-declarations'],
    ['club-finance', 'finance'],
    ['club-page', 'club-page'],
    ['club-members', 'members'],
    ['club-gifts', 'gifts'],
    ['club-points', 'points'],
]);

function workspaceCode(pathname) {
    const segment = pathname.match(/^\/my-clubs\/([^/]+)/)?.[1];
    try {
        return segment ? decodeURIComponent(segment) : '';
    } catch {
        return '';
    }
}

function helpScreen(pathname) {
    const workspace = pathname.match(/^\/my-clubs\/[^/]+(?:\/([^/]+))?/);
    const section = workspace?.[1];
    if (workspace) {
        if (section === 'quests' || section === 'contributions') return 'club-contributions';
        if (section && workspaceTargets.has('club-' + section)) return 'club-' + section;
        if (section === 'student-declarations') return 'club-declarations';
        return 'club-home';
    }
    if (/^\/activities\/\d+\/?$/.test(pathname)) return 'activity-detail';
    const path = pathname.split('/')[1];
    return new Map([
        ['activities', 'activities'],
        ['my-schedule', 'schedule'],
        ['study-schedule', 'study-schedule'],
        ['clubs', 'clubs'],
        ['my-clubs', 'clubs'],
        ['personal-experience', 'experience'],
        ['profile', 'profile'],
        ['quests', 'quests'],
    ]).get(path) || 'home';
}

export async function askClubHelp(api, location, question, signal) {
    const currentCode = workspaceCode(location.pathname);
    const workspaceElement = globalThis.document?.querySelector('[data-help-workspace]');
    const renderedWorkspace = currentCode && workspaceElement?.dataset.helpWorkspace?.toLowerCase() === currentCode.toLowerCase()
        ? workspaceElement : null;
    let workspaceClubId = Number(renderedWorkspace?.dataset.helpClubId) || undefined;
    if (currentCode && !workspaceClubId) {
        const response = await api.getClubs().catch(() => null);
        const clubs = Array.isArray(response) ? response : response?.items || [];
        workspaceClubId = clubs.find((club) => String(club.code).toLowerCase() === currentCode.toLowerCase())?.id;
    }
    if (signal.aborted) return;
    const screen = helpScreen(location.pathname);
    const activitySegment = location.pathname.match(/^\/my-clubs\/[^/]+\/activities\/([1-9]\d{0,9})\/?$/)?.[1];
    const activityId = Number(activitySegment);
    const params = new URLSearchParams(location.search);
    const selected = params.get('semester');
    const requestedTab = (activitySegment && renderedWorkspace?.querySelector('[data-help-activity-tab]')?.dataset.helpActivityTab)
        || params.get('tab');
    const tab = ['overview', 'rewards', 'schedule', 'attendance', 'contest', 'assignments', 'documents', 'media', 'recruitment', 'recap'].includes(requestedTab)
        ? requestedTab : null;
    let semesterId = workspaceClubId ? renderedWorkspace?.dataset.helpSemester || selected : null;
    if (workspaceClubId && !semesterId) {
        const catalog = await api.request('/api/clubs/' + workspaceClubId + '/workspace-semesters', { signal }).catch(() => null);
        const terms = Array.isArray(catalog?.items) ? catalog.items : [];
        semesterId = (terms.find((term) => term.isCurrent) ?? terms[0])?.id ?? null;
    }
    if (signal.aborted) return;
    return api.request('/api/help/chat', {
        method: 'POST',
        signal,
        body: JSON.stringify({
            app: 'clubhub',
            ...question,
            screen,
            workspaceClubId,
            semesterId,
            screenContext: { activityId: workspaceClubId && activityId <= 2147483647 ? activityId : null, tab },
        }),
    });
}

async function previousWorkspaceSemester(api, clubId, anchorId) {
    const catalog = await api.request('/api/clubs/' + clubId + '/workspace-semesters');
    const terms = Array.isArray(catalog?.items) ? catalog.items : [];
    const anchor = terms.find((term) => String(term.id) === String(anchorId)) ?? terms.find((term) => term.isCurrent);
    const start = Date.parse(anchor?.startUtc);
    if (!Number.isFinite(start)) return null;
    return terms.filter((term) => Date.parse(term.startUtc) < start)
        .sort((left, right) => Date.parse(right.startUtc) - Date.parse(left.startUtc))[0] ?? null;
}

export async function resolveClubHelpTarget(api, location, button) {
    if (publicTargets.has(button.targetKey)) return publicTargets.get(button.targetKey);

    const section = workspaceTargets.get(button.targetKey);
    if (section === undefined || !Number.isInteger(button.clubId) || button.clubId <= 0) return null;

    const club = await api.getClub(button.clubId);
    if (!club || String(club.id) !== String(button.clubId) || !club.code) return null;

    const path = '/my-clubs/' + encodeURIComponent(club.code) + (section ? '/' + section : '');
    const sameClub = workspaceCode(location.pathname).toLowerCase() === club.code.toLowerCase();
    const semester = button.semesterId || (sameClub && new URLSearchParams(location.search).get('semester'));
    if (button.previousSemester) {
        const previous = await previousWorkspaceSemester(api, button.clubId, button.semesterId);
        return previous ? workspaceSemesterPath(path, previous) : null;
    }
    return semester ? workspaceSemesterPath(path, { id: semester }) : path;
}
