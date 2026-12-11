import assert from 'node:assert/strict';
import test from 'node:test';
import { editorNodes, readRichText, richTextPlain } from './editorial-rich-text.js';

test('stored editorial content keeps heading levels, list markers and nested attachment folders', () => {
    const prefix = 'clubhub-rich-text:v1\n';
    const file = '973ec94c-665d-4d33-abba-291cd2a32bf6';
    const nodes = [
        { tag: 'h1', children: ['Title'] },
        { tag: 'h2', children: ['Section'] },
        { tag: 'h3', children: ['Subsection'] },
        { tag: 'h4', children: ['Note'] },
        { tag: 'ol', listStyle: 'lower-roman', children: [{ tag: 'li', children: ['One'] }] },
        { tag: 'section', name: 'Handouts', children: [{ tag: 'div', children: [{ file }] }] },
    ];
    const body = prefix + JSON.stringify(nodes);
    assert.deepEqual(readRichText(body), nodes);
    assert.equal(richTextPlain(body), 'Title\nSection\nSubsection\nNote\nOne');
    assert.deepEqual(readRichText(prefix + JSON.stringify([{ tag: 'ul', listStyle: 'lower-roman', children: [] }])),
        [{ tag: 'ul', children: [] }]);
});

test('reopening saved multipart content restores formatting and inline files', async () => {
    const nodes = [
        { tag: 'p', children: ['Mô tả\n', { tag: 'strong', children: ['ABC'] }] },
        { tag: 'div', children: [{ file: '7ff24337-884f-48e2-a473-8f0526a325a9' }] },
        { tag: 'div', children: [{ file: 'f24ba9c0-e5ff-4edf-bdaf-295dc791de02' }] },
    ];
    const form = new FormData();
    form.set('body', 'clubhub-rich-text:v1\n' + JSON.stringify(nodes));
    const request = new Request('http://localhost', { method: 'PUT', body: form });
    const saved = (await request.formData()).get('body');

    assert.match(saved, /^clubhub-rich-text:v1\r\n/);
    assert.deepEqual(editorNodes(saved, ''), nodes);
    assert.deepEqual(readRichText(saved), nodes);
    assert.equal(richTextPlain(saved), 'Mô tả\nABC');
});
