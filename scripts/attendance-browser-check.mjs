import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import qr from 'qrcode';
import { checkInShareLink } from '../src/services/public-share-links.js';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = 'http://localhost:5173';
const fixture = `${base}/tests/fixtures/attendance.html`;
const currentCode = 'a'.repeat(43);
const secondCode = 'b'.repeat(43);
const reuseServer = process.env.ATTENDANCE_REUSE_SERVER === '1';
const liveMaps = Boolean(process.env.VITE_GOOGLE_MAPS_API_KEY?.trim());
const mapsFixture = `
    const callback = new URL(document.currentScript.src).searchParams.get('callback').split('.').pop();
    const state = window.__attendanceMap = {};
    const maps = window.google.maps;
    maps.importLibrary = async () => ({
        Map: class {
            constructor(canvas, options) {
                const surface = canvas.appendChild(document.createElement('div'));
                surface.className = 'gm-style';
                surface.style.height = '100%';
                state.initialCenter = options.center;
            }
            setCenter() {}
            setZoom() {}
            fitBounds(bounds) { state.bounds = bounds; }
            addListener(name, callback) {
                if (name === 'tilesloaded') {
                    if (window.__attendanceMapStall) state.lateTiles = callback;
                    else queueMicrotask(callback);
                }
                if (name === 'click') {
                    state.pick = () => callback({ latLng: { lat: () => 15.97, lng: () => 108.27 } });
                }
                return { remove() {} };
            }
        },
        Circle: class {
            setMap() {}
            setCenter(center) { this.center = center; }
            setRadius(radius) { this.radius = radius; }
            getBounds() { return { center: this.center, radius: this.radius }; }
        },
    });
    maps[callback]();
`;
const server = reuseServer ? null : spawn(
    'node',
    [
        'node_modules/vite/bin/vite.js',
        '--config',
        'tests/fixtures/public-tabs.config.mjs',
        '--host',
        'localhost',
        '--port',
        '5173',
        '--strictPort',
    ],
    {
        stdio: 'inherit',
        windowsHide: true,
        env: liveMaps ? process.env : { ...process.env, VITE_GOOGLE_MAPS_API_KEY: 'attendance-fixture' },
    },
);
const versions = [
    '11111111-1111-4111-8111-111111111111',
    '22222222-2222-4222-8222-222222222222',
    '33333333-3333-4333-8333-333333333333',
    '44444444-4444-4444-8444-444444444444',
    '55555555-5555-4555-8555-555555555555',
];
let browser;
try {
    for (let i = 0; i < 60; i++) {
        try {
            if ((await fetch(fixture)).ok) break;
        } catch {}
        await new Promise((resolve) => setTimeout(resolve, 500));
    }
    browser = await chromium.launch({
        channel: process.env.ATTENDANCE_BROWSER_CHANNEL || undefined,
        args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
    });
    fs.mkdirSync('TestResults/attendance', { recursive: true });
    for (const { width, registeredUsers } of [1440, 390].flatMap((width) => [
        { width, registeredUsers: false },
        { width, registeredUsers: true },
    ])) {
        const context = await browser.newContext({
            viewport: { width, height: 1000 },
            geolocation: { latitude: 10, longitude: 106, accuracy: 20 },
            permissions: ['geolocation', 'camera'],
        });
        const page = await context.newPage();
        if (!liveMaps) {
            await page.route(/^https:\/\/maps\.googleapis\.com\/maps\/api\/js\?/, (route) =>
                route.fulfill({ contentType: 'text/javascript', body: mapsFixture }),
            );
        }
        if (reuseServer) {
            await page.route('**/src/context/AuthContext.jsx*', (route) => route.fulfill({
                contentType: 'text/javascript',
                body: fs.readFileSync(new URL('../tests/fixtures/public-tabs-auth.jsx', import.meta.url), 'utf8'),
            }));
        }
        page.setDefaultTimeout(20000);
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        let activityVersion = versions[0],
            sessionVersion = versions[0],
            status = 'SCHEDULED',
            blocked = false,
            malformed = false;
        let creates = 0,
            challenges = 0,
            manualWrites = 0,
            checkIns = 0,
            closeCalls = 0,
            cancelCalls = 0;
        const codes = new Map();
        const consumed = new Set();
        let conflict = true;
        const verified = new Set();
        const start = new Date(Date.now() - 300000).toISOString(),
            end = new Date(Date.now() + 3300000).toISOString();
        const policy = {
            mode: 'ONSITE',
            opensAt: start,
            closesAt: end,
            manualConfirmationEnabled: true,
            geofence: { latitude: 10, longitude: 106, radiusMeters: 100 },
        };
        const session = () => ({
            id: 1,
            activityId: 1,
            version: sessionVersion,
            startTime: start,
            endTime: end,
            status,
            mode: 'ONSITE',
            location: 'Campus',
            attendancePolicy: policy,
            capabilities: {
                canEdit: status === 'SCHEDULED',
                canClose: status === 'SCHEDULED',
                canCancel: status !== 'CANCELLED',
                canRedeemAttendanceCode: status === 'SCHEDULED',
            },
        });
        await page.route('**/__attendance_api/**', async (route) => {
            const request = route.request(),
                url = new URL(request.url()),
                path = url.pathname.replace('/__attendance_api', ''),
                actor = Number(request.headers()['x-test-actor']);
            const send = (body, status = 200) =>
                route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
            if (request.method() === 'GET') {
                if (path === '/api/activities/1/sessions')
                    return send({
                        activityId: 1,
                        activityVersion,
                        capabilities: { canManage: true, canCreate: !blocked },
                        creationBlockReason: blocked ? 'APPROVED_SCORING_SOURCE_REQUIRED' : null,
                        items: blocked ? [] : [session()],
                        total: blocked ? 0 : 1,
                    });
                if (path === '/api/v2/activities/1/sessions')
                    return send({
                        activityId: malformed ? 999 : 1,
                        attendanceOpen: status === 'SCHEDULED',
                        items: [
                            {
                                id: 1,
                                activityId: 1,
                                version: sessionVersion,
                                startTimeUtc: start,
                                endTimeUtc: end,
                                status,
                                location: 'Campus',
                                alreadyVerified: verified.has(actor),
                                attendanceWindow: {
                                    mode: 'ONSITE',
                                    opensAt: start,
                                    closesAt: end,
                                    requiresLocation: true,
                                },
                                sourceActions: {
                                    canCheckIn: !verified.has(actor) && status === 'SCHEDULED',
                                    manualAttendance: 'UNAVAILABLE',
                                },
                            },
                        ],
                        page: Number(url.searchParams.get('page')),
                        totalPages: 1,
                        totalItems: 1,
                    });
                if (path.endsWith('/attendance') || path.endsWith('/registered-attendance')) {
                    assert.equal(path.endsWith('/registered-attendance'), registeredUsers);
                    assert.equal(url.searchParams.get('sessionId'), '1');
                    return send({
                        activityId: 1,
                        sessionId: 1,
                        sessionVersion,
                        ...(registeredUsers && { identityKind: 'REGISTERED_USER' }),
                        capabilities: { canVerify: true },
                        items: [104, 105, 100].map((id, index) => ({
                            ...(!registeredUsers && { memberId: index + 1 }),
                            userId: id,
                            fullName: id === 100 ? 'Manager' : `Student ${id}`,
                            isRegistered: true,
                            attendance: verified.has(id)
                                ? {
                                      attendanceId: id,
                                      activityId: 1,
                                      sessionId: 1,
                                      status: 'VERIFIED',
                                      attendanceStatus: 'Present',
                                      version: versions[3],
                                  }
                                : null,
                            canMarkPresent: id !== 100 && !verified.has(id),
                            canMarkAbsent: false,
                        })),
                        totalItems: 3,
                        totalPages: 1,
                        verifiedCount: verified.size,
                    });
                }
                throw new Error('Unexpected attendance read: ' + path);
            }
            if (path.endsWith('/self-attendance-code')) {
                assert.equal(request.postData(), null);
                assert.notEqual(actor, 100);
                challenges++;
                const code = actor === 104 ? currentCode : secondCode;
                const now = Date.now();
                return send({ challenge: code, sessionId: 1, serverTime: new Date(now).toISOString(), expiresAt: new Date(now + 300000).toISOString() });
            }
            if (path === '/api/activities/1/resolve-attendance-code') {
                assert.equal(actor, 100);
                const { code } = request.postDataJSON();
                if (consumed.has(code)) return send({ message: 'Mã đã được dùng.', code: 'ATTENDANCE_CODE_USED' }, 409);
                if (!codes.has(code)) return send({ message: 'The QR is invalid, expired or belongs to another session.' }, 400);
                return send({ activityId: 1, sessionId: 1, participantName: `Student ${codes.get(code)}` });
            }
            assert.ok(request.headers()['idempotency-key']);
            const body = request.postDataJSON();
            if (path === '/api/activities/1/sessions') {
                creates++;
                assert.equal(body.expectedVersion, activityVersion);
                assert.equal(body.startAt, '2026-11-15T07:00:00.000Z');
                assert.equal(body.location, 'Hội trường A');
                assert.equal(body.attendancePolicy.mode, 'ONSITE');
                assert.deepEqual(body.attendancePolicy.geofence, {
                    latitude: 15.969,
                    longitude: 108.26,
                    radiusMeters: 75,
                });
                activityVersion = versions[1];
                return send({ activityId: 1, activityVersion, items: [session()], total: 1 });
            }
            if (path.endsWith('/attendance') || path.endsWith('/registered-attendance')) {
                assert.equal(path.endsWith('/registered-attendance'), registeredUsers);
                manualWrites++;
                assert.equal(body.sessionId, registeredUsers ? undefined : 1);
                assert.equal(body.expectedSessionVersion, sessionVersion);
                assert.equal(body.items[0].memberId, registeredUsers ? undefined : 2);
                assert.equal(body.items[0].userId, registeredUsers ? 105 : undefined);
                assert.equal(body.items[0].expectedVersion, null);
                assert.ok(body.reason);
                if (conflict) {
                    conflict = false;
                    sessionVersion = versions[2];
                    return send({ message: 'Reload all attendance versions.' }, 409);
                }
                verified.add(105);
                return send({
                    items: [
                        {
                            attendanceId: 105,
                            activityId: 1,
                            sessionId: 1,
                            status: 'VERIFIED',
                            attendanceStatus: 'Present',
                            version: versions[3],
                        },
                    ],
                });
            }
            if (path.endsWith('/check-in')) {
                checkIns++;
                assert.equal(body.sessionId, 1);
                assert.equal(actor, 100);
                const participant = codes.get(body.challenge);
                if (!participant)
                    return send({ message: 'The QR is invalid, expired or belongs to another session.' }, 400);
                if (consumed.has(body.challenge)) return send({ message: 'Mã đã được dùng.' }, 409);
                consumed.add(body.challenge);
                verified.add(participant);
                return send({
                    attendanceId: participant,
                    activityId: 1,
                    sessionId: 1,
                    status: 'VERIFIED',
                    attendanceStatus: 'Present',
                    recognitionStatus: 'PENDING',
                    version: versions[3],
                });
            }
            if (path.endsWith('/close')) {
                closeCalls++;
                assert.equal(body.expectedVersion, sessionVersion);
                assert.ok(body.reason);
                status = 'CLOSED';
                sessionVersion = versions[3];
                return send(session());
            }
            if (path.endsWith('/cancel')) {
                cancelCalls++;
                assert.equal(body.expectedVersion, sessionVersion);
                assert.ok(body.reason);
                status = 'CANCELLED';
                sessionVersion = versions[4];
                return send(session());
            }
            throw new Error('Unexpected attendance mutation: ' + path);
        });
        await page.goto(`${fixture}?public=${registeredUsers}`, {
            waitUntil: 'domcontentloaded',
            timeout: 120000,
        });
        await page.getByRole('button', { name: 'Tạo phiên điểm danh', exact: true }).click();
        for (const [label, value] of [
            ['Bắt đầu phiên', '2026-11-15T14:00'],
            ['Kết thúc phiên', '2026-11-15T16:00'],
            ['Mở điểm danh', '2026-11-15T14:00'],
            ['Đóng điểm danh', '2026-11-15T14:30'],
        ])
            await page.getByLabel(label, { exact: true }).fill(value);
        await page.getByLabel('Hình thức', { exact: true }).selectOption('ONLINE');
        assert.equal(await page.getByLabel('Vị trí campus', { exact: true }).count(), 0);
        await page.getByLabel('Hình thức', { exact: true }).selectOption('ONSITE');
        await page.getByLabel('Bán kính (m)', { exact: true }).fill('75');
        await page.getByLabel('Địa điểm', { exact: true }).fill('Hội trường A');
        const latitude = page.getByLabel('Vĩ độ', { exact: true });
        const longitude = page.getByLabel('Kinh độ', { exact: true });
        if (width === 1440 && !registeredUsers && (!reuseServer || liveMaps)) {
            await page.getByRole('button', { name: 'Chọn trên bản đồ', exact: true }).click();
            const map = page.locator('.v2-attendance-google-map__canvas .gm-style').first();
            await map.waitFor({ state: 'visible', timeout: 45000 });
            assert.equal(await latitude.inputValue(), '');
            if (!liveMaps) {
                assert.deepEqual(await page.evaluate(() => window.__attendanceMap.initialCenter), {
                    lat: 15.9688859,
                    lng: 108.2608913,
                });
            }
            await page.getByLabel('Vị trí campus', { exact: true }).selectOption('dan');
            await page.getByText('Bán kính điểm danh 75 m', { exact: true }).waitFor({ timeout: 45000 });
            if (liveMaps) {
                await map.click({ position: { x: 90, y: 90 }, force: true });
                await latitude.locator('xpath=self::*[not(@value="15.9688859")]').waitFor();
                assert.ok(Number(await latitude.inputValue()) > 15);
                assert.ok(Number(await longitude.inputValue()) > 108);
                await page.locator('.v2-attendance-location').screenshot({
                    path: 'TestResults/attendance/google-maps-live.png',
                });
            } else {
                assert.deepEqual(await page.evaluate(() => window.__attendanceMap.bounds), {
                    center: { lat: 15.9688859, lng: 108.2608913 },
                    radius: 75,
                });
                await page.getByLabel('Bán kính (m)', { exact: true }).fill('120');
                await page.getByText('Bán kính điểm danh 120 m', { exact: true }).waitFor();
                assert.equal(await page.evaluate(() => window.__attendanceMap.bounds.radius), 120);
                await page.evaluate(() => window.__attendanceMap.pick());
                assert.equal(await latitude.inputValue(), '15.97');
                assert.equal(await longitude.inputValue(), '108.27');
            }
            await page.getByRole('button', { name: 'Ẩn bản đồ', exact: true }).click();
            if (!liveMaps) {
                await page.clock.install();
                await page.evaluate(() => { window.__attendanceMapStall = true; });
                await page.getByRole('button', { name: 'Chọn trên bản đồ', exact: true }).click();
                await map.waitFor();
                await page.waitForFunction(() => typeof window.__attendanceMap.lateTiles === 'function');
                const picker = page.getByRole('region', { name: 'Chọn tọa độ trên Google Maps' });
                await picker.getByRole('status').getByText('Đang tải Google Maps…').waitFor();
                await page.clock.fastForward(13_000);
                await picker.getByRole('alert').filter({ hasText: 'mất quá nhiều thời gian' }).waitFor();
                await map.waitFor({ state: 'hidden' });
                await page.evaluate(() => window.__attendanceMap.lateTiles());
                assert.equal(await picker.getByRole('alert').isVisible(), true);
                await page.getByLabel('Vị trí campus', { exact: true }).selectOption('hcm');
                assert.equal(await latitude.inputValue(), '10.8411276');
                await page.evaluate(() => { window.__attendanceMapStall = false; });
                await picker.getByRole('button', { name: 'Thử tải lại bản đồ' }).click();
                await picker.getByText('Bán kính điểm danh 120 m').waitFor();
                await page.evaluate(() => window.gm_authFailure());
                await picker.getByRole('alert').filter({ hasText: 'từ chối quyền truy cập' }).waitFor();
                await page.locator('.v2-attendance-location').screenshot({
                    path: 'TestResults/attendance/google-maps-access-denied.png',
                });
                await page.getByRole('button', { name: 'Ẩn bản đồ', exact: true }).click();
            }
            await page.getByLabel('Bán kính (m)', { exact: true }).fill('75');
            console.log(`Google Maps attendance validated using ${liveMaps ? 'the live SDK' : 'the SDK fixture'}.`);
        }
        for (const [campus, lat, lng] of [
            ['hcm', '10.8411276', '106.809883'],
            ['han', '21.0124167', '105.5252892'],
            ['dan', '15.9688859', '108.2608913'],
        ]) {
            await page.getByLabel('Vị trí campus', { exact: true }).selectOption(campus);
            assert.equal(await latitude.inputValue(), lat);
            assert.equal(await longitude.inputValue(), lng);
            const mapLink = await page.getByRole('link', { name: 'Mở Google Maps' }).getAttribute('href');
            assert.equal(new URL(mapLink).searchParams.get('query'), `${lat},${lng}`);
        }
        const coordinateInput = page.getByLabel('Tọa độ hoặc liên kết Google Maps', { exact: true });
        await coordinateInput.fill('https://maps.app.goo.gl/example');
        assert.equal(await page.getByRole('link', { name: 'Mở liên kết rút gọn' }).getAttribute('href'),
            'https://maps.app.goo.gl/example');
        await coordinateInput.fill('95, 108.26');
        await page.getByRole('button', { name: 'Áp dụng', exact: true }).click();
        await page.getByRole('alert').filter({ hasText: 'tọa độ ghim' }).waitFor();
        assert.equal(await latitude.inputValue(), '15.9688859');
        await coordinateInput.fill('https://www.google.com/maps/search/?api=1&query=15.969%2C108.26');
        await coordinateInput.press('Enter');
        assert.equal(creates, 0);
        assert.equal(await latitude.inputValue(), '15.969');
        assert.equal(await longitude.inputValue(), '108.26');
        await page.getByRole('button', { name: 'Lưu phiên', exact: true }).evaluate((el) => {
            el.click();
            el.click();
        });
        await page.getByText('Đã lưu thay đổi phiên điểm danh.', { exact: true }).waitFor();
        assert.equal(creates, 1);
        console.log('created', width);
        await page.getByRole('button', { name: 'Sửa phiên #1', exact: true }).click();
        assert.equal(await latitude.inputValue(), '10');
        assert.equal(await longitude.inputValue(), '106');
        await page.getByLabel('Vị trí campus', { exact: true }).selectOption('hcm');
        assert.equal(await latitude.inputValue(), '10.8411276');
        assert.equal(await page.getByLabel('Bán kính (m)', { exact: true }).inputValue(), '100');
        await page.getByRole('button', { name: 'Đóng hộp thoại' }).click();
        await page.getByRole('button', { name: 'Xem điểm danh phiên #1', exact: true }).click();
        await page.getByRole('button', { name: 'Ghi điểm danh · Student 105', exact: true }).click();
        await page.getByLabel('Lý do xác minh', { exact: true }).fill('Verified in person');
        await page.getByRole('button', { name: 'Lưu điểm danh', exact: true }).click();
        await page.getByRole('alert').filter({ hasText: 'Tải lại' }).waitFor();
        await page.getByRole('button', { name: 'Tải lại dữ liệu', exact: true }).click();
        await page.getByRole('button', { name: 'Ghi điểm danh · Student 105', exact: true }).click();
        await page.getByLabel('Lý do xác minh', { exact: true }).fill('Verified in person');
        await page.getByRole('button', { name: 'Lưu điểm danh', exact: true }).click();
        await page.getByText('Đã lưu trạng thái điểm danh.', { exact: false }).waitFor();
        assert.equal(manualWrites, 2);
        assert.equal(await page.getByRole('button', { name: 'Ghi điểm danh · Manager', exact: true }).count(), 0);
        console.log('manual saved', width);
        await page.getByRole('button', { name: 'Vai sinh viên A', exact: true }).click();
        await page.getByRole('button', { name: 'Tạo mã điểm danh', exact: true }).click();
        const qrImage = page.getByAltText('Mã QR điểm danh cá nhân', { exact: true });
        await qrImage.waitFor();
        const personalLink = await page.getByLabel('Liên kết điểm danh cá nhân', { exact: true }).inputValue();
        assert.equal(personalLink, checkInShareLink(1, currentCode, undefined, 'self'));
        assert.equal(challenges, 1);
        assert.equal(checkIns, 0, 'A student displaying a QR never records attendance');
        await page.screenshot({ path: `TestResults/attendance/personal-qr-${width}.png`, fullPage: true });

        // Legacy organizer checks must not use a mobile self token.
        const legacyCode = 'c'.repeat(43);
        codes.set(legacyCode, 104);
        const legacyLink = checkInShareLink(1, legacyCode);
        const encodedQr = await qr.toBuffer(legacyLink);

        await page.getByRole('button', { name: 'Vai quản lý', exact: true }).click();
        const openQr = page.getByRole('button', { name: 'Quét mã cá nhân phiên #1', exact: true });
        await openQr.click();
        const wrongQr = await qr.toBuffer(checkInShareLink(2, currentCode));
        const file = page.getByLabel('Ảnh QR điểm danh', { exact: true });
        await file.setInputFiles({ name: 'other-activity.png', mimeType: 'image/png', buffer: wrongQr });
        await page.getByRole('alert').filter({ hasText: 'thuộc hoạt động khác' }).waitFor();
        await file.setInputFiles({ name: 'personal.png', mimeType: 'image/png', buffer: encodedQr });
        await page.getByText('Phiên #1. Đối chiếu danh tính trước khi xác nhận.', { exact: true }).waitFor();
        assert.equal(checkIns, 0, 'Scanning only inspects the student');
        await page.getByRole('button', { name: 'Xác nhận điểm danh', exact: true }).evaluate((button) => {
            button.click();
            button.click();
        });
        await page.getByText('Đã xác minh điểm danh cho Student 104.', { exact: true }).waitFor();
        assert.equal(checkIns, 1, 'Only one confirmation is posted');
        const identifier = page.getByLabel('Liên kết hoặc mã điểm danh cá nhân', { exact: true });
        await identifier.fill(legacyLink);
        await page.getByRole('button', { name: 'Kiểm tra mã', exact: true }).click();
        await page.getByRole('alert').filter({ hasText: 'đã được dùng' }).waitFor();
        assert.equal(checkIns, 1);
        await page.getByRole('button', { name: 'Đóng hộp thoại' }).click();

        await page.getByRole('button', { name: 'Vai sinh viên A', exact: true }).click();
        await page.getByText('Đã xác minh điểm danh', { exact: true }).waitFor();
        assert.equal(await page.getByRole('button', { name: 'Tạo mã điểm danh', exact: true }).count(), 0);
        await page.getByRole('button', { name: 'Vai quản lý', exact: true }).click();
        await page.getByRole('button', { name: 'Đóng phiên #1', exact: true }).click();
        await page.getByLabel('Lý do', { exact: true }).fill('Session ended');
        await page.getByRole('button', { name: 'Xác nhận', exact: true }).click();
        await page.getByText('Campus · Trực tiếp · Đã đóng', { exact: true }).waitFor();
        assert.equal(closeCalls, 1);
        await page.getByRole('button', { name: 'Hủy phiên #1', exact: true }).click();
        await page.getByLabel('Lý do', { exact: true }).fill('Cancelled with history');
        await page.getByRole('button', { name: 'Xác nhận', exact: true }).click();
        await page.getByText('Campus · Trực tiếp · Đã hủy', { exact: true }).waitFor();
        assert.equal(cancelCalls, 1);
        assert.equal(await openQr.count(), 0);
        blocked = true;
        await page.getByRole('button', { name: 'Tải lại phiên điểm danh', exact: true }).click();
        await page.getByText('Chưa thể tạo phiên:', { exact: false }).waitFor();
        assert.equal(await page.getByRole('button', { name: 'Tạo phiên điểm danh', exact: true }).count(), 0);
        await page.screenshot({ path: `TestResults/attendance/blocked-${width}.png`, fullPage: true });
        await page.getByRole('button', { name: 'Vai sinh viên A', exact: true }).click();
        const disabledCode = page.getByRole('button', { name: 'Tạo mã điểm danh', exact: true });
        await disabledCode.waitFor();
        assert.equal(await disabledCode.isDisabled(), true);
        assert.equal(await page.getByAltText('Mã QR điểm danh cá nhân').count(), 0);
        assert.equal(challenges, 1);

        if (!registeredUsers) {
            const beforeLink = checkIns;
            codes.set(secondCode, 106);
            status = 'SCHEDULED';
            await page.goto(`${fixture}?link=1&code=${secondCode}`);
            await page.getByText('Student 106', { exact: true }).waitFor();
            assert.equal(checkIns, beforeLink, 'Opening a QR link only inspects the student');
            await page.getByRole('button', { name: 'Xác nhận điểm danh', exact: true }).click();
            await page.getByText('Đã xác minh điểm danh cho Student 106.', { exact: true }).waitFor();
            assert.equal(checkIns, beforeLink + 1);
        }
        assert.deepEqual(errors, []);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
        await context.close();
    }
    console.log(
        'ATTENDANCE_BROWSER_OK: session lifecycle, web self QR without GPS, legacy organizer confirmation, reuse rejection, and manual verification at 1440/390. API traffic isolated.',
    );
} finally {
    await browser?.close();
    server?.kill();
}
