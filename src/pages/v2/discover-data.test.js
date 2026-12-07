import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { includesIgnoreDiacritics } from '../../utils/text-search.js';
import {
    classifyApiError,
    canJoinClub,
    createCuratedClubSet,
    createRequestGate,
    filterClubDirectory,
    findClubIdByCode,
    mapClubDirectoryEntry,
    mapClubPublicDetail,
    orderDirectoryCategories,
    paginateClubDirectory,
} from './discover-data.js';

test('directory adapter exposes only the V2 card model and preserves unavailable recruitment state', () => {
    const mapped = mapClubDirectoryEntry({
        id: 7,
        code: 'F-CODE',
        name: 'F-Code',
        category: 'TECHNOLOGY',
        description: 'Programming club',
        logoUrl: 'https://cdn.example.edu/f-code.png',
        members: [{ userId: 'private', fullName: 'Private Student' }],
    });
    assert.equal(mapped.id, '7');
    assert.equal(mapped.destination, '/clubs/F-CODE');
    assert.equal(mapped.category, 'Công nghệ');
    assert.equal(mapped.logoUrl, 'https://cdn.example.edu/f-code.png');
    assert.equal(mapped.hasRecruitmentStatus, false);
    assert.equal(mapped.isRecruiting, null);
    assert.equal('members' in mapped, false);
});

test('club detail resolves a route code to the numeric API identifier', () => {
    const directory = {
        items: [
            { id: 7, code: 'F-CODE' },
            { id: 9, code: 'F-STYLE' },
        ],
    };
    assert.equal(findClubIdByCode(directory, 'f-code'), 7);
    assert.equal(findClubIdByCode(directory, 'missing'), null);
});

test('a recruitment CTA is available only to viewers without club access', () => {
    assert.equal(canJoinClub({ isRecruiting: true, viewerRelationship: 'NONE' }), true);
    assert.equal(canJoinClub({ isRecruiting: true, viewerRelationship: 'MEMBER' }), false);
    assert.equal(canJoinClub({ isRecruiting: false, viewerRelationship: 'NONE' }), false);
});

test('directory criteria combine query, category, and recruitment with AND semantics', () => {
    const entries = [
        mapClubDirectoryEntry({ id: 'a', name: 'Alpha Code', category: 'TECHNOLOGY', isRecruiting: true }),
        mapClubDirectoryEntry({ id: 'b', name: 'Alpha Art', category: 'ARTS', isRecruiting: true }),
        mapClubDirectoryEntry({ id: 'c', name: 'Closed Code', category: 'TECHNOLOGY', isRecruiting: false }),
    ];
    assert.deepEqual(
        filterClubDirectory(entries, { query: 'code', category: 'Công nghệ', recruitingOnly: true }).map(
            (club) => club.id,
        ),
        ['a'],
    );
});

test('directory filter keeps the catch-all category last', () => {
    assert.deepEqual(orderDirectoryCategories(['Học thuật', 'Khác', 'Thể thao']), ['Học thuật', 'Thể thao', 'Khác']);
});

test('detail adapter strips roster data and maps viewer-scoped access', () => {
    const detail = mapClubPublicDetail(
        { id: 'a', name: 'Alpha', members: [{ userId: 'private' }], contactEmail: 'club@example.edu' },
        [{ clubId: 'a', isApprovedMember: true }],
    );
    assert.equal(detail.viewerRelationship, 'MEMBER');
    assert.equal(detail.contact.email, 'club@example.edu');
    assert.equal('members' in detail, false);
});

test('request gate rejects stale request identities', () => {
    const gate = createRequestGate();
    const first = gate.next();
    const second = gate.next();
    assert.equal(gate.isCurrent(first), false);
    assert.equal(gate.isCurrent(second), true);
    gate.invalidate();
    assert.equal(gate.isCurrent(second), false);
});

test('error outcomes remain distinct', () => {
    assert.equal(classifyApiError({ status: 401 }), 'unauthorized');
    assert.equal(classifyApiError({ status: 403 }), 'forbidden');
    assert.equal(classifyApiError({ status: 404 }), 'not-found');
    assert.equal(classifyApiError(new Error('offline')), 'error');
});

