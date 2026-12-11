const heading = /^##(?:[ \t]+(.*)|[ \t]*)$/;
const headingLike = /^\\*##(?:[ \t]|$)/;

export function readClubRuleItems(rules = '') {
    const lines = rules.split(/\r?\n/);
    if (!lines.some((line) => heading.test(line))) {
        return rules.trim() ? [{ title: '', description: rules.trim() }] : [];
    }

    const items = [];
    let title = '';
    let content = [];
    function addItem() {
        const description = content.join('\n').trim();
        if (title || description) items.push({ title, description });
    }
    for (const line of lines) {
        const match = heading.exec(line);
        if (match) {
            addItem();
            title = match[1]?.trim() ?? '';
            content = [];
        } else {
            content.push(line.startsWith('\\') && headingLike.test(line) ? line.slice(1) : line);
        }
    }
    addItem();
    return items;
}

export function writeClubRuleItems(items) {
    const filled = items.map(({ title, description }) => ({ title: title.trim(), description: description.trim() }))
        .filter(({ title, description }) => title || description);
    if (filled.length === 1 && !filled[0].title && !filled[0].description.split(/\r?\n/).some((line) => heading.test(line))) {
        return filled[0].description;
    }
    return filled.map(({ title, description }) => [
        title ? '## ' + title : '##',
        description.replace(/^\\*##(?=[ \t]|$)/gm, '\\$&'),
    ].filter(Boolean).join('\n')).join('\n\n');
}
