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
]);

const workspaceTargets = new Map([
    ['club-reports', 'reports'],
    ['club-activities', 'activities'],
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
    const section = pathname.match(/^\/my-clubs\/[^/]+\/([^/]+)/)?.[1];
    if (section && workspaceTargets.has('club-' + section)) return 'club-' + section;
    const path = pathname.split('/')[1];
    return new Map([
        ['activities', 'activities'],
        ['my-schedule', 'schedule'],
        ['clubs', 'clubs'],
        ['my-clubs', 'clubs'],
        ['personal-experience', 'experience'],
        ['profile', 'profile'],
        ['quests', 'quests'],
    ]).get(path) || 'home';
}

export async function askClubHelp(api, location, question, signal) {
    const currentCode = workspaceCode(location.pathname);
    let clubId = question.clubId;
    if (!clubId && currentCode) {
        const response = await api.getClubs().catch(() => null);
        const clubs = Array.isArray(response) ? response : response?.items || [];
        clubId = clubs.find((club) => String(club.code).toLowerCase() === currentCode.toLowerCase())?.id;
    }
    if (signal.aborted) return;
    return api.request('/api/help/chat', {
        method: 'POST',
        signal,
        body: JSON.stringify({ app: 'clubhub', screen: helpScreen(location.pathname), ...question, clubId }),
    });
}

export async function resolveClubHelpTarget(api, location, button) {
    if (publicTargets.has(button.targetKey)) return publicTargets.get(button.targetKey);

    const section = workspaceTargets.get(button.targetKey);
    if (!section || !Number.isInteger(button.clubId) || button.clubId <= 0) return null;

    const club = await api.getClub(button.clubId);
    if (!club || String(club.id) !== String(button.clubId) || !club.code) return null;

    const path = '/my-clubs/' + encodeURIComponent(club.code) + '/' + section;
    const sameClub = workspaceCode(location.pathname).toLowerCase() === club.code.toLowerCase();
    const semester = sameClub && new URLSearchParams(location.search).get('semester');
    return semester ? workspaceSemesterPath(path, { id: semester }) : path;
}
