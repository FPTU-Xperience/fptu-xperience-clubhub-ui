import test from 'node:test';
import assert from 'node:assert/strict';
import { waitForProductionAssets } from '../scripts/wait-for-production-assets.mjs';

test('release waits for matching HTML, CSS and lazy JavaScript before browser acceptance', async () => {
    const index = '<script src="/assets/app.js"></script>';
    const assets = new Map([['/assets/app.js', Buffer.from('entry')], ['/assets/style.css', Buffer.from('css')], ['/assets/lazy.js', Buffer.from('lazy')]]);
    let reads = 0;
    await waitForProductionAssets({ base: 'https://example.invalid', index, assets, intervalMs: 0, attempts: 3,
        fetchImpl: async (url) => {
            const file = new URL(url).pathname;
            if (file === '/') return new Response(++reads === 1 ? '<script src="old.js"></script>' : index);
            return new Response(assets.get(file), { headers: { 'content-type': file.endsWith('.css') ? 'text/css' : 'application/javascript' } });
        } });
    assert.equal(reads, 2);
});

test('SPA fallback HTML or stale bytes cannot satisfy asset readiness', async () => {
    await assert.rejects(waitForProductionAssets({ base: 'https://example.invalid', index: '<script src="/assets/app.js"></script>',
        assets: new Map([['/assets/app.js', Buffer.from('new')]]), attempts: 1,
        fetchImpl: async (url) => new Response(new URL(url).pathname === '/' ? '<script src="/assets/app.js"></script>' : '<html>fallback</html>',
            { headers: { 'content-type': 'text/html' } }),
    }), /asset is not ready/);
});

test('fresh root and assets do not hide a stale deep-link HTML response', async () => {
    const index = '<script src="/assets/app.js"></script>';
    const assets = new Map([['/assets/app.js', Buffer.from('entry')]]);
    let scheduleReads = 0;
    await waitForProductionAssets({ base: 'https://example.invalid', index, assets, routes: ['/my-schedule'],
        attempts: 2, intervalMs: 0, fetchImpl: async (url) => {
            const parsed = new URL(url);
            if (parsed.pathname === '/my-schedule') {
                assert.equal(parsed.search, '', 'Check the actual browser URL without bypassing its cache key');
                return new Response(++scheduleReads === 1 ? '<script src="old.js"></script>' : index);
            }
            if (parsed.pathname === '/') return new Response(index);
            return new Response(assets.get(parsed.pathname), { headers: { 'content-type': 'application/javascript' } });
        } });
    assert.equal(scheduleReads, 2);
});

test('a persistently stale SPA route prevents release readiness', async () => {
    await assert.rejects(waitForProductionAssets({ base: 'https://example.invalid',
        index: '<script src="/assets/app.js"></script>', assets: new Map([['/assets/app.js', Buffer.from('entry')]]),
        routes: ['/my-schedule'], attempts: 1,
        fetchImpl: async (url) => new Response(new URL(url).pathname === '/my-schedule' ? '<html>old release</html>' : '<script src="/assets/app.js"></script>'),
    }), /Production route has not reached this release: \/my-schedule/);
});
