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
