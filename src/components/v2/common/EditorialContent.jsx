import { useEffect, useId, useRef, useState } from 'react';
import { Bold, FileText, Film, Heading2, Image, Italic, Link2, List, Paperclip, Upload } from 'lucide-react';
import V2Modal from './modal/V2Modal';
import { validateActivityFile } from '../activity-detail/activity-resources-data';
import { contentLink, documentLink, editorialDocumentLinks, editorialPath, editorialTokens } from './editorial-content-data';
import { clearEditorialDraft, readEditorialDraft, writeEditorialDraft } from './editorial-draft-storage';
import './EditorialContent.scss';

export function useEditorialContent(api, scope, id, sessionKey) {
    const path = Number(id) > 0 && api ? editorialPath(scope, id) : null;
    const [loaded, setLoaded] = useState(null);
    useEffect(() => {
        if (!path) return undefined;
        let current = true;
        api.request(path).then((data) => {
            if (current && Array.isArray(data?.files)) setLoaded({ api, path, sessionKey, data });
        }).catch(() => { if (current) setLoaded(null); });
        return () => { current = false; };
    }, [api, path, sessionKey]);
    const data = loaded?.api === api && loaded?.path === path && loaded?.sessionKey === sessionKey ? loaded.data : null;
    const files = (data?.files || []).map((item) => ({ ...item, url: `${path}/files/${encodeURIComponent(item.id)}/download` }));
    const gallery = [...files, ...editorialDocumentLinks(data?.body)];
    return { api, path, data, files, gallery, draftKey: `clubhub-editorial:${sessionKey}:${path}`,
        update: (value) => setLoaded({ api, path, sessionKey, data: value }) };
}

function AttachmentPreview({ api, file }) {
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
    if (!editorial?.data?.body) return <p className={fallbackClass}>{fallback}</p>;
    return <div className="editorial-body">{editorial.data.body.split(/\n{2,}/).map((block, index) => {
        const lines = block.split('\n');
        const inline = (value) => <Inline value={value} files={editorial.files} api={editorial.api} />;
        if (lines.every((line) => /^- /.test(line))) return <ul key={index}>{lines.map((line, i) => <li key={i}>{inline(line.slice(2))}</li>)}</ul>;
        if (lines.length === 1 && /^#{1,3} /.test(block)) return <h3 key={index}>{inline(block.replace(/^#{1,3} /, ''))}</h3>;
        return <p key={index}>{inline(block)}</p>;
    })}</div>;
}

export function EditorialGallery({ editorial, kind, showEmpty = true }) {
    const files = editorial.gallery.filter((file) => file.kind === kind);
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
    const lock = useRef(false);
    const [body, setBody] = useState(editorial.data.body ?? fallback);
    const [files, setFiles] = useState(editorial.files);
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
        readEditorialDraft(draftKey).then((draft) => {
            if (!current || !draft || draft.version !== version) return;
            setBody(draft.body);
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
    const changeBody = (value) => {
        if (value.length > 30000) { setError('Nội dung tối đa 30.000 ký tự.'); return false; }
        setError('');
        setBody(value);
        setDirty(true);
        return true;
    };
    const append = (value) => changeBody(`${body}${body ? '\n\n' : ''}${value}`);
    function format(prefix, suffix = '') {
        const field = input.current;
        const start = field.selectionStart;
        const end = field.selectionEnd;
        const selection = body.slice(start, end) || 'Nội dung';
        if (changeBody(body.slice(0, start) + prefix + selection + suffix + body.slice(end)))
            requestAnimationFrame(() => { input.current?.focus(); input.current?.setSelectionRange(start + prefix.length, start + prefix.length + selection.length); });
    }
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
            if (append(rows.map((file) => contentLink(file.name, `attachment:${file.id}`, file.kind === 'MEDIA')).join('\n\n')))
                setFiles([...files, ...rows]);
        } catch (issue) { setError(issue.message); }
    }
    async function save(event) {
        event.preventDefault();
        if (lock.current) return;
        lock.current = true;
        setBusy(true);
        setError('');
        try {
            const form = new FormData();
            form.set('body', body.trim());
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
                    <label htmlFor={fieldId}>Nội dung</label>
                    <div className="editorial-tools" role="group" aria-label="Định dạng nội dung">
                        <button type="button" aria-label="In đậm" onClick={() => format('**', '**')}><Bold size={17} /></button>
                        <button type="button" aria-label="In nghiêng" onClick={() => format('*', '*')}><Italic size={17} /></button>
                        <button type="button" aria-label="Tiêu đề" onClick={() => format('\n\n## ', '\n\n')}><Heading2 size={17} /></button>
                        <button type="button" aria-label="Danh sách" onClick={() => format('\n\n- ', '\n\n')}><List size={17} /></button>
                    </div>
                    <textarea id={fieldId} ref={input} rows={9} maxLength={30000} value={body}
                        placeholder="Soạn nội dung hoặc dán ảnh, tệp và liên kết vào đây"
                        onChange={(event) => changeBody(event.target.value)}
                        onDragOver={allowFileDrop}
                        onDrop={(event) => {
                            const dropped = [...event.dataTransfer.files];
                            if (dropped.length) { event.preventDefault(); addFiles(dropped); }
                        }}
                        onPaste={(event) => {
                            const pasted = [...event.clipboardData.files];
                            if (pasted.length) { event.preventDefault(); addFiles(pasted); return; }
                            const url = documentLink(event.clipboardData.getData('text/plain'));
                            if (url) { event.preventDefault(); append(contentLink(new URL(url).hostname, url)); }
                        }} />
                    <div className="editorial-link-fields">
                        <input aria-label="Tên tài liệu" placeholder="Tên tài liệu" value={title} onChange={(event) => setTitle(event.target.value)} />
                        <input aria-label="Liên kết tài liệu" placeholder="https://…" value={link} onChange={(event) => setLink(event.target.value)} />
                        <button type="button" className="v2-button" onClick={() => {
                            const url = documentLink(link);
                            if (!url) { setError('Nhập liên kết HTTPS hợp lệ.'); return; }
                            if (append(contentLink(title || new URL(url).hostname, url))) { setLink(''); setTitle(''); }
                        }}><Link2 size={15} /> Thêm liên kết</button>
                    </div>
                    <details><summary>Xem trước nội dung</summary><EditorialBody editorial={{ data: { body }, files, api: editorial.api }} /></details>
                </div>
                <EditorialFilePanel files={files} onAdd={addFiles} onRemove={(id) => {
                    const reference = new RegExp(`!?\\[[^\\]\\n]*\\]\\(attachment:${id}\\)`, 'g');
                    setFiles(files.filter((file) => file.id !== id));
                    changeBody(body.replace(reference, ''));
                }} />
            </fieldset>
            {error && <p role="alert">{error}</p>}
            <footer><button type="button" className="v2-button" disabled={busy} onClick={onClose}>Hủy</button>
                <button className="v2-button v2-button--primary" disabled={busy || restoring}>{busy ? 'Đang lưu…' : 'Lưu nội dung'}</button></footer>
        </form>
    </V2Modal>;
}
