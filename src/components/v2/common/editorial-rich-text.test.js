import assert from 'node:assert/strict';
import test from 'node:test';
import { readRichText, richTextPlain } from './editorial-rich-text.js';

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
