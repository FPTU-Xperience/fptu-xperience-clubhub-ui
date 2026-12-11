import { createEditorNode } from './editorial-rich-text';

const maxFiles = 20;

export function droppedEditorialCaret(root, x, y) {
    const caret = document.caretPositionFromPoint?.(x, y);
    const range = caret ? document.createRange() : document.caretRangeFromPoint?.(x, y);
    if (caret) range.setStart(caret.offsetNode, caret.offset);
    if (!range || !root.contains(range.startContainer)) return null;
    const anchor = range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement;
    const attachment = anchor?.closest('[data-editorial-file]');
    if (attachment) {
        const block = attachment.closest('.editorial-editor-file-block') || attachment;
        const bounds = block.getBoundingClientRect();
        if (y < bounds.top + bounds.height / 2) range.setStartBefore(block);
        else range.setStartAfter(block);
    }
    range.collapse(true);
    return range;
}

export async function editorialDrop(dataTransfer) {
    const items = [...(dataTransfer.items ?? [])].filter((item) => item.kind === 'file')
        .map((item) => ({ entry: item.webkitGetAsEntry?.(), file: item.getAsFile() }));
    const fallback = [...dataTransfer.files];
    if (!items.length) return fallback.map((file) => ({ file }));
    let count = 0;

    async function walk(entry, file, depth = 0) {
        if (depth > 20) throw new Error('Thư mục có quá nhiều cấp lồng nhau.');
        if (!entry?.isDirectory) {
            const content = file || (entry?.isFile && await new Promise((resolve, reject) => entry.file(resolve, reject)));
            if (!content) return null;
            if (++count > maxFiles) throw new Error('Mỗi trang hỗ trợ tối đa 20 tệp.');
            return { file: content };
        }
        const reader = entry.createReader();
        const children = [];
        for (;;) {
            const batch = await new Promise((resolve, reject) => reader.readEntries(resolve, reject));
            if (!batch.length) break;
            for (const child of batch) {
                const item = await walk(child, null, depth + 1);
                if (item) children.push(item);
            }
        }
        return children.length ? { name: entry.name, children } : null;
    }

    const result = [];
    for (const { entry, file } of items) {
        const item = await walk(entry, file);
        if (item) result.push(item);
    }
    return result;
}

export function editorAttachmentBlocks(items, stageFiles) {
    function flatten(entries) {
        return entries.flatMap((item) => item.file ? [item.file] : flatten(item.children));
    }
    const files = stageFiles(flatten(items));
    const ids = files.map((row) => row.id)[Symbol.iterator]();
    function blocks(entries) {
        return entries.map((item) => item.file
            ? { tag: 'div', children: [{ file: ids.next().value }] }
            : { tag: 'section', name: item.name, children: blocks(item.children) });
    }
    return { files, nodes: blocks(items) };
}

export function insertEditorialBlocks(root, nodes, caret) {
    root.focus();
    const range = caret?.cloneRange() ?? document.createRange();
    if (!caret || !root.contains(range.startContainer)) {
        range.selectNodeContents(root);
        range.collapse(false);
    } else range.collapse(true);

    const anchor = range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement;
    const block = anchor?.closest('p, h1, h2, h3, h4, li, div');
    const elements = nodes.map(createEditorNode);
    let next = document.createElement('p');
    next.append(document.createElement('br'));

    if (block && block !== root && root.contains(block) && !block.classList.contains('editorial-editor-file-block')) {
        const tail = document.createRange();
        tail.selectNodeContents(block);
        tail.setStart(range.startContainer, range.startOffset);
        const rest = tail.extractContents();
        if (rest.textContent.trim() || rest.querySelector('[data-editorial-file]')) {
            if (block.localName !== 'li') next = block.cloneNode(false);
            next.replaceChildren(rest);
        }
        if (block.localName === 'li') block.append(...elements, next);
        else {
            block.after(...elements, next);
            if (!block.textContent.trim() && !block.querySelector('[data-editorial-file]')) block.remove();
        }
    } else {
        const content = document.createDocumentFragment();
        content.append(...elements, next);
        range.insertNode(content);
    }

    const selection = window.getSelection();
    const position = document.createRange();
    position.selectNodeContents(next);
    position.collapse(true);
    selection.removeAllRanges();
    selection.addRange(position);
}
