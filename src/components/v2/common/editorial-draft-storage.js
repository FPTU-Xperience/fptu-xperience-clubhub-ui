function withDraftFiles(mode, action) {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open('clubhub-editorial', 1);
        request.onupgradeneeded = () => request.result.createObjectStore('attachments');
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
            const db = request.result;
            const transaction = db.transaction('attachments', mode);
            const operation = action(transaction.objectStore('attachments'));
            transaction.oncomplete = () => { db.close(); resolve(operation.result); };
            transaction.onabort = transaction.onerror = () => { db.close(); reject(transaction.error); };
        };
    });
}

export async function readEditorialDraft(key) {
    const draft = JSON.parse(localStorage.getItem(key) || 'null');
    if (!draft) return null;
    const pending = draft.pendingIds.length ? await withDraftFiles('readonly', (store) => store.get(key)) || [] : [];
    return { ...draft, pending: pending.filter((file) => draft.pendingIds.includes(file.id)) };
}

export async function writeEditorialDraft(key, version, body, files) {
    const pending = files.filter((file) => file.file);
    localStorage.setItem(key, JSON.stringify({ version, body, retained: files.filter((file) => !file.file).map((file) => file.id),
        pendingIds: pending.map((file) => file.id) }));
    await withDraftFiles('readwrite', (store) => pending.length ? store.put(pending, key) : store.delete(key));
}

export async function clearEditorialDraft(key) {
    localStorage.removeItem(key);
    await withDraftFiles('readwrite', (store) => store.delete(key));
}
