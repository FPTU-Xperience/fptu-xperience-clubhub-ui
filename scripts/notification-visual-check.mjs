import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { chromium } from 'playwright';
const baseUrl = 'http://localhost:5173';
const server = (await fetch(`${baseUrl}/tests/fixtures/notifications.html`).catch(() => null))?.ok
    ? null : spawn('node', ['node_modules/vite/bin/vite.js', '--host', 'localhost', '--strictPort', '--port', '5173'], { stdio: 'inherit' });
let browser;
try {
    for (let attempt = 0; attempt < 60; attempt++) {
        try { if ((await fetch(`${baseUrl}/tests/fixtures/notifications.html`)).ok) break; } catch {}
        await new Promise(resolve => setTimeout(resolve, 1000));
    }
    browser = await chromium.launch();
    fs.mkdirSync('TestResults/notifications', { recursive: true });
    for (const width of [1440, 768, 390, 320]) {
        for (const state of ['populated', 'loading', 'empty', 'error']) {
            const page = await browser.newPage({ viewport: { width, height: 800 }, hasTouch: width <= 768 });
            const errors = [];
            page.on('pageerror', error => errors.push(error.message));
            await page.goto(`${baseUrl}/tests/fixtures/notifications.html?state=${state}`);
            const panel = page.getByRole('dialog', { name: 'Thông báo' });
            await panel.waitFor();
            assert.equal(await panel.getByText('Thông báo gần đây', { exact: true }).count(), 0);
            const rect = await panel.boundingBox();
            assert.ok(rect.x >= 0 && rect.y >= 0 && rect.x + rect.width <= width + 1 && rect.y + rect.height <= 801, 'Panel stays inside viewport');
            const heading = await panel.locator('h2').evaluate(el => ({ size: parseFloat(getComputedStyle(el).fontSize), transform: getComputedStyle(el).textTransform }));
            assert.equal(heading.size, 18);
            assert.equal(heading.transform, 'none');
            const refresh = panel.getByRole('button', { name: 'Làm mới', exact: true });
            const retry = panel.getByRole('button', { name: 'Thử lại', exact: true });
            assert.equal(await refresh.count(), Number(state === 'populated' || state === 'empty'));
            assert.equal(await retry.count(), Number(state === 'error'));
            const body = panel.locator('.v2-notice-body');
            assert.equal(await panel.evaluate(el => el.scrollHeight > el.clientHeight + 1), false, 'Panel shell never scrolls');
            await page.screenshot({ path: 'TestResults/notifications/' + width + '-' + state + '.png' });
            const trigger = page.getByRole('button', { name: 'Mở thông báo', exact: true });
            if (state === 'populated') {
                assert.equal(await panel.locator('li').count(), 6);
                assert.equal(await body.evaluate(el => el.scrollHeight > el.clientHeight), true, 'Only content scrolls');
                assert.equal(await body.evaluate(el => el.scrollWidth > el.clientWidth + 1), false, 'Content has no horizontal overflow');
                await body.evaluate(el => { el.scrollTop = el.scrollHeight; });
                await panel.getByRole('heading', { name: 'Thông báo' }).isVisible().then(assert.ok);
                assert.ok((await refresh.boundingBox()).height <= 40, 'Refresh stays compact');
                await refresh.click();
                assert.equal(await page.locator('body').getAttribute('data-retried'), 'true');
                const report = panel.getByRole('link', { name: 'Mở thông báo Báo cáo đã được phê duyệt', exact: true });
                assert.equal(await report.getAttribute('href'), '/reports/42');
                await report.click();
                assert.equal(await page.locator('body').getAttribute('data-read'), '0');
                await panel.waitFor({ state: 'hidden' });
                await trigger.click();
            } else if (state === 'error') {
                await retry.click();
                assert.equal(await page.locator('body').getAttribute('data-retried'), 'true');
            }
            await panel.getByRole('button', { name: 'Đóng thông báo' }).click();
            await panel.waitFor({ state: 'hidden' });
            await trigger.click();
            await panel.getByRole('heading', { name: 'Thông báo' }).click();
            assert.equal(await panel.isVisible(), true, 'Clicks inside the panel leave it open');
            await trigger.click();
            await panel.waitFor({ state: 'hidden' });
            await trigger.click();
            const outside = page.getByRole('button', { name: 'Nút bên ngoài' });
            if (width <= 768) await outside.tap();
            else await outside.click();
            await panel.waitFor({ state: 'hidden' });
            assert.equal(await outside.evaluate(el => el === document.activeElement), true, 'Outside actions keep their focus');
            assert.equal(await page.locator('body').getAttribute('data-outside-action'), 'true');
            assert.deepEqual(errors, []);
            await page.close();
        }
    }
    const dark = await browser.newPage({ viewport: { width: 390, height: 800 } });
    await dark.goto(`${baseUrl}/tests/fixtures/notifications.html?theme=dark`);
    await dark.getByRole('dialog').waitFor();
    assert.equal(await dark.getByRole('dialog').evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(10, 15, 26)');
    await dark.screenshot({ path: 'TestResults/notifications/dark.png' });
    console.log('NOTIFICATION_VISUAL_OK: 16 viewport/state combinations and dark theme');
} finally { await browser?.close(); server?.kill(); }
