import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createServer } from 'vite';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const fixture = `
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import MyClubsPage from '/src/pages/v2/my-clubs-page/MyClubsPage.jsx';
import { PinnedClubsProvider } from '/src/pages/v2/pinned-clubs.jsx';
import ClubPage from '/src/pages/v2/club-workspace-page/tabs/ClubPageTab.jsx';
import '/src/styles/index.scss';
import '/src/pages/v2/V2App.scss';

const user = { id: 100, name: 'Requester', email: 'requester@example.test', campusCode: 'HCM' };
const request = async (path, options = {}) => {
    const response = await fetch('/__formation' + path, {
        ...options,
        headers: { 'Content-Type': 'application/json', ...options.headers },
    });
    const body = await response.json();
    if (!response.ok) throw Object.assign(new Error(body.message), { status: response.status });
    return body;
};
const api = {
    request,
    getMyClubSelection: async () => [],
    getMyMembershipApplications: () => request('/api/clubs/me/membership-applications'),
    getMyClubApplications: () => request('/api/clubs/applications/me'),
    createClubApplication: (body, key) => request('/api/clubs/applications', {
        method: 'POST', body: JSON.stringify(body), headers: { 'Idempotency-Key': key },
    }),
    updateClubApplication: (id, body, key) => request('/api/clubs/applications/' + id, {
        method: 'PUT', body: JSON.stringify(body), headers: { 'Idempotency-Key': key },
    }),
    getClub: (id) => request('/api/clubs/' + id),
    updateClubPublicProfile: (id, body) => request('/api/clubs/' + id + '/public-profile', {
        method: 'PATCH', body: JSON.stringify(body),
    }),
};
window.__TAB_TEST_AUTH__ = { user, api, hasPermission: () => true };

function App() {
    const [workspace, setWorkspace] = useState(false);
    return (
        <MemoryRouter initialEntries={['/my-clubs']}>
            <PinnedClubsProvider accountKey="100" api={api}>
                <main className="v2-app" style={{ display: 'block', maxWidth: 1100, margin: 'auto' }}>
                    <button onClick={() => setWorkspace(true)}>Mở workspace đã duyệt</button>
                    <MyClubsPage api={api} sessionKey="100" />
                    {workspace && <ClubPage manager workspace={{ clubId: 1, name: 'Formation Club' }} />}
                </main>
            </PinnedClubsProvider>
        </MemoryRouter>
    );
}
createRoot(document.getElementById('root')).render(<App />);
`;
const server = await createServer({
    server: { host: 'localhost', port: 5173, strictPort: true, open: false },
    plugins: [
        {
            name: 'formation-fixture',
            enforce: 'pre',
            resolveId(id) {
                if (id === '/__formation.jsx') return '/__formation-virtual.jsx';
            },
            load(id) {
                if (id === '/__formation-virtual.jsx') return fixture;
                const path = id.replaceAll('\\', '/');
                if (path.endsWith('/context/AuthContext.jsx'))
                    return 'export const useAuth=()=>window.__TAB_TEST_AUTH__;export const AuthProvider=({children})=>children;';
            },
            configureServer(vite) {
                vite.middlewares.use(async (req, res, next) => {
                    if (req.url === '/__formation-qa') {
                        res.setHeader('Content-Type', 'text/html');
                        res.end(
                            await vite.transformIndexHtml(
                                '/__formation-qa',
                                '<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><div id="root"></div><script type="module" src="/__formation.jsx"></script></html>',
                            ),
                        );
                        return;
                    }
                    next();
                });
            },
        },
    ],
});
const versions = [
    '11111111-1111-4111-8111-111111111111',
    '22222222-2222-4222-8222-222222222222',
    '33333333-3333-4333-8333-333333333333',
];
let browser;
try {
    await server.listen();
    browser = await chromium.launch();
    fs.mkdirSync('TestResults/formation', { recursive: true });
    for (const width of [1440, 390]) {
        const page = await browser.newPage({ viewport: { width, height: 1000 } });
        page.setDefaultTimeout(25000);
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        let membershipClubName = 'Membership Club';
        let membershipRead;
        let formationRead;
        let application = null,
            submits = 0,
            updates = 0,
            patches = 0,
            firstKey,
            firstBody;
        const club = {
            id: 1,
            code: 'FORM26',
            name: 'Formation Club',
            category: 'TECHNOLOGY',
            description: 'Build together',
            contactEmail: 'requester@example.test',
            contactPhone: '0912345678',
            version: versions[0],
            advisorNeeded: false,
            expectedLocation: '',
            majorEvents: '',
            equipmentNeeds: '',
        };
        await page.route('**/__formation/**', async (route) => {
            const req = route.request(),
                path = new URL(req.url()).pathname.replace('/__formation', '');
            const send = (body, status = 200) =>
                route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
            if (req.method() === 'GET') {
                if (path === '/api/clubs/applications/me') {
                    await formationRead;
                    return send(application ? [application] : []);
                }
                if (path === '/api/clubs/me/membership-applications') {
                    await membershipRead;
                    return send([{ id: 20, clubId: 2, clubName: membershipClubName, status: 'Pending' }]);
                }
                if (path === '/api/clubs/emergency-nominations/me') return send({ items: [], total: 0 });
                if (path === '/api/clubs/1') return send(club);
                if (path === '/api/v2/activities/feed' || path === '/api/v2/activities/contests') {
                    assert.equal(new URL(req.url()).searchParams.get('clubId'), '1');
                    return send({ items: [], page: 1, totalPages: 0, scopeVersion: 'formation-fixture' });
                }
                if (path === '/api/activities/editorial/club/1') return send({ body: null, version: null, files: [], canEdit: true });
                if (path === '/api/clubs/categories') return send([{ code: 'TECHNOLOGY', name: 'Công nghệ' }]);
                throw new Error('Unexpected read ' + path);
            }
            const body = req.postDataJSON();
            if (path === '/api/clubs/applications' || path === '/api/clubs/applications/1') {
                assert.ok(req.headers()['idempotency-key']);
                assert.equal(body.code, 'FORM26');
                for (const key of [
                    'logoUrl',
                    'expectedLocation',
                    'expectedSchedule',
                    'majorEvents',
                    'equipmentNeeds',
                    'advisorNeeded',
                ])
                    assert.equal(Object.hasOwn(body, key), false);
                if (req.method() === 'POST') {
                    submits++;
                    if (submits === 1) {
                        firstKey = req.headers()['idempotency-key'];
                        firstBody = body;
                        return send({ message: 'Retry after temporary outage' }, 503);
                    }
                    assert.equal(req.headers()['idempotency-key'], firstKey);
                    assert.deepEqual(body, firstBody);
                } else {
                    updates++;
                    assert.equal(body.expectedVersion, versions[1]);
                }
                application = {
                    ...body,
                    id: 1,
                    requesterUserId: 100,
                    requesterName: 'Requester',
                    contactEmail: 'requester@example.test',
                    contactPhone: body.founderPhone,
                    campusCode: 'HCM',
                    status: 'Submitted',
                    version: updates ? versions[2] : versions[0],
                };
                return send(application, req.method() === 'POST' ? 201 : 200);
            }
            if (path === '/api/clubs/1/public-profile') {
                patches++;
                assert.equal(body.expectedVersion, club.version);
                assert.equal(body.expectedLocation, 'Campus Hall');
                assert.equal(body.majorEvents, 'Annual festival');
                assert.equal(body.equipmentNeeds, 'Microphones');
                assert.equal(body.advisorNeeded, true);
                assert.equal(body.rules, '## Conduct\nRespect other members.\n\n## Attendance\nRecord attendance honestly.');
                assert.equal(body.membershipRequirements, '## Weekly attendance\nOpen to students who can attend weekly.');
                Object.assign(club, body, { version: versions[2] });
                delete club.expectedVersion;
                return send(club);
            }
            throw new Error('Unexpected mutation ' + path);
        });
        await page.goto('http://localhost:5173/__formation-qa', { waitUntil: 'domcontentloaded' });
        const applicationsSection = page.getByRole('region', { name: 'Đơn của tôi', exact: true });
        const refresh = applicationsSection.getByRole('button', { name: 'Tải lại đơn', exact: true });
        const busyRefresh = refresh.and(page.locator('[aria-busy="true"]'));
        const idleRefresh = refresh.and(page.locator('[aria-busy="false"]'));
        const refreshIcon = refresh.locator('svg');
        const membershipTab = applicationsSection.getByRole('tab', { name: 'Đơn gia nhập CLB', exact: true });
        const formationTab = applicationsSection.getByRole('tab', { name: 'Đơn thành lập CLB', exact: true });
        await applicationsSection.getByText('Membership Club', { exact: true }).waitFor();
        assert.equal(await refresh.textContent(), '');
        assert.equal(await refreshIcon.count(), 1);
        assert.ok(await refresh.evaluate((button) => {
            const rect = button.getBoundingClientRect();
            const bar = button.parentElement.getBoundingClientRect();
            return rect.width === 30 && rect.height === 30 && Math.abs(bar.right - rect.right) <= 1;
        }));
        await refresh.hover();
        assert.notEqual(await refreshIcon.evaluate((icon) => getComputedStyle(icon).animationName), 'none');
        await page.getByRole('button', { name: 'Đăng ký mở CLB', exact: true }).click();
        const dialog = page.getByRole('dialog');
        for (const name of [
            'logoUrl',
            'expectedLocation',
            'expectedSchedule',
            'majorEvents',
            'equipmentNeeds',
            'advisorNeeded',
        ])
            assert.equal(await dialog.locator('[name="' + name + '"]').count(), 0);
        const values = {
            name: 'Formation Club',
            code: 'form26',
            purpose: 'Learn together',
            description: 'Build together',
            founderPhone: '0912345678',
            founderOrganization: 'SE',
            memberOrganization: 'SE',
            mainActivities: 'Workshops',
            activityFrequencyCount: '2',
        };
        for (const [name, value] of Object.entries(values)) await dialog.locator('[name="' + name + '"]').fill(value);
        await dialog.locator('[name="category"]').selectOption('TECHNOLOGY');
        for (const check of await dialog.locator('input[type=checkbox]').all()) await check.check();
        await page.getByRole('button', { name: 'Gửi đơn thành lập', exact: true }).click();
        await page.getByRole('alert').filter({ hasText: 'temporary outage' }).waitFor();
        await page.getByRole('button', { name: 'Gửi đơn thành lập', exact: true }).evaluate((el) => {
            el.click();
            el.click();
        });
        await page.getByRole('dialog').waitFor({ state: 'hidden' });
        assert.equal(submits, 2);
        await page.getByText('Chờ xét duyệt · HCM', { exact: false }).waitFor();
        await page.reload();
        await formationTab.click();
        await page.getByText('Chờ xét duyệt · HCM', { exact: false }).waitFor();
        application.status = 'NeedsRevision';
        application.version = versions[1];
        application.reviewNote = 'Clarify activities';
        membershipClubName = 'Updated Membership Club';
        const delayedFormation = Promise.withResolvers();
        formationRead = delayedFormation.promise;
        await refresh.click();
        await busyRefresh.waitFor();
        assert.equal(await refreshIcon.evaluate((icon) => getComputedStyle(icon).animationIterationCount), 'infinite');
        assert.equal(await formationTab.getAttribute('aria-selected'), 'true');
        await membershipTab.click();
        await applicationsSection.getByText(membershipClubName, { exact: true }).waitFor();
        assert.equal(await busyRefresh.count(), 1);
        delayedFormation.resolve();
        await idleRefresh.waitFor();
        await formationTab.click();
        await page.getByRole('button', { name: 'Bổ sung và gửi lại', exact: true }).click();
        assert.equal(await page.locator('[name="code"]').inputValue(), 'FORM26');
        await page.locator('[name="mainActivities"]').fill('Workshops and mentoring');
        for (const check of await dialog.locator('input[type=checkbox]').all()) await check.check();
        await page.getByRole('button', { name: 'Gửi đơn thành lập', exact: true }).click();
        await dialog.waitFor({ state: 'hidden' });
        assert.equal(updates, 1);
        application.status = 'Approved';
        application.approvedManagerName = 'Selected President';
        await membershipTab.click();
        membershipClubName = 'Final Membership Club';
        const delayedMembership = Promise.withResolvers();
        membershipRead = delayedMembership.promise;
        await refresh.click();
        await busyRefresh.waitFor();
        await applicationsSection.locator('a[href="/my-clubs/FORM26"]').waitFor({ state: 'attached' });
        assert.equal(await busyRefresh.count(), 1);
        delayedMembership.resolve();
        await idleRefresh.waitFor();
        assert.equal(await refreshIcon.evaluate((icon) => getComputedStyle(icon).animationName), 'none');
        await applicationsSection.getByText(membershipClubName, { exact: true }).waitFor();
        assert.equal(await membershipTab.getAttribute('aria-selected'), 'true');
        await formationTab.click();
        await page.getByRole('link', { name: 'Vào Club Workspace', exact: true }).waitFor();
        await page.getByRole('button', { name: 'Mở workspace đã duyệt', exact: true }).click();
        await page.getByRole('button', { name: 'Chỉnh sửa thông tin CLB', exact: true }).click();
        const infoEditor = page.getByRole('dialog', { name: 'Chỉnh sửa thông tin CLB' });
        assert.equal(await infoEditor.getByRole('tab', { name: 'Giới thiệu', exact: true }).getAttribute('aria-selected'), 'true');
        const introduction = infoEditor.getByRole('textbox', { name: 'Giới thiệu CLB', exact: true });
        assert.equal(await introduction.getAttribute('contenteditable'), 'true');
        await infoEditor.getByRole('tab', { name: 'Thông tin bổ sung', exact: true }).click();
        for (const [label, value] of [
            ['Địa điểm sinh hoạt', 'Campus Hall'],
            ['Sự kiện lớn dự kiến', 'Annual festival'],
            ['Thiết bị cần thiết', 'Microphones'],
        ])
            await page.getByLabel(label, { exact: true }).fill(value);
        await page.getByLabel('Nhu cầu cố vấn', { exact: true }).selectOption('true');
        await infoEditor.getByRole('tab', { name: 'Điều kiện và nội quy', exact: true }).click();
        const requirement = infoEditor.getByRole('group', { name: 'Điều kiện 1', exact: true });
        await requirement.getByLabel('Tiêu đề', { exact: true }).fill('Weekly attendance');
        await requirement.getByLabel('Nội dung điều kiện', { exact: true }).fill('Open to students who can attend weekly.');
        const firstRule = infoEditor.getByRole('group', { name: 'Điều 1', exact: true });
        await firstRule.getByLabel('Tiêu đề', { exact: true }).fill('Conduct');
        await firstRule.getByLabel('Nội dung nội quy', { exact: true }).fill('Respect other members.');
        await infoEditor.getByRole('button', { name: 'Thêm điều nội quy', exact: true }).click();
        const secondRule = infoEditor.getByRole('group', { name: 'Điều 2', exact: true });
        await secondRule.getByLabel('Tiêu đề', { exact: true }).fill('Attendance');
        await secondRule.getByLabel('Nội dung nội quy', { exact: true }).fill('Record attendance honestly.');
        await page.getByRole('button', { name: 'Xem trước', exact: true }).click();
        await page.getByRole('button', { name: 'Lưu thay đổi', exact: true }).click();
        await page.getByText('Đã cập nhật thông tin trang CLB.', { exact: true }).waitFor();
        assert.equal(patches, 1);
        await page.reload();
        await page.getByRole('button', { name: 'Mở workspace đã duyệt', exact: true }).click();
        const preview = page.getByRole('article', { name: 'Xem trước trang CLB' });
        await preview.getByRole('tab', { name: 'Giới thiệu', exact: true }).click();
        await preview.getByRole('button', { name: 'Chỉnh sửa giới thiệu', exact: true }).click();
        const aboutEditor = page.getByRole('dialog', { name: 'Chỉnh sửa thông tin CLB' });
        const aboutTab = aboutEditor.getByRole('tab', { name: 'Giới thiệu', exact: true });
        assert.equal(await aboutTab.getAttribute('aria-selected'), 'true');
        const aboutField = aboutEditor.getByRole('textbox', { name: 'Giới thiệu CLB', exact: true });
        assert.equal(await aboutField.getAttribute('contenteditable'), 'true');
        await aboutEditor.getByRole('button', { name: 'Thêm liên kết', exact: true }).waitFor();
        await aboutEditor.getByRole('button', { name: 'Hủy', exact: true }).click();
        await preview.getByRole('tab', { name: 'Điều kiện và nội quy', exact: true }).click();
        await page.getByText('Open to students who can attend weekly.', { exact: true }).waitFor();
        const publishedRules = preview.getByRole('tabpanel', { name: 'Điều kiện và nội quy', exact: true });
        await publishedRules.getByRole('heading', { name: 'Conduct', exact: true }).waitFor();
        await publishedRules.getByText('Record attendance honestly.', { exact: true }).waitFor();
        await publishedRules.getByRole('button', { name: 'Chỉnh sửa nội quy', exact: true }).click();
        const rulesEditor = page.getByRole('dialog', { name: 'Chỉnh sửa thông tin CLB' });
        assert.equal(await rulesEditor.getByRole('tab', { name: 'Điều kiện và nội quy', exact: true }).getAttribute('aria-selected'), 'true');
        assert.equal(await rulesEditor.getByRole('group', { name: 'Điều 2', exact: true }).getByLabel('Tiêu đề', { exact: true }).inputValue(), 'Attendance');
        await rulesEditor.getByRole('button', { name: 'Xóa điều 2', exact: true }).click();
        assert.equal(await rulesEditor.getByRole('group', { name: 'Điều 2', exact: true }).count(), 0);
        await rulesEditor.getByRole('button', { name: 'Hủy', exact: true }).click();
        await page.getByText('Thông tin phục vụ vận hành CLB', { exact: true }).click();
        await page.getByText('Thiết bị cần thiết: Microphones', { exact: true }).waitFor();
        await page.screenshot({ path: 'TestResults/formation/workspace-' + width + '.png', fullPage: true });
        assert.deepEqual(errors, []);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
        await page.close();
    }
    console.log(
        'FORMATION_BROWSER_OK: submission, revision, shared refresh from both tabs, and approved workspace editing at 1440/390. API isolated.',
    );
} finally {
    await browser?.close();
    await server.close();
}
