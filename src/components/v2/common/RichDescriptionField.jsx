import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link2, Paperclip } from 'lucide-react';
import { AttachmentPreview, EditorialPublicOption } from './EditorialContent';
import { applyEditorialList, pasteRichText, RichTextToolbar } from './RichTextControls';
import { droppedEditorialCaret, editorialDrop, editorAttachmentBlocks, insertEditorialBlocks } from './editorial-drop';
import { documentLink } from './editorial-content-data';
import { allowsPublicEditorialUpload, attachmentIds, stageDescriptionFiles } from './description-attachments';
import { createEditorNode, editorNodes, readRichText, richTextPlain, writeRichText } from './editorial-rich-text';
import './EditorialContent.scss';

export default function RichDescriptionField({ id, name, label, value, onChange, disabled, maxLength, required, draft, editorial }) {
    const labelId = useId();
    const counterId = useId();
    const input = useRef(null);
    const written = useRef(null);
    const selection = useRef(null);
    const restored = useRef(null);
    const staged = useRef([]);
    const [hosts, setHosts] = useState([]);
    const [linkOpen, setLinkOpen] = useState(false);
    const [linkName, setLinkName] = useState('');
    const [linkUrl, setLinkUrl] = useState('');
    const [error, setError] = useState('');
    const locked = disabled || Boolean(draft && !draft.ready);
    const files = [...(editorial?.descriptionFiles || []), ...(draft?.pending || [])];

    useEffect(() => {
        if (!draft?.ready || restored.current === draft.key) return;
        restored.current = draft.key;
        staged.current = draft.pending;
        if (typeof draft.body === 'string' && draft.body !== value) onChange(draft.body);
    }, [draft, value, onChange]);

    useEffect(() => {
        if (written.current === value) return;
        input.current.replaceChildren(...editorNodes(readRichText(value) ? value : null, value ?? '').map(createEditorNode));
        written.current = value;
        selection.current = null;
        setHosts([...input.current.querySelectorAll('[data-editorial-file]')]);
    }, [value]);

    function remember() {
        const current = window.getSelection();
        if (current?.rangeCount && input.current.contains(current.getRangeAt(0).commonAncestorContainer))
            selection.current = current.getRangeAt(0).cloneRange();
    }

    function update() {
        const formatted = writeRichText(input.current);
        const ids = attachmentIds(formatted);
        written.current = richTextPlain(formatted).trim() || ids.size ? formatted : '';
        staged.current = staged.current.filter((row) => ids.has(row.id));
        draft?.update(written.current, staged.current);
        setHosts([...input.current.querySelectorAll('[data-editorial-file]')]);
        onChange(written.current);
        remember();
    }

    function command(action, argument) {
        if (locked) return;
        remember();
        input.current.focus();
        const current = window.getSelection();
        if (selection.current && input.current.contains(selection.current.commonAncestorContainer)) {
            current.removeAllRanges();
            current.addRange(selection.current);
        } else {
            current.selectAllChildren(input.current);
            current.collapseToEnd();
        }
        if (action === 'listStyle') applyEditorialList(argument);
        else document.execCommand(action, false, argument);
        update();
    }

    function insert(nodes) {
        const container = document.createElement('div');
        container.append(...nodes.map(createEditorNode));
        command('insertHTML', container.innerHTML);
    }

    function addFiles(items, dropRange) {
        if (!draft || locked || !items.length) return;
        try {
            const added = editorAttachmentBlocks(items, (picked) => stageDescriptionFiles(picked, files));
            staged.current = [...staged.current, ...added.files];
            insertEditorialBlocks(input.current, added.nodes, dropRange || selection.current);
            update();
            setError('');
        } catch (issue) {
            setError(issue.message);
        }
    }

    function addLink() {
        const href = documentLink(linkUrl);
        if (!href) { setError('Nhập liên kết HTTPS hợp lệ.'); return; }
        insert([{ tag: 'a', href, children: [linkName.trim() || new URL(href).hostname] }, ' ']);
        setError('');
        setLinkOpen(false);
        setLinkName('');
        setLinkUrl('');
    }

    return <div className="editorial-editor rich-description-field">
        <span id={labelId}>{label}</span>
        <div className="rich-description-actions">
            <RichTextToolbar editorRef={input} selectionRef={selection} disabled={locked} onCommand={command} />
            <button type="button" className="v2-button" aria-expanded={linkOpen} disabled={locked}
                onMouseDown={(event) => event.preventDefault()} onClick={() => setLinkOpen((open) => !open)}>
                <Link2 size={16} aria-hidden="true" /> Thêm liên kết
            </button>
            {draft && <label className="rich-description-picker v2-button">
                <Paperclip size={16} aria-hidden="true" /> Chọn tệp
                <input type="file" multiple disabled={locked} aria-label="Chọn tệp"
                    accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png,.webp,.mp4,.webm"
                    onChange={(event) => {
                        addFiles([...event.target.files].map((file) => ({ file })));
                        event.target.value = '';
                    }} />
            </label>}
        </div>
        <div ref={input} id={id} name={name} role="textbox" aria-labelledby={labelId} aria-describedby={counterId}
            aria-multiline="true" aria-required={required || undefined} aria-disabled={locked || undefined}
            aria-invalid={value.length > maxLength || undefined} contentEditable={!locked}
            className="editorial-rich-input editorial-body" data-placeholder="Nhập mô tả, dán ảnh hoặc kéo thả tệp"
            onInput={update} onBlur={remember} onMouseUp={remember} onKeyUp={remember}
            onDragOver={(event) => event.preventDefault()}
            onDrop={async (event) => {
                event.preventDefault();
                if (locked || !draft) return;
                const range = droppedEditorialCaret(input.current, event.clientX, event.clientY);
                try {
                    const items = await editorialDrop(event.dataTransfer);
                    addFiles(items, range);
                } catch (issue) {
                    setError(issue.message || 'Không thể đọc thư mục đã thả.');
                }
            }}
            onPaste={(event) => {
                event.preventDefault();
                remember();
                const files = [...event.clipboardData.files];
                if (files.length) { addFiles(files.map((file) => ({ file }))); return; }
                const href = documentLink(event.clipboardData.getData('text/plain'));
                if (href) { insert([{ tag: 'a', href, children: [href] }, ' ']); return; }
                pasteRichText(event.clipboardData, command);
            }} />
        {hosts.map((host, index) => {
            const file = files.find((row) => row.id === host.dataset.editorialFile);
            if (!file) return createPortal(<span>Đang tải tệp…</span>, host, index);
            return createPortal(<span className="editorial-attachment">
                {file.kind === 'MEDIA' && <AttachmentPreview api={editorial?.api} file={file} />}
                <span>{file.name}{file.file ? ' · Bản nháp' : ''}</span>
                {allowsPublicEditorialUpload(file) && <EditorialPublicOption file={file} disabled={locked} onChange={(checked) => {
                    staged.current = staged.current.map((row) => row.id === file.id ? { ...row, publicOnSave: checked } : row);
                    draft.update(written.current, staged.current);
                }} />}
                <button type="button" className="v2-button" aria-label={`Gỡ tệp ${file.name}`} disabled={locked}
                    onClick={() => { (host.closest('.editorial-editor-file-block') || host).remove(); update(); }}>Gỡ</button>
            </span>, host, index);
        })}
        {linkOpen && <div className="editorial-link-fields">
            <input aria-label="Tên liên kết" placeholder="Tên liên kết" value={linkName} onChange={(event) => setLinkName(event.target.value)} />
            <input aria-label="URL liên kết" placeholder="https://…" value={linkUrl}
                onChange={(event) => setLinkUrl(event.target.value)}
                onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); addLink(); } }} />
            <button type="button" className="v2-button" disabled={locked} onClick={addLink}>Chèn liên kết</button>
        </div>}
        {(error || draft?.storageError) && <p role="alert">{error || draft.storageError}</p>}
        <small id={counterId}>{value.length}/{maxLength} ký tự lưu trữ</small>
    </div>;
}
