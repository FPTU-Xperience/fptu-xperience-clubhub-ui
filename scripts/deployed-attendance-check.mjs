import assert from 'node:assert/strict';
import fs from 'node:fs';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.ATTENDANCE_BASE_URL || 'https://fptux-clubhub-ui.pages.dev';
const browser = await chromium.launch({ channel: process.env.ATTENDANCE_BROWSER_CHANNEL || undefined });
const version = '11111111-1111-4111-8111-111111111111';
const personalCode = 'f'.repeat(43);
const onlineCode = 'c'.repeat(43);
fs.mkdirSync('TestResults/attendance-online', { recursive: true });
try {
    for (const width of [1440, 390]) {
        const context = await browser.newContext({
            viewport: { width, height: 1000 },
            serviceWorkers: 'block',
        });
        const page = await context.newPage();
        page.setDefaultTimeout(45000);
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        let verified = false,
            checkIns = 0,
            issued = 0,
            attendanceOpen = false,
            organizer = false;
        await page.addInitScript(() =>
            localStorage.setItem(
                'fptux:session:v1',
                JSON.stringify({ id: 'isolated-attendance-test', accessToken: 'intercepted-not-a-real-token' }),
            ),
        );
        await page.route('**/*', async (route) => {
            const req = route.request(),
                path = new URL(req.url()).pathname;
            if (!path.startsWith('/api/')) return route.continue();
            // All synthetic identity and mutation traffic is intercepted here.
            const send = (body, status = 200) =>
                route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
            if (req.method() !== 'GET') {
                if (path === '/api/activities/4/sessions/1/personal-attendance-code') {
                    assert.equal(organizer, false);
                    assert.equal(attendanceOpen, true);
                    assert.deepEqual(req.postDataJSON(), { location: null });
                    issued++;
                    return send({ challenge: personalCode, sessionId: 1, serverTime: new Date().toISOString(),
                        expiresAt: new Date(Date.now() + 240000).toISOString() });
                }
                if (path === '/api/activities/4/resolve-attendance-code') {
                    assert.equal(organizer, true);
                    assert.equal(req.postDataJSON().code, personalCode);
                    if (verified) return send({ code: 'ATTENDANCE_CODE_USED', message: 'Already used.' }, 409);
                    return send({ activityId: 4, sessionId: 1, participantName: 'Isolated attendance student' });
                }
                assert.equal(path, '/api/activities/4/check-in');
                assert.equal(organizer, true);
                checkIns++;
                assert.ok(req.headers()['idempotency-key']);
                const body = req.postDataJSON();
                assert.equal(body.sessionId, 1);
                assert.equal(body.challenge, personalCode);
                verified = true;
                return send({
                    attendanceId: 104,
                    activityId: 4,
                    sessionId: 1,
                    status: 'VERIFIED',
                    attendanceStatus: 'Present',
                    recognitionStatus: 'PENDING',
                    version,
                });
            }
            if (path === '/api/users/me')
                return send({
                    id: organizer ? 100 : 104,
                    fullName: organizer ? 'Isolated attendance organizer' : 'Isolated attendance student',
                    email: 'attendance@example.test',
                    roles: [organizer ? 'CLUB_MANAGER' : 'CLUB_MEMBER'],
                    isActive: true,
                    isLocked: false,
                    campusCode: 'HAN',
                });
            if (path === '/api/users/me/profile')
                return send({
                    userId: organizer ? 100 : 104,
                    version: 'isolated-profile-version',
                    profile: { interests: [] },
                    personal: {},
                    academic: {},
                    editableFields: [],
                    onboarding: { version: 1, completedAt: '2026-01-01T00:00:00Z' },
                });
            if (path === '/api/v2/activities/4')
                return send({
                    id: 4,
                    clubId: 1,
                    clubCode: 'TEST',
                    clubName: 'Isolated Club',
                    title: 'Attendance online validation',
                    description: 'API traffic isolated',
                    status: 'LIVE',
                    isInternal: false,
                    isRegistered: true,
                    canRegister: false,
                    isEligible: true,
                    nextAction: 'VIEW',
                    startTime: '2026-09-15T05:30:00Z',
                    endTime: '2026-12-15T08:30:00Z',
                });
            if (path === '/api/clubs')
                return send([{ id: 1, code: 'TEST', name: 'Isolated Club', campusCode: 'HAN', isActive: true }]);
            if (path === '/api/clubs/me/access' || path === '/api/clubs/me/memberships') return send([]);
            if (path === '/api/activities/4/sessions/operator')
                return organizer
                    ? send({ activityId: 4, availableSessions: [] })
                    : send({ message: 'Attendance operator access required' }, 403);
            if (path === '/api/v2/activities/4/sessions') {
                const start = new Date(Date.now() - 300000).toISOString(),
                    end = new Date(Date.now() + 300000).toISOString();
                return send({
                    activityId: 4,
                    attendanceOpen,
                    items: [
                        {
                            id: 1,
                            activityId: 4,
                            version,
                            startTimeUtc: start,
                            endTimeUtc: end,
                            status: 'SCHEDULED',
                            location: 'Campus',
                            alreadyVerified: verified,
                            attendanceWindow: { mode: 'ONSITE', requiresLocation: false, opensAt: start, closesAt: end },
                            sourceActions: {
                                canCheckIn: attendanceOpen && !verified,
                                manualAttendance: 'REQUIRES_SUBMISSION_VALIDATION',
                            },
                        },
                    ],
                    page: 1,
                    totalPages: 1,
                    totalItems: 1,
                });
            }
            return send({ items: [], total: 0, page: 1, totalPages: 0 });
        });
        const open = async () => {
            await page.goto(base + '/activities/4', { waitUntil: 'domcontentloaded' });
            await page.locator('.v2-activity-profile-identity h1').waitFor();
            await page
                .getByRole('navigation', { name: 'Nội dung hoạt động' })
                .getByRole('button', { name: attendanceOpen ? 'Điểm danh Đang mở' : 'Điểm danh', exact: true })
                .click();
        };
        await open();
        const create = page.getByRole('button', { name: 'Tạo mã điểm danh', exact: true });
        await create.waitFor();
        assert.equal(await create.isDisabled(), true);
        assert.equal(issued, 0);
        attendanceOpen = true;
        await open();
        await create.click();
        await page.getByAltText('Mã QR điểm danh cá nhân', { exact: true }).waitFor();
        const personalLink = new URL(await page.getByLabel('Liên kết điểm danh cá nhân', { exact: true }).inputValue());
        assert.equal(personalLink.pathname, '/checkin/4');
        assert.deepEqual([...personalLink.searchParams], [['code', personalCode]]);
        assert.equal(issued, 1);
        assert.equal(checkIns, 0);
        await page.goto(base + `/checkin/4?code=${onlineCode}&flow=online`);
        await page.getByText('Mở mục Quét QR trên ứng dụng bằng tài khoản đã đăng ký hoạt động.').waitFor();
        assert.equal(checkIns, 0);
        const path = personalLink.pathname + personalLink.search;
        organizer = true;
        await page.goto(base + path);
        await page.getByText('Phiên #1. Đối chiếu danh tính trước khi xác nhận.', { exact: true }).waitFor();
        assert.equal(checkIns, 0);
        await page.getByRole('button', { name: 'Xác nhận điểm danh', exact: true }).evaluate((el) => {
            el.click();
            el.click();
        });
        await page.getByText('Đã xác minh điểm danh cho Isolated attendance student.', { exact: true }).waitFor();
        assert.equal(checkIns, 1);
        await page.goto(base + path);
        await page.getByRole('alert').filter({ hasText: 'Mã này đã được dùng hoặc bạn đã điểm danh.' }).waitFor();
        assert.equal(checkIns, 1);
        organizer = false;
        attendanceOpen = false;
        await open();
        await page.getByText('Đã xác minh điểm danh', { exact: true }).waitFor();
        assert.deepEqual(errors, []);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
        await page.screenshot({ path: `TestResults/attendance-online/student-${width}.png`, fullPage: true });
        await context.close();
    }
    console.log(
        'DEPLOYED_ATTENDANCE_OK: personal QR, open badge, closed state, organizer link and one-time confirmation at 1440/390; API traffic isolated.',
    );
} finally {
    await browser.close();
}
