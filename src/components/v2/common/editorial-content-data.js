export const editorialPath = (scope, id) => `/api/activities/editorial/${scope}/${Number(id)}`;

export function documentLink(value) {
    try {
        const url = new URL(value.trim());
        return url.protocol === 'https:' && !url.username && !url.password ? url.href.replace(/\)/g, '%29') : '';
    } catch {
        return '';
    }
}

export const contentLink = (title, target, image = false) =>
    `${image ? '!' : ''}[${title.replace(/[\[\]\r\n]/g, ' ').trim() || 'Tài liệu'}](${target})`;

export function editorialTokens(value) {
    const result = [];
    let end = 0;
    for (const match of value.matchAll(/(!?)\[([^\]\n]+)\]\(([^)\s]+)\)|\*\*([^*]+)\*\*|\*([^*]+)\*/g)) {
        if (end < match.index) result.push({ text: value.slice(end, match.index) });
        const [, image, title, target, bold, italic] = match;
        result.push(title ? { text: title, target, image: image === '!' }
            : bold ? { text: bold, emphasis: 'strong' } : { text: italic, emphasis: 'em' });
        end = match.index + match[0].length;
    }
    if (end < value.length) result.push({ text: value.slice(end) });
    return result;
}

export function editorialDocumentLinks(body = '') {
    const links = new Map();
    for (const { text, target, image } of editorialTokens(body ?? '')) {
        const url = !image && target && documentLink(target);
        if (url && !links.has(url)) links.set(url, { id: url, name: text, url, kind: 'DOCUMENT' });
    }
    return [...links.values()];
}