test('curated fallback is deterministic and explicitly based on permitted entries', () => {
    const entries = ['Zulu', 'Alpha', 'Beta'].map((name) => mapClubDirectoryEntry({ id: name, name }));
    assert.deepEqual(
        createCuratedClubSet(entries, 2).map((club) => club.name),
        ['Alpha', 'Beta'],
    );
});

test('club directory pagination returns six clubs per page and clamps invalid pages', () => {
    const entries = Array.from({ length: 13 }, (_, index) => ({ id: String(index + 1) }));
    assert.deepEqual(
        paginateClubDirectory(entries, 2).items.map((club) => club.id),
        ['7', '8', '9', '10', '11', '12'],
    );
    assert.equal(paginateClubDirectory(entries, 99).currentPage, 3);
    assert.equal(paginateClubDirectory(entries, 3).items.length, 1);
    assert.equal(paginateClubDirectory(entries, 1, 12).items.length, 12);
});

test('ClubHub routes and discovery have no demo entry points', () => {
    const productionFiles = [
        'discovery-page/DiscoveryPage.jsx',
        'all-clubs-page/AllClubsPage.jsx',
        'club-detail-page/ClubDetailPage.jsx',
        'V2App.jsx',
    ];
    for (const file of productionFiles) {
        const source = readFileSync(new URL(file, import.meta.url), 'utf8');
        assert.doesNotMatch(source, /DemoContext|DemoApp|\.\/model|UI LAB|\/v2\/demo|ClubGovernancePreview/);
    }
});

test('production routing has dedicated all-clubs and club-detail pages', () => {
    const routes = readFileSync(new URL('V2App.jsx', import.meta.url), 'utf8');
    assert.match(routes, /<Route index element={<DiscoverPage/);
    assert.match(routes, /path="clubs"/);
    assert.match(routes, /path="my-clubs"/);
    assert.match(routes, /path="my-schedule"/);
    assert.match(routes, /path="recommended"/);
    assert.match(routes, /path="clubs\/:clubCode"/);
    assert.match(routes, /AllClubsPage/);
    assert.doesNotMatch(routes, /RecommendedClubsPage/);

    assert.match(routes, /<LeftRail user={user}/);
    assert.match(routes, /<main id="v2-main"/);
    assert.match(routes, /<Footer \/>/);
    assert.doesNotMatch(routes, /DiscoverShell|DiscoverRail/);
});

test('production left rail is V2-local, production-routed, and accessible', () => {
    const app = readFileSync(new URL('V2App.jsx', import.meta.url), 'utf8');
    const rail = readFileSync(new URL('../../components/v2/common/leftrail/LeftRail.jsx', import.meta.url), 'utf8');
    const accountSection = readFileSync(
        new URL('../../components/v2/common/leftrail/RailAccountSection.jsx', import.meta.url),
        'utf8',
    );
    const railStyles = readFileSync(
        new URL('../../components/v2/common/leftrail/LeftRail.scss', import.meta.url),
        'utf8',
    );

    assert.match(app, /import LeftRail from '..\/..\/components\/v2\/common\/leftrail\/LeftRail'/);
    assert.match(rail, /to="\/"/);
    assert.match(rail, /'\/clubs'/);
    assert.match(accountSection, /useHeaderNotifications/);
    assert.match(rail, /aria-expanded/);
    assert.match(accountSection, /aria-controls="v2-rail-notification-popover"/);
    assert.match(rail, /Của tôi/);
    assert.match(rail, /Lịch trình/);
    assert.match(rail, /'\/my-clubs'/);
    assert.match(rail, /'\/my-schedule'/);
    assert.match(rail, /aria-controls="v2-left-rail-personal-nav"/);
    assert.match(accountSection, /event\.key === 'Escape'/);
    assert.match(accountSection, /<NotificationPopover/);
    const notificationPanel = readFileSync(new URL('../../components/v2/common/leftrail/NotificationPopover.jsx', import.meta.url), 'utf8');
    assert.match(notificationPanel, /aria-label="Đóng thông báo"/);
    assert.match(accountSection, /navigate\('\/logout'\)/);
    assert.doesNotMatch(rail, /DemoContext|NotificationContext|fixture|\/v2\/demo/);
    assert.doesNotMatch(rail, /className="[^"]*dx-/);
    assert.match(rail, /className="v2-left-rail"/);
    assert.match(railStyles, /\.v2-rail-notification-popover/);
    assert.match(railStyles, /bottom: 18px/);
    assert.doesNotMatch(railStyles, /\.dx-/);
});

