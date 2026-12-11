import { useEffect, useState } from 'react';
import { Bold, Italic, Pilcrow } from 'lucide-react';
import { createEditorNode, editorialListTags, headingTags, readRichText, writeRichText } from './editorial-rich-text';

const inlineStyles = [
    ['In đậm', Bold, 'bold'],
    ['In nghiêng', Italic, 'italic'],
];
const lists = [
    ['disc', 'Chấm tròn', ['•', '•']],
    ['circle', 'Vòng tròn', ['◦', '◦']],
    ['square', 'Ô vuông', ['▪', '▪']],
    ['decimal', 'Đánh số', ['1.', '2.']],
    ['lower-alpha', 'Chữ cái', ['a.', 'b.']],
    ['lower-roman', 'Số La Mã', ['i.', 'ii.']],
];

function selectionElement() {
    const node = window.getSelection()?.anchorNode;
    return node?.nodeType === 1 ? node : node?.parentElement;
}

export function applyEditorialList(style) {
    const anchor = selectionElement();
    const editor = anchor?.closest('[contenteditable="true"]');
    if (!editor) return;
    const activeLists = () => {
        const range = window.getSelection().getRangeAt(0);
        const selected = range.collapsed ? [] : selectedTextElements(editor, range);
        return (selected.length ? selected : [selectionElement()]).map((node) => node?.closest('ul, ol'));
    };
    const current = activeLists();
    const tag = Object.hasOwn(editorialListTags, style) ? editorialListTags[style] : null;
    const command = (name) => name === 'ul' ? 'insertUnorderedList' : 'insertOrderedList';
    if (!tag) {
        for (const type of ['ul', 'ol']) {
            if (activeLists().some((node) => node?.localName === type)) document.execCommand(command(type), false);
        }
        return;
    }
    if (current.some((node) => node?.localName !== tag)) document.execCommand(command(tag), false);
    for (const list of new Set(activeLists())) {
        if (list?.localName === tag) list.dataset.editorialList = style;
    }
}

export function applyEditorialParagraph(editor) {
    const selection = window.getSelection();
    if (!selection?.rangeCount) return;
    const range = selection.getRangeAt(0);
    const selector = headingTags.join(',');
    const headings = range.collapsed
        ? [selectionElement()?.closest(selector)].filter((node) => node && editor.contains(node))
        : [...editor.querySelectorAll(selector)].filter((node) => {
            const contents = document.createRange();
            contents.selectNodeContents(node);
            return range.compareBoundaryPoints(Range.END_TO_START, contents) < 0
                && range.compareBoundaryPoints(Range.START_TO_END, contents) > 0;
        });
    if (!headings.length) return;

    // Changing each heading separately preserves paragraph breaks and existing inline styles.
    const { anchorNode, anchorOffset, focusNode, focusOffset } = selection;
    const replacements = new Map();
    for (const heading of headings) {
        const paragraph = document.createElement('p');
        const parent = heading.parentNode;
        parent.replaceChild(paragraph, heading);
        paragraph.append(...heading.childNodes);
        replacements.set(heading, paragraph);
    }
    selection.setBaseAndExtent(replacements.get(anchorNode) ?? anchorNode, anchorOffset,
        replacements.get(focusNode) ?? focusNode, focusOffset);
}

function selectedTextElements(editor, range) {
    const nodes = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
    const selected = [];
    for (let node = nodes.nextNode(); node; node = nodes.nextNode()) {
        if (!node.data || !range.intersectsNode(node) || node.parentElement.closest('[contenteditable="false"]')) continue;
        const start = node === range.startContainer ? range.startOffset : 0;
        const end = node === range.endContainer ? range.endOffset : node.length;
        if (start < end) selected.push(node.parentElement);
    }
    return selected;
}

function FormatButton({ label, active, disabled, onClick, children }) {
    return <button type="button" aria-label={label} title={label} aria-pressed={active} disabled={disabled}
        onMouseDown={(event) => event.preventDefault()} onClick={onClick}>
        {children}
    </button>;
}

