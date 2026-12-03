import test from 'node:test';
import assert from 'node:assert/strict';
import { loadCampusRewards } from '../src/services/campus-rewards.js';
import { cosmeticInventory } from '../src/services/club-credit.js';
import { acceptServerCosmetics, clearServerCosmetics } from '../src/services/server-cosmetics-cache.js';
import { readCoverInventory, canUseCoverItem, getCoverColors } from '../src/pages/v2/profile-page/cover-cosmetics.js';
const id = '9c7bb6e3-11de-4977-8268-17b0cfba1dd9';
const row = { id, label: 'School palette', grants: [], autoAward: true, canClaim: false };
test('school gift catalog follows pagination with server-managed campus scope and no claim', async () => {
    const paths = [];
    const rows = await loadCampusRewards(
        {
            request: async (path) => {
                paths.push(path);
                const page = Number(new URL(path, 'https://test.invalid').searchParams.get('page'));
                return { items: [{ ...row, id: `${page}` }], page, totalPages: 2 };
            },
        },
        true,
        'HAN',
    );
    assert.equal(rows.length, 2);
    assert(paths.every((path) => path.includes('manage=true') && path.includes('campusCode=HAN')));
    await assert.rejects(
        loadCampusRewards(
            { request: async () => ({ items: [{ ...row, canClaim: true }], page: 1, totalPages: 1 }) },
            false,
            'HAN',
        ),
    );
});
test('school cosmetics can be worn from the same verified inventory as club gifts', async () => {
    const cosmetic = {
        cosmeticId: id,
        issuerClubId: 0,
        kind: 'COLOR',
        label: 'Campus colors',
        definition: { background: '#ffffff', secondary: '#eeeeee', accent: '#ff8800', ink: '#000000' },
    };
    const api = {
        request: async () => ({
            userId: 9001,
            page: 1,
            totalItems: 1,
            totalPages: 1,
            items: [{ cosmetic, sourceReceiptId: id }],
        }),
    };
    const items = await cosmeticInventory(api, 9001);
    acceptServerCosmetics(9001, items);
    assert.equal(canUseCoverItem('color', id, readCoverInventory({ id: 9001 })), true);
    assert.equal(getCoverColors().find((x) => x.id === id).campusReward, true);
    assert.equal(canUseCoverItem('color', id, readCoverInventory({ id: 9002 })), false);
    clearServerCosmetics(9001);
    await assert.rejects(
        cosmeticInventory(
            {
                request: async () => ({
                    ...(await api.request()),
                    items: [{ cosmetic: { ...cosmetic, issuerClubId: -1 }, sourceReceiptId: id }],
                }),
            },
            9001,
        ),
    );
});