test('production Discover composes the complete discovery layout', () => {
    const page = readFileSync(new URL('discovery-page/DiscoveryPage.jsx', import.meta.url), 'utf8');
    for (const component of ['DiscoverHero', 'DirectoryFilters', 'DirectoryPagination', 'ClubCard', 'BottomCallout']) {
        assert.match(page, new RegExp(component));
    }
    assert.match(page, /PAGE_SIZE = 6/);
    assert.match(page, /MAX_PAGES = 3/);
    assert.match(page, /showRecruiting={false}/);
    assert.match(page, /CLB dành cho bạn/);

    const allClubsPage = readFileSync(new URL('all-clubs-page/AllClubsPage.jsx', import.meta.url), 'utf8');
    assert.match(allClubsPage, /PAGE_SIZE = 12/);
    assert.match(allClubsPage, /onlyRecruiting/);

    const layout = readFileSync(new URL('../../components/v2/DiscoveryLayout.jsx', import.meta.url), 'utf8');
    const filters = readFileSync(
        new URL('../../components/v2/directory-filter/DirectoryFilters.jsx', import.meta.url),
        'utf8',
    );
    const card = readFileSync(new URL('../../components/v2/club-card/ClubCard.jsx', import.meta.url), 'utf8');
    assert.match(card, /ClubCardMedia/);
    assert.doesNotMatch(card, /ClubArt/);
    assert.match(layout, /failedUrl === club\.logoUrl/);
    assert.match(layout, /onError/);
    assert.match(layout, /return <ClubArt club={club} hero={hero} \/>/);
    assert.match(layout, /to="\/clubs"/);
    for (const className of [
        'v2-discovery-hero',
        'v2-discovery-strip',
        'v2-discovery-bottom-callout',
        'v2-filter-bar',
        'v2-directory-label',
        'v2-club-card',
    ]) {
        assert.equal(
            `${layout}${filters}${card}`.includes(className),
            true,
            `${className} must remain available in production`,
        );
    }

    const productionStyles = readFileSync(new URL('../../components/v2/DiscoveryLayout.scss', import.meta.url), 'utf8');
    assert.match(productionStyles, /\.v2-discovery-hero/);
});

test('every production availability outcome has a distinct presentation', () => {
    const states = readFileSync(new URL('../../components/v2/PageState.jsx', import.meta.url), 'utf8');
    for (const status of ['loading', 'empty', 'forbidden', 'unauthorized', 'not-found', 'error']) {
        assert.match(states, new RegExp(`['\"]?${status}['\"]?\\s*:`));
    }
    assert.match(states, /onRetry/);
});

test('Vietnamese diacritic-insensitive club filter matches accentless queries and đ/Đ', () => {
    const entries = [
        { id: '1', code: 'FU-BOOK', name: 'Câu lạc bộ Đọc sách', category: 'Học thuật', description: 'Chia sẻ sách hay' },
        { id: '2', code: 'GREEN', name: 'Ngày xanh FPTU', category: 'Cộng đồng', description: 'Hoạt động môi trường' },
    ];
    assert.deepEqual(
        filterClubDirectory(entries, { query: 'doc sach' }).map((entry) => entry.code),
        ['FU-BOOK'],
    );
    assert.deepEqual(
        filterClubDirectory(entries, { query: 'Ngay xanh' }).map((entry) => entry.code),
        ['GREEN'],
    );
    assert.equal(includesIgnoreDiacritics('Hội thảo Định hướng', 'dinh huong'), true);
});
