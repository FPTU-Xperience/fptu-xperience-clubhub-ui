import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { FileText, Film, Image, Link2, Paperclip, Upload } from 'lucide-react';
import V2Modal from './modal/V2Modal';
import DetailImage from './DetailImage';
import { droppedEditorialCaret, editorialDrop, editorAttachmentBlocks, insertEditorialBlocks } from './editorial-drop';
import { documentLink, editorialDocumentLinks, editorialPath, editorialTokens } from './editorial-content-data';
import { createEditorNode, editorNodes, readRichText, richLinks, richTextPlain, writeRichText } from './editorial-rich-text';
import { clearEditorialDraft, readEditorialDraft, writeEditorialDraft } from './editorial-draft-storage';
import { appendEditorialUploads, attachmentIds, editorialFileStatus, stageDescriptionFiles } from './description-attachments';
import { applyEditorialList, applyEditorialParagraph, pasteRichText, RichTextToolbar } from './RichTextControls';
import './EditorialContent.scss';

const editorPlaceholder = 'Soạn mô tả hoặc dán ảnh, tệp và liên kết';

export function useEditorialContent(api, scope, id, sessionKey) {
    const path = Number(id) > 0 && api ? editorialPath(scope, id) : null;
    const [loaded, setLoaded] = useState(null);
    const [revision, setRevision] = useState(0);
    useEffect(() => {
        if (!path) return undefined;
        let current = true;
        api.request(path).then((data) => {
            if (current && Array.isArray(data?.files)) setLoaded({ api, path, sessionKey, data });
        }).catch(() => { if (current) setLoaded(null); });
        return () => { current = false; };
    }, [api, path, sessionKey, revision]);
    const data = loaded?.api === api && loaded?.path === path && loaded?.sessionKey === sessionKey ? loaded.data : null;
    const withUrl = (item) => ({ ...item, url: item.publicUrl || `${path}/files/${encodeURIComponent(item.id)}/download` });
    const files = (data?.files || []).map(withUrl);
    const inheritedFiles = (data?.inheritedFiles || []).map(withUrl);
    const descriptionFiles = [...files, ...inheritedFiles];
    const nodes = readRichText(data?.body);
    const gallery = [...descriptionFiles, ...(nodes ? richLinks(nodes) : editorialDocumentLinks(data?.body))];
    return { api, scope, id, path, data, files, descriptionFiles, gallery, draftKey: `clubhub-editorial:${sessionKey}:${path}`,
        update: (value) => setLoaded({ api, path, sessionKey, data: { ...data, ...value } }),
        refresh: () => setRevision((current) => current + 1) };
}

export function AttachmentPreview({ api, file, imageAlt = file.name, enlarge = false }) {
    const [localUrl, setLocalUrl] = useState(null);
    useEffect(() => {
        if (file.publicUrl || (!api && !file.file)) return undefined;
        let active = true;
        let url;
        const source = file.file ? Promise.resolve(file.file) : api.activityResourceBlob(file.url);
        source.then((blob) => {
            if (!active) return;
            url = URL.createObjectURL(blob);
            setLocalUrl(url);
        }).catch(() => {});
        return () => { active = false; if (url) URL.revokeObjectURL(url); };
    }, [api, file.file, file.publicUrl, file.url]);
    const previewUrl = file.publicUrl || localUrl;
    if (!previewUrl) return null;
    return file.mimeType.startsWith('video/')
        ? <video className="editorial-image" src={previewUrl} aria-label={file.name} controls preload="metadata" />
        : enlarge
            ? <DetailImage className="editorial-image" src={previewUrl} viewerSrc={file.publicUrl || file.url || previewUrl} alt={imageAlt} />
            : <img className="editorial-image" src={previewUrl} alt={imageAlt} />;
}