export function RichTextToolbar({ editorRef, selectionRef, onCommand, disabled }) {
    const [formats, setFormats] = useState({ heading: 'p', list: 'none', bold: false, italic: false });
    function refresh() {
        const editor = editorRef.current;
        const selection = window.getSelection();
        if (!editor || !selection?.rangeCount || !editor.contains(selection.anchorNode) || !editor.contains(selection.focusNode)) return;
        const range = selection.getRangeAt(0);
        selectionRef.current = range.cloneRange();
        const selected = range.collapsed ? [] : selectedTextElements(editor, range);
        const element = selected[0] || selectionElement();
        const heading = element.closest(headingTags.join(','))?.localName ?? 'p';
        const list = element.closest('ul, ol');
        const style = list?.dataset.editorialList || (list ? (list.localName === 'ol' ? 'decimal' : 'disc') : 'none');
        const styles = selected.map((node) => window.getComputedStyle(node));
        const bold = selected.length ? selected.every((node, index) => Number(styles[index].fontWeight) >= 600
            && (!node.closest(headingTags.join(',')) || Boolean(node.closest('strong, b')))) : document.queryCommandState('bold');
        const italic = styles.length ? styles.every((item) => /^(italic|oblique)/.test(item.fontStyle)) : document.queryCommandState('italic');
        setFormats((current) => current.heading === heading && current.list === style
            && current.bold === bold && current.italic === italic ? current : { heading, list: style, bold, italic });
    }

    useEffect(() => {
        const editor = editorRef.current;
        document.addEventListener('selectionchange', refresh);
        editor?.addEventListener('input', refresh);
        return () => {
            document.removeEventListener('selectionchange', refresh);
            editor?.removeEventListener('input', refresh);
        };
    }, [editorRef, selectionRef]);

    function apply(action, value) {
        onCommand(action, value);
        refresh();
    }

    return <div className="editorial-tools" role="group" aria-label="Định dạng nội dung">
        <div className="editorial-tool-group" role="group" aria-label="Kiểu đoạn văn">
            <FormatButton label="Đoạn văn" active={formats.heading === 'p'} disabled={disabled}
                onClick={() => apply('formatBlock', 'p')}><Pilcrow size={17} aria-hidden="true" /></FormatButton>
            {headingTags.map((tag, index) => (
                <FormatButton key={tag} label={`Tiêu đề ${index + 1}`} active={formats.heading === tag} disabled={disabled}
                    onClick={() => apply('formatBlock', formats.heading === tag ? 'p' : tag)}>
                    <span className="editorial-heading-icon" aria-hidden="true">H{index + 1}</span>
                </FormatButton>
            ))}
        </div>
        <div className="editorial-tool-group" role="group" aria-label="Kiểu chữ">
            {inlineStyles.map(([label, Icon, action]) => (
                <FormatButton key={action} label={label} active={formats[action]} disabled={disabled} onClick={() => apply(action)}>
                    <Icon size={17} aria-hidden="true" />
                </FormatButton>
            ))}
        </div>
        <div className="editorial-tool-group" role="group" aria-label="Kiểu danh sách">
            {lists.map(([value, label, markers]) => (
                <FormatButton key={value} label={label} active={formats.list === value} disabled={disabled}
                    onClick={() => apply('listStyle', formats.list === value ? 'none' : value)}>
                    <span className="editorial-list-icon" aria-hidden="true">
                        {markers.map((marker, index) => <span key={index}>{marker}</span>)}
                    </span>
                </FormatButton>
            ))}
        </div>
    </div>;
}

export function pasteRichText(clipboard, command) {
    const html = clipboard.getData('text/html');
    if (html) {
        const template = document.createElement('template');
        template.innerHTML = html;
        const container = document.createElement('div');
        container.append(...readRichText(writeRichText(template.content)).filter((node) => !node.file).map(createEditorNode));
        if (container.textContent.trim()) {
            command('insertHTML', container.innerHTML);
            return;
        }
    }
    command('insertText', clipboard.getData('text/plain'));
}
