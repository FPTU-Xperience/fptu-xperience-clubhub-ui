import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { FileText, Film, Image, Link2, Paperclip, Upload } from 'lucide-react';
import V2Modal from './modal/V2Modal';
import { validateActivityFile } from '../activity-detail/activity-resources-data';
import { documentLink, editorialDocumentLinks, editorialPath, editorialTokens } from './editorial-content-data';
import { createEditorNode, editorNodes, readRichText, richLinks, writeRichText } from './editorial-rich-text';
import { clearEditorialDraft, readEditorialDraft, writeEditorialDraft } from './editorial-draft-storage';
import { attachmentIds } from './description-attachments';
import { pasteRichText, RichTextToolbar } from './RichTextControls';
import './EditorialContent.scss';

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
    const withUrl = (item) => ({ ...item, url: `${path}/files/${encodeURIComponent(item.id)}/download` });
    const files = (data?.files || []).map(withUrl);
    const inheritedFiles = (data?.inheritedFiles || []).map(withUrl);
    const descriptionFiles = [...files, ...inheritedFiles];
    const nodes = readRichText(data?.body);
    const gallery = [...descriptionFiles, ...(nodes ? richLinks(nodes) : editorialDocumentLinks(data?.body))];
    return { api, path, data, files, descriptionFiles, gallery, draftKey: `clubhub-editorial:${sessionKey}:${path}`,
        update: (value) => setLoaded({ api, path, sessionKey, data: { ...data, ...value } }),
        refresh: () => setRevision((current) => current + 1) };
}

export function AttachmentPreview({ api, file }) {
    const [previewUrl, setPreviewUrl] = useState(null);
    useEffect(() => {
        let active = true;
        let url;
        const source = file.file ? Promise.resolve(file.file) : api.activityResourceBlob(file.url);
        source.then((blob) => {
            if (!active) return;
            url = URL.createObjectURL(blob);
            setPreviewUrl(url);
        }).catch(() => {});
        return () => { active = false; if (url) URL.revokeObjectURL(url); };
    }, [api, file.file, file.url]);
    if (!previewUrl) return null;
    return file.mimeType.startsWith('video/')
        ? <video className="editorial-image" src={previewUrl} aria-label={file.name} controls preload="metadata" />
        : <img className="editorial-image" src={previewUrl} alt={file.name} />;
}

function Attachment({ api, file, preview = false }) {
    const [error, setError] = useState('');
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
    return <span className="editorial-attachment">
        {preview && file.kind === 'MEDIA' && <AttachmentPreview api={api} file={file} />}
        {file.url?.startsWith('https:') ? <a href={file.url} target="_blank" rel="noopener noreferrer">{file.name}</a>
            : <button type="button" className="v2-button" onClick={download}>{file.name}</button>}
        {error && <span role="alert">{error}</span>}
    </span>;
}

function Inline({ value, files, api }) {
    return editorialTokens(value).map(({ text, target, image, emphasis: Emphasis }, index) => {
        if (Emphasis) return <Emphasis key={index}>{text}</Emphasis>;
        if (!target) return text;
        const file = target.startsWith('attachment:') && files.find((item) => item.id === target.slice(11));
        if (file) return <Attachment key={index} api={api} file={file} preview={image} />;
        const url = !image && documentLink(target);
        return url ? <a key={index} href={url} target="_blank" rel="noopener noreferrer">{text}</a> : text;
    });
}