function Attachment({ api, file, preview = false, blockImages = false, insideLink = false, hideImageName = false, enlargeImages = false, label = file.name }) {
    const [error, setError] = useState('');
    const showPreview = preview && file.kind === 'MEDIA';
    const imageOnly = hideImageName && showPreview && file.mimeType.startsWith('image/');
    const thumbnail = showPreview && <AttachmentPreview api={api} file={file} />;
    const download = async () => {
        try {
            setError('');
            const blob = file.file || await api.activityResourceBlob(file.url);
            const url = URL.createObjectURL(blob);
            const anchor = document.createElement('a');
            anchor.href = url;
            anchor.download = file.name;
            anchor.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
        } catch (issue) { setError(issue.message || 'Không thể tải tệp.'); }
    };
    if (blockImages && preview && file.kind === 'MEDIA' && file.mimeType.startsWith('image/')) {
        return <span className="editorial-body-image-block">
            <AttachmentPreview api={api} file={file} imageAlt={file.name || 'Ảnh giới thiệu CLB'} enlarge={!insideLink} />
        </span>;
    }
    if (imageOnly && enlargeImages && !insideLink) {
        return <span className="editorial-attachment"><AttachmentPreview api={api} file={file} enlarge /></span>;
    }
    if (insideLink) return <span className="editorial-attachment">{thumbnail}{!imageOnly && label}</span>;
    return <span className="editorial-attachment">
        {!imageOnly && thumbnail}
        {file.url?.startsWith('https:') ? (
            <a href={file.url} target="_blank" rel="noopener noreferrer" aria-label={imageOnly ? `Mở ảnh ${file.name}` : undefined}>
                {imageOnly ? thumbnail : label}
            </a>
        ) : (
            <button type="button" className={imageOnly ? 'editorial-image-action' : 'v2-button'}
                aria-label={imageOnly ? `Tải ảnh ${file.name}` : undefined} onClick={download}>
                {imageOnly ? thumbnail : label}
            </button>
        )}
        {error && <span role="alert">{error}</span>}
    </span>;
}

function Inline({ value, files, api, blockImages, enlargeImages }) {
    return editorialTokens(value).map(({ text, target, image, emphasis: Emphasis }, index) => {
        if (Emphasis) return <Emphasis key={index}>{text}</Emphasis>;
        if (!target) return text;
        const file = target.startsWith('attachment:') && files.find((item) => item.id === target.slice(11));
        if (file) return <Attachment key={index} api={api} file={file} preview={image} blockImages={blockImages} enlargeImages={enlargeImages} hideImageName />;
        const url = !image && documentLink(target);
        return url ? <a key={index} href={url} target="_blank" rel="noopener noreferrer">{text}</a> : text;
    });
}

