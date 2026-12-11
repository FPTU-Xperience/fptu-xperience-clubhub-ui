import { useCallback, useEffect, useRef, useState } from 'react';
import { activityFileKind, validateActivityFile } from '../activity-detail/activity-resources-data';
import { editorialPath } from './editorial-content-data';
import { readRichText } from './editorial-rich-text';
import { clearEditorialDraft, readEditorialDraft, writeEditorialDraft } from './editorial-draft-storage';

export function attachmentIds(body) {
    const ids = new Set();
    function visit(nodes) {
        for (const node of nodes) {
            if (node.file) ids.add(node.file);
            if (node.children) visit(node.children);
        }
    }
    visit(readRichText(body) ?? []);
    return ids;
}

export function stageDescriptionFiles(picked, existing = []) {
    if (existing.length + picked.length > 20) throw new Error('Mỗi trang hỗ trợ tối đa 20 tệp.');
    const rows = picked.map((file) => {
        const knownKind = activityFileKind(file);
        if (!knownKind && (!Number.isFinite(file.size) || file.size <= 0 || file.size > 20 * 1024 * 1024))
            throw new Error(`Tệp ${file.name} phải nhỏ hơn hoặc bằng 20 MB và không được rỗng.`);
        const kind = knownKind || 'DOCUMENT';
        const { mimeType, sizeBytes } = knownKind ? validateActivityFile(file, kind)
            : { mimeType: 'application/octet-stream', sizeBytes: file.size };
        return { id: crypto.randomUUID(), name: file.name, kind, mimeType, sizeBytes, file, publicOnSave: true };
    });
    if ([...existing, ...rows].filter((file) => file.file).reduce((sum, row) => sum + row.sizeBytes, 0) >= 25 * 1024 * 1024)
        throw new Error('Mỗi lần lưu chỉ tải lên dưới 25 MB tệp mới.');
    return rows;
}

export function editorialFileStatus(file) {
    if (file.file) return file.publicOnSave ? 'Công khai khi lưu' : 'Nội bộ khi lưu';
    return file.publicUrl ? 'Công khai' : 'Đã lưu';
}

export async function appendEditorialUploads(form, api, scope, id, files) {
    const publicFiles = [];
    for (const file of files) {
        if (!file.publicOnSave) {
            form.append(file.id, file.file.slice(0, file.file.size, file.mimeType), file.name);
            continue;
        }
        const url = await api.uploadPublicEditorialFile(file, scope, id);
        publicFiles.push({ id: file.id, name: file.name, url });
    }
    if (publicFiles.length) form.set('publicFiles', JSON.stringify(publicFiles));
}

export function useDescriptionDraft(key) {
    const [state, setState] = useState(null);
    const [storageError, setStorageError] = useState('');
    const writes = useRef(Promise.resolve());

    useEffect(() => {
        let active = true;
        setStorageError('');
        writes.current.then(() => readEditorialDraft(key)).then((restored) => {
            if (active) setState({ key, body: restored?.body, pending: restored?.pending ?? [] });
        }).catch(() => {
            if (active) {
                setStorageError('Không thể mở bản nháp tệp trên thiết bị này.');
                setState({ key, pending: [] });
            }
        });
        return () => { active = false; };
    }, [key]);

    const update = useCallback((body, files) => {
        const ids = attachmentIds(body);
        const pending = files.filter((file) => ids.has(file.id));
        setState({ key, body, pending });
        writes.current = writes.current.then(() => writeEditorialDraft(key, '', body, pending)).catch(() => {
            setStorageError('Không thể lưu bản nháp trên thiết bị. Hãy giữ trang mở để lưu nội dung.');
        });
    }, [key]);

    const finish = async () => {
        await writes.current;
        await clearEditorialDraft(key).catch(() => {});
        setState({ key, pending: [] });
    };

    return { key, ready: state?.key === key, body: state?.key === key ? state.body : undefined,
        pending: state?.key === key ? state.pending : [], storageError, update, finish };
}

export async function saveDescriptionFiles(api, scope, id, description, staged) {
    const references = attachmentIds(description);
    const pending = staged.filter((row) => references.has(row.id));
    if (!references.size) return null;
    const path = editorialPath(scope, id);
    const current = await api.request(path);
    if (!Array.isArray(current?.files) || (pending.length && current.canEdit !== true))
        throw new Error('Không thể xác nhận quyền lưu tệp của mô tả.');
    const retained = current.files.map((row) => row.id);
    const known = new Set([...retained, ...pending.map((row) => row.id), ...(current.inheritedFiles ?? []).map((row) => row.id)]);
    if ([...references].some((id) => !known.has(id)))
        throw new Error('Có tệp nháp bị thiếu. Hãy gỡ mục bị thiếu hoặc đính kèm lại tệp trước khi lưu.');
    const remaining = pending.filter((row) => !retained.includes(row.id));
    if (!remaining.length) return current;
    const form = new FormData();
    form.set('body', current.body || '');
    form.set('version', current.version || '');
    form.set('retain', JSON.stringify(retained));
    await appendEditorialUploads(form, api, scope, id, remaining);
    const saved = await api.request(path, { method: 'PUT', body: form });
    if (!Array.isArray(saved?.files) || !remaining.every(({ id }) => saved.files.some((row) => row.id === id)))
        throw new Error('Máy chủ chưa xác nhận lưu đủ tệp đính kèm.');
    return { ...current, ...saved };
}
