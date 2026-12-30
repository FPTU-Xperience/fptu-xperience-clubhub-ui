import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { chromium } from 'playwright';
const fixture = 'http://localhost:5173/tests/fixtures/public-tabs.html';
const reuseServer = process.env.ATTENDANCE_REUSE_SERVER === '1';
const server = reuseServer ? null : spawn('node', ['node_modules/vite/bin/vite.js', '--config', 'tests/fixtures/public-tabs.config.mjs', '--host', 'localhost', '--port', '5173', '--strictPort'], { stdio: 'inherit', windowsHide: true });
let browser;
try {
    for (let attempt = 0; attempt < 60; attempt++) {
        try { if ((await fetch(fixture)).ok) break; } catch {}
        await new Promise(resolve => setTimeout(resolve, 1000));
    }
    browser = await chromium.launch({ channel: process.env.ATTENDANCE_BROWSER_CHANNEL || undefined });
    fs.mkdirSync('TestResults/public-tabs', { recursive: true });
    for (const workspaceMode of [false, true]) for (const width of [1440, 390]) {
        const page = await browser.newPage({ viewport: { width, height: 900 } });
        await page.route('**/*', route => new URL(route.request().url()).origin === 'http://localhost:5173'
            ? route.fallback() : route.abort());
        if (reuseServer) {
            await page.route('**/src/context/AuthContext.jsx*', (route) => route.fulfill({
                contentType: 'text/javascript',
                body: fs.readFileSync(new URL('../tests/fixtures/public-tabs-auth.jsx', import.meta.url), 'utf8'),
            }));
        }
        const errors = [];
        page.on('pageerror', error => { errors.push(error.message); console.error('Public tab browser error:', error.message); });
        const counts = { detail: 0, resources: 0, staffing: 0, attendance: 0, sessions: 0, register: 0 };
        let slowNext = false, failNext = false, registered = false, delayedCompleted = false, attendanceOpen = false;
        let staffed = false;
        await page.route('**/__tabs_api/**', async route => {
            const request = route.request();
            const url = new URL(request.url());
            const path = url.pathname.replace('/__tabs_api', '');
            const account = request.headers()['x-test-account'];
            const fulfill = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
            if (path === '/api/activities/1/contest') return fulfill({ activityId: 1, enabled: false, version: '00000000-0000-0000-0000-000000000000', canManage: false });
            if (path === '/api/activities/editorial/activity/1') return fulfill({ body: null, version: null, files: [], canEdit: false });
            if (path === '/api/v2/activities/1') {
                const number = ++counts.detail;
                const slow = slowNext; slowNext = false;
                const fail = failNext; failNext = false;
                const isRegistered = account === 'student-a' && registered;
                if (slow) await new Promise(resolve => setTimeout(resolve, 500));
                if (fail) return route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: 'Temporary failure' }) });
                await fulfill({ id: 1, clubId: 1, clubCode: 'TEST', clubName: 'Test Club', title: 'Snapshot ' + number + ' ' + account,
                    description: 'Current server snapshot', status: 'UPCOMING', isInternal: workspaceMode, isEligible: true,
                    isRegistered, canRegister: !isRegistered, nextAction: isRegistered ? 'VIEW' : 'REGISTER',
                    startTime: '2026-11-13T07:00:00Z', endTime: '2026-11-13T10:00:00Z' });
                if (slow) delayedCompleted = true;
                return;
            }
            if (path.endsWith('/resources')) { counts.resources++; return fulfill({ items: [], availability: 'AVAILABLE', resourceCapabilities: { supportedKinds: ['DOCUMENT', 'MEDIA'], canManage: false, canUpload: false } }); }
            if (path.endsWith('/staffing')) {
                counts.staffing++;
                return fulfill({
                    activityId: 1, version: 1, actions: [], assignments: [], capabilities: {},
                    applicationStatus: 'APPROVED', isPublished: true,
                    publicAssignments: staffed ? [
                        { id: 'host', assignmentKind: 'HOST', displayName: 'Người điều phối', actionName: 'Điều phối' },
                        { id: 'staff', assignmentKind: 'STAFF', displayName: 'Nhân sự chính', actionName: 'Hỗ trợ' },
                    ] : [],
                    recruitment: { title: 'Tuyển nhân sự workshop', status: 'OPEN', positions: staffed ? [
                        { id: 'slot', assignmentKind: 'STAFF', actionName: 'Hỗ trợ workshop', capacity: 2 },
                    ] : [] },
                });
            }
            if (path.endsWith('/my-attendance')) { counts.attendance++; return fulfill({ items: [], total: 0 }); }
            if (path.endsWith('/sessions/operator')) {
                if (account === 'student-a') return fulfill({ message: 'Attendance operator access required' }, 403);
                return fulfill({ activityId: 1, availableSessions: [] });
            }
            if (path.endsWith('/sessions')) {
                if (url.searchParams.get('pageSize') !== '1') counts.sessions++;
                return fulfill({ activityId: 1, items: [], totalPages: 0, attendanceOpen });
            }
            if (path.endsWith('/participants') && request.method() === 'POST') {
                counts.register++;
                assert.deepEqual(request.postDataJSON(), {});
                assert.ok(request.headers()['idempotency-key']);
                await new Promise(resolve => setTimeout(resolve, 100));
                registered = true;
                return fulfill({ success: true });
            }
            throw new Error('Unexpected test request: ' + path);
        });
        const studentOperatorLookup = page.waitForResponse(response =>
            new URL(response.url()).pathname === '/__tabs_api/api/activities/1/sessions/operator');
        await page.goto(fixture + (workspaceMode ? '?workspace=1' : ''), { waitUntil: 'domcontentloaded' });
        const heading = page.locator('.v2-activity-profile-identity h1');
        const nav = page.getByRole('navigation', { name: 'Nội dung hoạt động' });
        const button = page.locator('.v2-activity-profile-registration').getByRole('button', { name: 'Đăng ký tham gia' });
        await heading.filter({ hasText: 'Snapshot 1 student-a' }).waitFor();
        assert.equal(await button.isEnabled(), true);
        assert.equal(await button.count(), 1, 'Registration action lives in the header');
        assert.equal(counts.detail, 1);
        const visit = async (name) => {
            const expected = counts.detail + 1;
            await nav.getByRole('button', { name, exact: true }).click();
            await heading.filter({ hasText: 'Snapshot ' + expected + ' student-a' }).waitFor();
            assert.equal(await nav.getByRole('button', { name, exact: true }).getAttribute('aria-pressed'), 'true');
            assert.equal(counts.detail, expected, 'Exactly one detail refresh per tab transition');
        };
        assert.equal((await studentOperatorLookup).status(), 403);
        const attendanceTab = nav.getByRole('button', { name: 'Điểm danh', exact: true });
        assert.equal(await attendanceTab.count(), 0, 'Attendance is hidden for an unregistered student without operator access');
        await visit('Phân công');
        await page.getByText('Chưa công bố Host.', { exact: true }).waitFor();
        await page.getByText('Chưa công bố staff chính.', { exact: true }).waitFor();
        assert.equal(await nav.getByRole('button', { name: 'Tuyển nhân sự', exact: true }).count(), 0);
        staffed = true;
        for (const tab of ['Tài liệu', 'Media', 'Tài liệu', 'Phân công']) await visit(tab);
        await page.getByRole('heading', { name: 'Người điều phối', exact: true }).waitFor();
        await page.getByRole('heading', { name: 'Nhân sự chính', exact: true }).waitFor();
        for (const tab of ['Tuyển nhân sự', 'Phân công', 'Tuyển nhân sự']) await visit(tab);
        await page.getByRole('heading', { name: 'Hỗ trợ workshop', exact: true }).waitFor();
        assert.equal(counts.staffing, 6, 'The profile checks positions on load and refreshes staffing on each entry');
        assert.equal(await attendanceTab.count(), 0);
        assert.equal(counts.attendance, 0);
        assert.equal(counts.sessions, 0);
        slowNext = true;
        const slowNumber = counts.detail + 1;
        await nav.getByRole('button', { name: 'Tài liệu', exact: true }).click();
        await page.waitForFunction(() => document.querySelector('.v2-activity-profile-content')?.textContent.includes('Đang'));
        await nav.getByRole('button', { name: 'Media', exact: true }).click();
        await heading.filter({ hasText: 'Snapshot ' + (slowNumber + 1) + ' student-a' }).waitFor();
        while (!delayedCompleted) await new Promise(resolve => setTimeout(resolve, 25));
        assert.equal(await heading.textContent(), 'Snapshot ' + (slowNumber + 1) + ' student-a', 'Slow old tab response cannot overwrite the current snapshot');
        assert.equal(await nav.getByRole('button', { name: 'Media', exact: true }).getAttribute('aria-pressed'), 'true');
        failNext = true;
        await nav.getByRole('button', { name: 'Tài liệu', exact: true }).click();
        await page.getByRole('button', { name: 'Thử lại', exact: true }).click();
        await nav.getByRole('button', { name: 'Tài liệu', exact: true }).waitFor();
        assert.equal(await nav.getByRole('button', { name: 'Tài liệu', exact: true }).getAttribute('aria-pressed'), 'true', 'Retry preserves selected tab');
        const afterRegister = counts.detail + 1;
        await button.evaluate(el => { el.click(); el.click(); });
        await page.getByRole('button', { name: 'Đã đăng ký', exact: true }).waitFor();
        await heading.filter({ hasText: 'Snapshot ' + afterRegister + ' student-a' }).waitFor();
        await page.waitForFunction(() => document.querySelector('.v2-student-activity-actions button')?.disabled);
        assert.equal(counts.register, 1, 'Double press only submits once');
        const settled = counts.detail;
        await page.waitForTimeout(300);
        assert.equal(counts.detail, settled, 'No idle polling');
        await visit('Điểm danh');
        await page.getByRole('heading', { name: 'Phiên điểm danh', exact: true }).waitFor();
        await page.getByRole('heading', { name: 'Lịch sử điểm danh', exact: true }).waitFor();
        await page.getByText('Hoạt động chưa có lịch điểm danh theo phiên.', { exact: true }).waitFor();
        const inactiveQr = page.getByRole('button', { name: 'Tạo mã điểm danh', exact: true });
        assert.equal(await inactiveQr.count(), 0, 'An activity with no sessions has no QR issuance control');
        assert.equal(counts.attendance, 1);
        assert.ok(counts.sessions >= 1);
        attendanceOpen = true;
        await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
        await nav.getByRole('button', { name: 'Điểm danh Đang mở', exact: true }).waitFor();
        attendanceOpen = false;
        await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
        await nav.getByRole('button', { name: 'Điểm danh', exact: true }).waitFor();
        slowNext = true;
        delayedCompleted = false;
        await nav.getByRole('button', { name: 'Media', exact: true }).click();
        await page.getByRole('button', { name: 'Đổi tài khoản kiểm thử' }).click();
        await heading.filter({ hasText: 'student-b' }).waitFor();
        while (!delayedCompleted) await new Promise(resolve => setTimeout(resolve, 25));
        assert.ok(!(await heading.textContent()).includes('student-a'), 'A different account cannot retain old activity state');
        await page.getByRole('button', { name: 'Đăng ký tham gia', exact: true }).waitFor();
        await attendanceTab.click();
        await page.getByText('Chưa có phiên điểm danh đang mở.', { exact: true }).waitFor();
        assert.equal(await page.getByRole('heading', { name: 'Phiên điểm danh', exact: true }).count(), 0,
            'An unregistered operator sees the organizer controls without the participant session panel');
        assert.equal(await page.locator('body').evaluate(el => el.scrollWidth > innerWidth + 1), false, 'No horizontal overflow');
        await page.screenshot({ path: 'TestResults/public-tabs/' + (workspaceMode ? 'internal-' : 'public-') + width + '.png', fullPage: true });
        assert.deepEqual(errors, []);
        await page.close();
    }
    console.log('PUBLIC_ACTIVITY_TABS_OK: tab refresh, stale response handling, retry, account isolation, registration, student/operator attendance, desktop/mobile');
} finally { await browser?.close(); server?.kill(); }