export function EditorialBody({ editorial, fallback, fallbackClass }) {
    const description = readRichText(fallback);
    const body = editorial?.data?.body;
    if (description) return <>
        <RichBody nodes={description} editorial={{ api: editorial?.api, files: editorial?.descriptionFiles ?? [] }} />
        {body && body !== fallback && (
            <details className="editorial-extra">
                <summary>Nội dung bổ sung</summary>
                <EditorialBody editorial={editorial} />
            </details>
        )}
    </>;
    if (!body) return <p className={fallbackClass}>{fallback}</p>;
    const nodes = readRichText(body);
    if (nodes) return <RichBody nodes={nodes} editorial={editorial} />;
    return <div className="editorial-body">{body.split(/\n{2,}/).map((block, index) => {
        const lines = block.split('\n');
        const inline = (value) => <Inline value={value} files={editorial.files} api={editorial.api} />;
        if (lines.every((line) => /^- /.test(line))) return <ul key={index}>{lines.map((line, i) => <li key={i}>{inline(line.slice(2))}</li>)}</ul>;
        if (lines.length === 1 && /^#{1,3} /.test(block)) return <h3 key={index}>{inline(block.replace(/^#{1,3} /, ''))}</h3>;
        return <p key={index}>{inline(block)}</p>;
    })}</div>;
}

function RichBody({ nodes, editorial }) {
    const render = (node, key) => {
        if (typeof node === 'string') return node;
        if (node.file) {
            const file = editorial?.files.find((item) => item.id === node.file);
            return file && <Attachment key={key} api={editorial.api} file={file} preview />;
        }
        const Tag = node.tag;
        return Tag === 'br' ? <br key={key} /> : (
            <Tag key={key} {...(node.href ? { href: node.href, target: '_blank', rel: 'noopener noreferrer' } : {})}>
                {node.children.map(render)}
            </Tag>
        );
    };
    return <div className="editorial-body">{nodes.map(render)}</div>;
}

export function editorialGalleryItems(editorial, description) {
    const nodes = readRichText(description);
    return [...new Map([...editorial.gallery, ...(nodes ? richLinks(nodes) : [])].map((item) => [item.id, item])).values()];
}

export function EditorialGallery({ editorial, description, kind, showEmpty = true }) {
    const files = editorialGalleryItems(editorial, description).filter((file) => file.kind === kind);
    if (!files.length) return showEmpty ? <p>{kind === 'MEDIA' ? 'Chưa có media.' : 'Chưa có tài liệu.'}</p> : null;
    return <ul className="editorial-gallery">{files.map((file) => <li key={file.id}>
        <Attachment api={editorial.api} file={file} preview={kind === 'MEDIA'} />
    </li>)}</ul>;
}

function allowFileDrop(event) {
    if (event.dataTransfer.types.includes('Files')) event.preventDefault();
}

function EditorialFilePanel({ files, onAdd, onRemove }) {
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
                const picked = [...event.dataTransfer.files];
                if (picked.length) { event.preventDefault(); onAdd(picked); }
            }}>
            <Upload size={18} aria-hidden="true" />
            <span>Kéo thả hoặc chọn tệp</span>
            <input type="file" multiple accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png,.webp,.mp4,.webm"
                onChange={(event) => {
                    const picked = [...event.target.files];
                    if (picked.length) onAdd(picked);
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
                        <small>{file.file ? 'Chờ lưu' : 'Đã lưu'}</small>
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
        document.execCommand(action, false, value);
        rememberSelection();
        syncEditor();
    }
    function insertNodes(nodes) {
        const container = document.createElement('div');
        container.append(...nodes.map(createEditorNode));
        command('insertHTML', container.innerHTML);
    }
    const insertLink = (name, href) => insertNodes([{ tag: 'a', href, children: [name] }, ' ']);
    function addFiles(picked) {
        if (lock.current || restoring) return;
        try {
            if (files.length + picked.length > 20) throw new Error('Mỗi trang hỗ trợ tối đa 20 tệp.');
            const rows = picked.map((file) => {
                const kind = /\.(pdf|docx?|xlsx?)$/i.test(file.name) ? 'DOCUMENT' : 'MEDIA';
                const { mimeType, sizeBytes } = validateActivityFile(file, kind);
                return { id: crypto.randomUUID(), name: file.name, kind, mimeType, sizeBytes, file };
            });
            if ([...files, ...rows].reduce((sum, file) => sum + file.sizeBytes, 0) > 50 * 1024 * 1024)
                throw new Error('Tổng dung lượng tối đa 50 MB.');
            if ([...files, ...rows].filter((file) => file.file).reduce((sum, file) => sum + file.sizeBytes, 0) >= 25 * 1024 * 1024)
                throw new Error('Mỗi lần lưu chỉ tải lên dưới 25 MB tệp mới.');
            insertNodes(rows.map((file) => ({ tag: 'p', children: [{ file: file.id }, ' '] })));
            setFiles([...files, ...rows]);
        } catch (issue) { setError(issue.message); }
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
            for (const file of files) if (file.file) form.append(file.id, file.file, file.name);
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
                    <RichTextToolbar onCommand={command} />
                    <div ref={input} className="editorial-rich-input editorial-body" role="textbox" aria-labelledby={fieldId} aria-multiline="true"
                        aria-disabled={busy || restoring} contentEditable={!busy && !restoring} tabIndex={busy || restoring ? -1 : 0}
                        data-placeholder="Soạn mô tả hoặc dán ảnh, tệp và liên kết"
                        onInput={() => { rememberSelection(); syncEditor(); }}
                        onBlur={rememberSelection} onMouseUp={rememberSelection} onKeyUp={rememberSelection}
                        onDragOver={(event) => event.preventDefault()}
                        onDrop={(event) => {
                            event.preventDefault();
                            const dropped = [...event.dataTransfer.files];
                            if (dropped.length) addFiles(dropped);
                        }}
                        onPaste={(event) => {
                            event.preventDefault();
                            rememberSelection();
                            const pasted = [...event.clipboardData.files];
                            if (pasted.length) { addFiles(pasted); return; }
                            const plain = event.clipboardData.getData('text/plain');
                            const url = documentLink(plain);
                            if (url) { insertLink(new URL(url).hostname, url); return; }
                            pasteRichText(event.clipboardData, command);
                        }} />
                    {attachmentHosts.map((host, index) => {
                        const file = files.find((item) => item.id === host.dataset.editorialFile);
                        return file && createPortal(<span className="editorial-attachment">
                            {file.kind === 'MEDIA' && <AttachmentPreview api={editorial.api} file={file} />}
                            <span>{file.name}</span>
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
                <EditorialFilePanel files={files.filter((file) => !protectedIds.has(file.id))} onAdd={addFiles} onRemove={(id) => {
                    attachmentHosts.filter((host) => host.dataset.editorialFile === id).forEach((host) => host.remove());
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
