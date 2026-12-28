import { documentLink, editorialTokens } from './editorial-content-data.js';

const prefix = 'clubhub-rich-text:v1\n';
const storedPrefix = /^clubhub-rich-text:v1\r?\n/;
export const headingTags = ['h1', 'h2', 'h3', 'h4'];
export const editorialListTags = { disc: 'ul', circle: 'ul', square: 'ul', decimal: 'ol', 'lower-alpha': 'ol', 'lower-roman': 'ol' };
const tags = new Set(['p', 'div', 'br', 'strong', 'em', ...headingTags, 'ul', 'ol', 'li', 'a', 'section']);
const blockTags = new Set(['p', 'div', ...headingTags, 'li', 'ul', 'ol', 'section']);
const aliases = { b: 'strong', i: 'em' };
const fileId = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

function cleanFolderName(name) {
    return typeof name === 'string' ? name.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 200) : '';
}

export function readRichText(value) {
    const marker = typeof value === 'string' && value.match(storedPrefix)?.[0];
    if (!marker) return null;
    function clean(nodes, depth = 0) {
        if (!Array.isArray(nodes) || depth > 30) return [];
        return nodes.flatMap((node) => {
            if (typeof node === 'string') return [node];
            if (typeof node?.file === 'string' && fileId.test(node.file)) return [{ file: node.file }];
            if (!tags.has(node?.tag)) return [];
            const children = clean(node.children, depth + 1);
            if (node.tag === 'section') {
                const name = cleanFolderName(node.name);
                return name && children.length ? [{ tag: 'section', name, children }] : children;
            }
            if (node.tag === 'a') {
                const href = documentLink(node.href);
                return href ? [{ tag: 'a', children, href }] : children;
            }
            const listStyle = Object.hasOwn(editorialListTags, node.listStyle) && editorialListTags[node.listStyle] === node.tag
                ? node.listStyle : undefined;
            return [{ tag: node.tag, children, ...(listStyle ? { listStyle } : {}) }];
        });
    }
    try { return clean(JSON.parse(value.slice(marker.length))); }
    catch { return []; }
}

function legacyInline(value) {
    return editorialTokens(value).map(({ text, target, emphasis }) => {
        if (target?.startsWith('attachment:') && fileId.test(target.slice(11))) return { file: target.slice(11) };
        if (emphasis) return { tag: emphasis, children: [text] };
        const href = target && documentLink(target);
        return href ? { tag: 'a', href, children: [text] } : text;
    });
}

export function editorNodes(value, fallback) {
    return readRichText(value) ?? (value ?? fallback).split(/\n{2,}/).map((block) => {
        if (value != null) {
            const lines = block.split('\n');
            if (lines.every((line) => line.startsWith('- ')))
                return { tag: 'ul', children: lines.map((line) => ({ tag: 'li', children: legacyInline(line.slice(2)) })) };
            if (/^#{1,3} [^\n]+$/.test(block))
                return { tag: 'h3', children: legacyInline(block.replace(/^#{1,3} /, '')) };
        }
        return { tag: 'p', children: value == null ? [block] : legacyInline(block) };
    });
}

export function richLinks(nodes) {
    const text = (node) => typeof node === 'string' ? node : (node.children ?? []).map(text).join('');
    function visit(items) {
        return items.flatMap((node) => {
            if (node.tag === 'a') return [{ url: node.href, name: text(node).trim() || node.href }];
            return node.children ? visit(node.children) : [];
        });
    }
    return [...new Map(visit(nodes).map(({ url, name }) => [url, { id: url, name, url, kind: 'DOCUMENT' }])).values()];
}

function textOf(nodes) {
    return nodes.map((node) => {
        if (typeof node === 'string') return node;
        if (node.tag === 'br') return '\n';
        const text = textOf(node.children ?? []);
        return blockTags.has(node.tag) ? text + '\n' : text;
    }).join('');
}

export function richTextPlain(value) {
    const nodes = readRichText(value);
    return nodes ? textOf(nodes).trim() : (value ?? '');
}

export function appendRichText(value, additions) {
    const nodes = [...textNodes(value)];
    const originalLength = nodes.length;
    const stored = nodes.map((node) => JSON.stringify(node));
    for (const part of additions) {
        const added = textNodes(part);
        if (!added.length) continue;
        const keys = added.map((node) => JSON.stringify(node));
        if (stored.some((_, start) => keys.every((key, offset) => stored[start + offset] === key))) continue;
        nodes.push(...added);
        stored.push(...keys);
    }
    return nodes.length > originalLength ? prefix + JSON.stringify(nodes) : (value ?? '');
}

function textNodes(value) {
    return richTextPlain(value).trim() ? (readRichText(value) ?? editorNodes(null, value.trim())) : [];
}

export function writeRichText(root) {
    function read(nodes, depth = 0) {
        if (depth > 30) return [];
        return [...nodes].flatMap((node) => {
            if (node.nodeType === 3) return node.data ? [node.data] : [];
            if (node.nodeType !== 1 || node.matches('script, style, iframe, object, template')) return [];
            const id = node.dataset.editorialFile;
            if (id && fileId.test(id)) return [{ file: id }];
            const tag = aliases[node.localName] || node.localName;
            const children = read(node.childNodes, depth + 1);
            if (!tags.has(tag)) return children;
            if (tag === 'section') {
                const name = cleanFolderName(node.dataset.editorialFolder);
                return name && children.length ? [{ tag, name, children }] : children;
            }
            if (tag === 'a') {
                const href = documentLink(node.getAttribute('href'));
                return href ? [{ tag, href, children }] : children;
            }
            const listStyle = node.dataset.editorialList;
            return [{ tag, children, ...(Object.hasOwn(editorialListTags, listStyle) && editorialListTags[listStyle] === tag ? { listStyle } : {}) }];
        });
    }
    const blocks = [];
    let inline = [];
    function flushParagraph() {
        if (inline.length) blocks.push({ tag: 'p', children: inline });
        inline = [];
    }
    for (const node of read(root.childNodes)) {
        if (blockTags.has(node.tag) || node.file) {
            flushParagraph();
            blocks.push(node);
        } else inline.push(node);
    }
    flushParagraph();
    return prefix + JSON.stringify(blocks);
}

export function createEditorNode(node) {
    if (typeof node === 'string') return document.createTextNode(node);
    const element = document.createElement(node.file ? 'span' : node.tag);
    if (node.file) {
        element.dataset.editorialFile = node.file;
        element.contentEditable = 'false';
    } else {
        if (node.href) element.href = node.href;
        if (node.listStyle) element.dataset.editorialList = node.listStyle;
        if (node.tag === 'section') {
            element.dataset.editorialFolder = node.name;
            element.setAttribute('aria-label', node.name);
        }
        element.append(...node.children.map(createEditorNode));
        if (node.tag === 'div' && node.children.length === 1 && node.children[0]?.file)
            element.classList.add('editorial-editor-file-block');
    }
    return element;
}
