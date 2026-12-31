import test from 'node:test';
import assert from 'node:assert/strict';
import { artworkEditorProfile } from './profile-artwork.js';
import { selfProfilePatch } from './self-profile-contract.js';

test('foreign cover starts from the published image with local text and shapes disabled', () => {
    const profile = {
        coverImageUrl: 'https://media.test/published.png',
        coverText: { title: 'Stale local' },
        coverShape: 'petals',
        artwork: {
            schemaVersion: 1,
            cover: {
                publishedUrl: 'https://media.test/published.png',
                editor: { client: 'mobile', state: { coverTitle: 'Mobile' } },
            },
        },
    };
    const editor = artworkEditorProfile(profile, 'cover');
    assert.equal(editor.coverPreset, 'custom');
    assert.equal(editor.coverText.visible, false);
    assert.equal(editor.coverShape, 'none');
    assert.equal(profile.coverText.title, 'Stale local');
});

test('same-client editor uses only known saved fields and ignores an unbound snapshot', () => {
    const profile = {
        coverImageUrl: 'https://media.test/a.png',
        coverText: { title: 'Local' },
        artwork: {
            schemaVersion: 1,
            cover: {
                publishedUrl: 'https://media.test/a.png',
                editor: {
                    client: 'web',
                    state: { coverText: { title: 'Server' }, displayName: 'Should not replace identity' },
                },
            },
        },
    };
    assert.equal(artworkEditorProfile(profile, 'cover').coverText.title, 'Server');
    assert.equal(artworkEditorProfile(profile, 'cover').displayName, undefined);
    profile.artwork.cover.publishedUrl = 'https://media.test/stale.png';
    assert.equal(artworkEditorProfile(profile, 'cover'), profile);
});

test('artwork and canonical URL travel in one versioned PATCH only when supported', () => {
    const artwork = {
        schemaVersion: 1,
        cover: { publishedUrl: 'https://media.test/a.png', editor: { client: 'web', state: {} } },
    };
    const snapshot = { version: 'v1', editableFields: ['profile.artwork', 'profile.coverImageUrl'], profile: {} };
    assert.deepEqual(selfProfilePatch(snapshot, { artwork, coverImageUrl: artwork.cover.publishedUrl }), {
        expectedVersion: 'v1',
        profile: { artwork, coverImageUrl: artwork.cover.publishedUrl },
    });
    assert.equal(selfProfilePatch({ ...snapshot, editableFields: [] }, { artwork }), null);
});
