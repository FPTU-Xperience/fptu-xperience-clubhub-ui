import { documentLink, editorialTokens } from './editorial-content-data.js';

const prefix = 'clubhub-rich-text:v1\n';
const tags = new Set(['p', 'div', 'br', 'strong', 'em', 'h3', 'ul', 'ol', 'li', 'a']);
const aliases = { b: 'strong', i: 'em', h1: 'h3', h2: 'h3', h4: 'h3' };
const fileId = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

export function readRichText(value) {
    if (!value?.startsWith(prefix)) return null;
    function clean(nodes, depth = 0) {
        if (!Array.isArray(nodes) || depth > 30) return [];
        return nodes.flatMap((node) => {
            if (typeof node === 'string') return [node];
            if (typeof node?.file === 'string' && fileId.test(node.file)) return [{ file: node.file }];
            if (!tags.has(node?.tag)) return [];
            const children = clean(node.children, depth + 1);
            if (node.tag === 'a') {
                const href = documentLink(node.href);
                return href ? [{ tag: 'a', children, href }] : children;
            }
            return [{ tag: node.tag, children }];
        });
    }
    try { return clean(JSON.parse(value.slice(prefix.length))); }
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

const blockTags = new Set(['p', 'div', 'h3', 'li', 'ul', 'ol']);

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
            if (tag === 'a') {
                const href = documentLink(node.getAttribute('href'));
                return href ? [{ tag, href, children }] : children;
            }
            return [{ tag, children }];
        });
    }
    return prefix + JSON.stringify(read(root.childNodes));
}

export function createEditorNode(node) {
    if (typeof node === 'string') return document.createTextNode(node);
    const element = document.createElement(node.file ? 'span' : node.tag);
    if (node.file) {
        element.dataset.editorialFile = node.file;
        element.contentEditable = 'false';
    } else {
        if (node.href) element.href = node.href;
        element.append(...node.children.map(createEditorNode));
    }
    return element;
}