export function EditorialBody({ editorial, fallback, fallbackClass, blockImages = false, enlargeImages = false }) {
    const description = readRichText(fallback);
    const body = editorial?.data?.body;
    if (description) return <>
        <RichBody nodes={description} blockImages={blockImages} enlargeImages={enlargeImages} editorial={{ api: editorial?.api, files: editorial?.descriptionFiles ?? [] }} />
        {body && body !== fallback && (
            <details className="editorial-extra">
                <summary>Nội dung bổ sung</summary>
                <EditorialBody editorial={editorial} blockImages={blockImages} enlargeImages={enlargeImages} />
            </details>
        )}
    </>;
    if (!body) return <p className={fallbackClass}>{fallback}</p>;
    const nodes = readRichText(body);
    if (nodes) return <RichBody nodes={nodes} editorial={editorial} blockImages={blockImages} enlargeImages={enlargeImages} />;
    return <div className="editorial-body">{body.split(/\n{2,}/).map((block, index) => {
        const lines = block.split('\n');
        const inline = (value) => <Inline value={value} files={editorial.files} api={editorial.api} blockImages={blockImages} enlargeImages={enlargeImages} />;
        if (lines.every((line) => /^- /.test(line))) return <ul key={index}>{lines.map((line, i) => <li key={i}>{inline(line.slice(2))}</li>)}</ul>;
        if (lines.length === 1 && /^#{1,3} /.test(block)) return <h3 key={index}>{inline(block.replace(/^#{1,3} /, ''))}</h3>;
        return <p key={index}>{inline(block)}</p>;
    })}</div>;
}

function RichBody({ nodes, editorial, blockImages, enlargeImages }) {
    const render = (node, key, insideLink = false) => {
        if (typeof node === 'string') return node;
        if (node.file) {
            const file = editorial?.files.find((item) => item.id === node.file);
            return file && <Attachment key={key} api={editorial.api} file={file} preview blockImages={blockImages} enlargeImages={enlargeImages} insideLink={insideLink} hideImageName />;
        }
        const children = () => node.children.map((child, index) => render(child, index, insideLink || node.tag === 'a'));
        if (node.tag === 'section') return <section key={key} className="editorial-folder" aria-label={node.name}>
            <div className="editorial-folder-name">{node.name}</div>
            {children()}
        </section>;
        if (node.tag === 'div' && node.children.length === 1 && node.children[0]?.file)
            return <div key={key} className="editorial-editor-file-block">{children()}</div>;
        const Tag = node.tag;
        return Tag === 'br' ? <br key={key} /> : (
            <Tag key={key} data-editorial-list={node.listStyle}
                {...(node.href ? { href: node.href, target: '_blank', rel: 'noopener noreferrer' } : {})}>
                {children()}
            </Tag>
        );
    };
    return <div className="editorial-body">{nodes.map((node, index) => render(node, index))}</div>;
}

export function editorialGalleryItems(editorial, description) {
    const nodes = readRichText(description);
    return [...new Map([...editorial.gallery, ...(nodes ? richLinks(nodes) : [])].map((item) => [item.id, item])).values()];
}

export function EditorialGallery({ api, files, kind }) {
    if (!files.length) return null;
    const media = kind === 'MEDIA';
    return <ul className="editorial-gallery">{files.map((file) => <li key={file.id}>
        <Attachment api={api} file={file} preview={media} hideImageName={media}
            label={media && file.mimeType.startsWith('video/') ? (file.publicUrl ? 'Mở video' : 'Tải video') : file.name} />
    </li>)}</ul>;
}

function allowFileDrop(event) {
    if (event.dataTransfer.types.includes('Files')) event.preventDefault();
}

function EditorialFilePanel({ files, onAdd, onDrop, onRemove }) {
    const headingId = useId();
    const [dragging, setDragging] = useState(false);
    return <section className="editorial-file-panel" aria-labelledby={headingId}>
        <div className="editorial-file-panel-heading">
            <Paperclip size={17} aria-hidden="true" />
            <h3 id={headingId}>Tệp đính kèm</h3>
            {files.length > 0 && <span>{files.length} tệp</span>}
        </div>
        <label className={`editorial-file-picker${dragging ? ' is-dragging' : ''}`}
            onDragOver={(event) => {
                allowFileDrop(event);
                if (event.defaultPrevented) setDragging(true);
            }}
            onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false); }}
            onDrop={(event) => {
                setDragging(false);
                event.preventDefault();
                onDrop(event.dataTransfer);
            }}>
            <Upload size={18} aria-hidden="true" />
            <span>Kéo thả hoặc chọn tệp</span>
            <input type="file" multiple
                onChange={(event) => {
                    const picked = [...event.target.files];
                    if (picked.length) onAdd(picked.map((file) => ({ file })));
                    event.target.value = '';
                }} />
        </label>
        {files.length === 0 ? <p className="editorial-file-empty">Chưa có tệp đính kèm.</p> : (
            <ul className="editorial-file-list">{files.map((file) => {
                const Icon = file.kind === 'DOCUMENT' ? FileText : file.mimeType.startsWith('image/') ? Image : Film;
                return <li key={file.id}>
                    <Icon size={17} aria-hidden="true" />
                    <span className="editorial-file-info">
                        <strong>{file.name}</strong>
                        <small>{editorialFileStatus(file)}</small>
                    </span>
                    <button type="button" className="v2-button" aria-label={`Gỡ tệp ${file.name}`} onClick={() => onRemove(file.id)}>Gỡ</button>
                </li>;
            })}</ul>
        )}
    </section>;
}

