import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
export async function waitForProductionAssets({ base, index, assets, routes = [], attempts = 24, intervalMs = 5000, fetchImpl = fetch }) {
    const entry = index.match(/src="([^"]+\.js)"/)?.[1];
    if (!entry || !assets.has(entry)) throw new Error('Built entry is missing from the asset manifest.');
    let failure;
    for (let attempt = 0; attempt < attempts; attempt++) {
        try {
            const response = await fetchImpl(`${base}/?releaseVerification=${Date.now()}`, { cache: 'no-store' });
            if (!response.ok || !(await response.text()).includes(entry)) throw new Error('Production HTML has not reached this release.');
            // A fresh root does not prove that independently cached SPA paths are fresh.
            // Probe the same URLs used by browser acceptance, without cache-busting.
            for (let offset = 0; offset < routes.length; offset += 6) {
                await Promise.all(routes.slice(offset, offset + 6).map(async (route) => {
                    const page = await fetchImpl(new URL(route, base));
                    if (!page.ok || !(await page.text()).includes(entry))
                        throw new Error(`Production route has not reached this release: ${route}`);
                }));
            }
            const entries = [...assets];
            for (let offset = 0; offset < entries.length; offset += 6) {
                await Promise.all(entries.slice(offset, offset + 6).map(async ([file, bytes]) => {
                    const asset = await fetchImpl(new URL(file, base), { cache: 'no-store' });
                    const type = asset.headers.get('content-type') || '';
                    if (!asset.ok || !/javascript|text\/css/.test(type) || hash(Buffer.from(await asset.arrayBuffer())) !== hash(bytes))
                        throw new Error(`Production asset is not ready: ${file}`);
                }));
            }
            console.log(`PRODUCTION_ASSETS_READY: ${assets.size} JavaScript/CSS files match this release.`);
            return;
        } catch (error) { failure = error; }
        if (attempt + 1 < attempts) await new Promise((resolve) => setTimeout(resolve, intervalMs));
    }
    throw failure;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
    const assets = new Map(fs.readdirSync('dist/assets').filter((name) => /\.(js|css)$/.test(name))
        .map((name) => [`/assets/${name}`, fs.readFileSync(`dist/assets/${name}`)]));
    await waitForProductionAssets({ base: 'https://fptux-clubhub-ui.pages.dev', index: fs.readFileSync('dist/index.html', 'utf8'), assets,
        routes: ['/', '/activities/4', '/my-schedule', '/activities', '/my-clubs', '/clubs/FPT-TECH',
            '/my-clubs/TEST/gifts', '/my-clubs/TEST/points', '/my-clubs/TEST/quests',
            '/my-clubs/TEST/members', '/my-clubs/TEST/members?tab=governance',
            '/v2', '/v2/my-clubs', '/v2/activities', '/v2/clubs'] });
}