export function EditorialEditor({ editorial, fallback = '', onClose }) {
    const fieldId = useId();
    const input = useRef(null);
    const selection = useRef(null);
    const [attachmentHosts, setAttachmentHosts] = useState([]);
    const lock = useRef(false);
    const [body, setBody] = useState(editorial.data.body ?? fallback);
    const [files, setFiles] = useState(editorial.files);
    const protectedIds = new Set(attachmentIds(fallback));
    const [link, setLink] = useState('');
    const [title, setTitle] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [restoring, setRestoring] = useState(true);
    const [dirty, setDirty] = useState(false);
    const localWrites = useRef(Promise.resolve());
    const draftKey = editorial.draftKey;
    const version = editorial.data.version || '';
    useEffect(() => {
        let current = true;
        function initialize(value) {
            input.current.replaceChildren(...editorNodes(value, fallback ?? '').map(createEditorNode));
            setAttachmentHosts([...input.current.querySelectorAll('[data-editorial-file]')]);
        }
        initialize(editorial.data.body);
        readEditorialDraft(draftKey).then((draft) => {
            if (!current || !draft || draft.version !== version) return;
            setBody(draft.body);
            initialize(draft.body);
            setFiles([...editorial.files.filter((file) => draft.retained.includes(file.id)), ...draft.pending]);
            if (draft.pendingIds.length !== draft.pending.length) setError('Một số tệp nháp chưa lưu được trên thiết bị. Vui lòng đính kèm lại.');
        }).catch(() => { if (current) setError('Không thể đọc bản nháp trên thiết bị này.'); })
            .finally(() => { if (current) setRestoring(false); });
        return () => { current = false; };
    }, [draftKey, version]);
    useEffect(() => {
        if (!restoring && dirty && !lock.current) {
            localWrites.current = localWrites.current.catch(() => {}).then(() => writeEditorialDraft(draftKey, version, body, files))
                .catch(() => setError('Không thể lưu bản nháp trên thiết bị. Bạn vẫn có thể thử lưu nội dung.'));
        }
    }, [draftKey, version, restoring, dirty, body, files]);
    const syncEditor = () => {
        const value = writeRichText(input.current);
        setError(value.length > 30000 ? 'Nội dung vượt giới hạn lưu trữ. Hãy rút ngắn mô tả.' : '');
        setBody(value);
        setDirty(true);
        setAttachmentHosts([...input.current.querySelectorAll('[data-editorial-file]')]);
    };
    function rememberSelection() {
        const current = window.getSelection();
        if (current?.rangeCount && input.current.contains(current.getRangeAt(0).commonAncestorContainer))
            selection.current = current.getRangeAt(0).cloneRange();
    }
    function command(action, value) {
        rememberSelection();
        const field = input.current;
        const current = window.getSelection();
        field.focus();
        const range = selection.current;
        if (!current) return;
        if (range && field.contains(range.commonAncestorContainer)) {
            current.removeAllRanges();
            current.addRange(range);
        } else {
            current.selectAllChildren(field);
            current.collapseToEnd();
        }
        if (action === 'listStyle') applyEditorialList(value);
        else if (action === 'formatBlock' && value === 'p') applyEditorialParagraph(field);
        else document.execCommand(action, false, value);
        rememberSelection();
        syncEditor();
    }
    function insertNodes(nodes) {
        const container = document.createElement('div');
        container.append(...nodes.map(createEditorNode));
        command('insertHTML', container.innerHTML);
    }
    const insertLink = (name, href) => insertNodes([{ tag: 'a', href, children: [name] }, ' ']);
    function addFiles(items, dropRange) {
        if (lock.current || restoring || !items.length) return;
        try {
            const added = editorAttachmentBlocks(items, (picked) => stageDescriptionFiles(picked, files));
            if ([...files, ...added.files].reduce((sum, file) => sum + file.sizeBytes, 0) > 50 * 1024 * 1024)
                throw new Error('Tổng dung lượng tối đa 50 MB.');
            insertEditorialBlocks(input.current, added.nodes, dropRange || selection.current);
            rememberSelection();
            syncEditor();
            setFiles([...files, ...added.files]);
        } catch (issue) { setError(issue.message); }
    }
    async function addDroppedFiles(transfer, range) {
        if (lock.current || restoring) return;
        try {
            addFiles(await editorialDrop(transfer), range);
        } catch (issue) {
            setError(issue.message || 'Không thể đọc thư mục đã thả.');
        }
    }
    async function save(event) {
        event.preventDefault();
        if (lock.current || restoring) return;
        const value = writeRichText(input.current);
        if (value.length > 30000) {
            setError('Nội dung vượt giới hạn lưu trữ. Hãy rút ngắn mô tả.');
            return;
        }
        lock.current = true;
        setBusy(true);
        setError('');
        try {
            const form = new FormData();
            form.set('body', value);
            form.set('version', editorial.data.version || '');
            form.set('retain', JSON.stringify(files.filter((file) => !file.file).map((file) => file.id)));
            await appendEditorialUploads(form, editorial.api, editorial.scope, editorial.id, files.filter((file) => file.file));
            const saved = await editorial.api.request(editorial.path, { method: 'PUT', body: form });
            if (!saved?.version || !Array.isArray(saved.files)) throw new Error('Máy chủ chưa xác nhận lưu nội dung.');
            await localWrites.current;
            await clearEditorialDraft(draftKey).catch(() => {});
            editorial.update(saved);
            onClose();
        } catch (issue) { setError(issue.message || 'Không thể lưu nội dung.'); }
        finally { lock.current = false; setBusy(false); }
    }
    return <V2Modal title="Chỉnh sửa nội dung" wide className="editorial-modal" onClose={() => !busy && onClose()}>
        <form className="editorial-editor" onSubmit={save}>
            <fieldset className="editorial-editor-layout" disabled={busy || restoring}>
                <div className="editorial-editor-content">
                    <span id={fieldId}>Mô tả</span>
                    <RichTextToolbar editorRef={input} selectionRef={selection} onCommand={command} />
                    <div ref={input} className="editorial-rich-input editorial-body" role="textbox" aria-labelledby={fieldId} aria-multiline="true"
                        aria-disabled={busy || restoring} contentEditable={!busy && !restoring} tabIndex={busy || restoring ? -1 : 0}
                        aria-placeholder={editorPlaceholder}
                        data-placeholder={!richTextPlain(body).trim() && attachmentIds(body).size === 0 ? editorPlaceholder : undefined}
                        onInput={() => { rememberSelection(); syncEditor(); }}
                        onBlur={rememberSelection} onMouseUp={rememberSelection} onKeyUp={rememberSelection}
                        onDragOver={(event) => event.preventDefault()}
                        onDrop={(event) => {
                            event.preventDefault();
                            const range = droppedEditorialCaret(input.current, event.clientX, event.clientY);
                            addDroppedFiles(event.dataTransfer, range);
                        }}
                        onPaste={(event) => {
                            event.preventDefault();
                            rememberSelection();
                            const pasted = [...event.clipboardData.files];
                            if (pasted.length) { addFiles(pasted.map((file) => ({ file }))); return; }
                            const plain = event.clipboardData.getData('text/plain');
                            const url = documentLink(plain);
                            if (url) { insertLink(new URL(url).hostname, url); return; }
                            pasteRichText(event.clipboardData, command);
                        }} />
                    {attachmentHosts.map((host, index) => {
                        const file = files.find((item) => item.id === host.dataset.editorialFile);
                        return file && createPortal(<span className="editorial-attachment">
                            {file.kind === 'MEDIA' && <AttachmentPreview api={editorial.api} file={file} />}
                            {!file.mimeType.startsWith('image/') && <span>{file.name}</span>}
                        </span>, host, `${file.id}:${index}`);
                    })}
                    <div className="editorial-link-fields">
                        <input aria-label="Tên tài liệu" placeholder="Tên tài liệu" value={title} onChange={(event) => setTitle(event.target.value)} />
                        <input aria-label="Liên kết tài liệu" placeholder="https://…" value={link} onChange={(event) => setLink(event.target.value)} />
                        <button type="button" className="v2-button" onClick={() => {
                            const url = documentLink(link);
                            if (!url) { setError('Nhập liên kết HTTPS hợp lệ.'); return; }
                            insertLink(title || new URL(url).hostname, url);
                            setLink('');
                            setTitle('');
                        }}><Link2 size={15} /> Thêm liên kết</button>
                    </div>
                </div>
                <EditorialFilePanel files={files.filter((file) => !protectedIds.has(file.id))} onAdd={addFiles} onDrop={addDroppedFiles}
                    onRemove={(id) => {
                    attachmentHosts.filter((host) => host.dataset.editorialFile === id)
                        .forEach((host) => (host.closest('.editorial-editor-file-block') || host).remove());
                    setFiles(files.filter((file) => file.id !== id));
                    syncEditor();
                }} />
            </fieldset>
            {error && <p role="alert">{error}</p>}
            <footer><button type="button" className="v2-button" disabled={busy} onClick={onClose}>Hủy</button>
                <button className="v2-button v2-button--primary" disabled={busy || restoring}>{busy ? 'Đang lưu…' : 'Lưu nội dung'}</button></footer>
        </form>
    </V2Modal>;
}
