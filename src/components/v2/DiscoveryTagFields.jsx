import { useId, useMemo, useRef, useState } from 'react';
import { Plus } from 'lucide-react';
import { ACTIVITY_TAG_CATEGORIES, EXPERIENCE_TAGS, parseCustomTags, tagDraft, tagSelectionPayload } from '../../services/discovery-tags.js';
import { Pill } from './DiscoveryLayout';
import DirectoryFilterSelect from './directory-filter/DirectoryFilterSelect';
import './DiscoveryTagFields.scss';

export function DiscoveryTagFields({ draft, onChange, activity = false, customOnly = false, automaticTags = [], disabled = false, saveAction }) {
    const hintId = useId();
    const compact = Boolean(saveAction);
    const customTags = [...new Set(parseCustomTags(draft.customText))];
    return (
        <fieldset className={`v2-discovery-tag-fields${compact ? ' is-compact' : ''}`}
            aria-label={compact ? 'Chỉnh sửa tag' : undefined} disabled={disabled}>
            {!compact && <legend>Tag</legend>}
            {automaticTags.length > 0 && (
                <div className="v2-discovery-tag-list v2-discovery-tag-preview" role="group" aria-label="Tag tự động">
                    {automaticTags.map((tag) => <Pill key={tag}>{tag}</Pill>)}
                </div>
            )}
            {activity && !customOnly && (
                <label className="v2-discovery-tag-input" htmlFor={`${hintId}-cat`}>
                    Thể loại hoạt động
                    <select id={`${hintId}-cat`} name="activityCategory" value={draft.activityCategory} onChange={(event) => onChange({ ...draft, activityCategory: event.target.value })}>
                        <option value="">Chưa chọn thể loại</option>
                        {ACTIVITY_TAG_CATEGORIES.map(([code, label]) => (
                            <option key={code} value={code}>{label}</option>
                        ))}
                    </select>
                </label>
            )}
            {!customOnly && <div className="v2-discovery-tag-options" role="group" aria-label="Loại trải nghiệm">
                {EXPERIENCE_TAGS.map(([code, label]) => {
                    const checked = draft.experience.includes(code);
                    return (
                        <label key={code} htmlFor={`${hintId}-exp-${code}`}>
                            <input id={`${hintId}-exp-${code}`} name={`experience-${code}`} type="checkbox" checked={checked} onChange={() => onChange({
                                ...draft,
                                experience: checked ? draft.experience.filter((value) => value !== code) : [...draft.experience, code],
                            })} />
                            {label}
                        </label>
                    );
                })}
            </div>}
            <div className={compact ? 'v2-discovery-tag-entry' : undefined}>
                <label className="v2-discovery-tag-input" htmlFor={`${hintId}-custom`}>
                    Tag tự nhập
                    <input id={`${hintId}-custom`} name="customTags" value={draft.customText} maxLength={420}
                        placeholder="Ví dụ: Robot, Thiết kế 3D"
                        aria-describedby={hintId}
                        onChange={(event) => onChange({ ...draft, customText: event.target.value })} />
                </label>
                {saveAction}
            </div>
            <small id={hintId} className="v2-discovery-tag-hint">Phân cách bằng dấu phẩy. Tối đa 10 tag, mỗi tag 40 ký tự.</small>
            {!compact && customTags.length > 0 && (
                <div className="v2-discovery-tag-list v2-discovery-tag-preview">
                    {customTags.map((tag) => <Pill key={tag}>{tag}</Pill>)}
                </div>
            )}
        </fieldset>
    );
}

export function DiscoveryTagEditor({ selection, activity, disabled, onSave }) {
    const [draft, setDraft] = useState(() => tagDraft(selection));
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const changed = JSON.stringify(draft) !== JSON.stringify(tagDraft(selection));

    const save = async (event) => {
        event.preventDefault();
        if (!changed || disabled || saving) return;
        setSaving(true);
        setError('');
        try {
            await onSave(tagSelectionPayload(draft));
        } catch (issue) {
            setError(issue?.status === 409 ? 'Dữ liệu đã thay đổi. Tải lại trang rồi lưu tag.'
                : issue?.message || 'Không thể lưu tag. Vui lòng thử lại.');
        } finally {
            setSaving(false);
        }
    };
    return (
        <form className="v2-discovery-tag-editor" onSubmit={save}>
            <DiscoveryTagFields draft={draft} onChange={setDraft} activity={activity}
                customOnly={Boolean(selection?.activityType)} disabled={disabled || saving}
                saveAction={
                    <button className="v2-button v2-button--primary" type="submit" disabled={!changed || disabled || saving}>
                        {saving ? 'Đang lưu…' : 'Lưu tag'}
                    </button>
                } />
            {error && <p role="alert">{error}</p>}
        </form>
    );
}

export function DiscoveryTagDraftSection({ draft, automaticTags, onChange }) {
    const [error, setError] = useState('');
    const labels = [...new Set([...automaticTags, ...parseCustomTags(draft.customText)].filter(Boolean))];

    return (
        <DiscoveryTagSection tags={labels.map((label) => ({ id: label, label }))} editor={(close) => {
            const finish = () => {
                try {
                    tagSelectionPayload(draft);
                    setError('');
                    close();
                } catch (issue) {
                    setError(issue.message);
                }
            };

            return (
                <div className="v2-discovery-tag-editor" onKeyDown={(event) => {
                    if (event.key === 'Enter' && event.target.name === 'customTags' && !event.nativeEvent.isComposing) {
                        event.preventDefault();
                        finish();
                    }
                }}>
                    <DiscoveryTagFields customOnly draft={draft} onChange={(value) => {
                        setError('');
                        onChange(value);
                    }} saveAction={<button type="button" className="v2-button v2-button--primary" onClick={finish}>Xong</button>} />
                    {error && <p role="alert">{error}</p>}
                </div>
            );
        }} />
    );
}

export function DiscoveryTagFilter({ items, value, onChange }) {
    const options = useMemo(() => Array.from(new Map(items.flatMap((item) =>
        (item.discoveryTags ?? []).filter((tag) => tag.kind !== 'category')
            .map((tag) => [tag.id, tag.label])))).sort((a, b) => a[1].localeCompare(b[1], 'vi')), [items]);
    if (!options.length && !value) return null;
    const choices = [['', 'Tất cả tag'], ...options];
    if (value && !options.some(([id]) => id === value)) choices.push([value, 'Tag không có trong danh sách']);
    return (
        <DirectoryFilterSelect label="Tag" value={value} options={choices} onChange={onChange} />
    );
}

export function DiscoveryTagList({ tags, limit = tags?.length }) {
    if (!tags?.length) return null;
    return (
        <div className="v2-discovery-tag-list">
            {tags.slice(0, limit).map((tag) => <Pill key={tag.id}>{tag.label}</Pill>)}
        </div>
    );
}

export function DiscoveryTagSection({ tags, editor }) {
    const headingId = useId();
    const editorId = useId();
    const [expanded, setExpanded] = useState(false);
    const toggleRef = useRef(null);
    if (!tags?.length && !editor) return null;
    return (
        <section className="v2-discovery-tag-section" aria-labelledby={headingId}>
            <h3 id={headingId}>Tag</h3>
            <div className="v2-discovery-tag-row">
                <DiscoveryTagList tags={tags} />
                {editor && <button ref={toggleRef} type="button" className="v2-discovery-tag-add" title="Thêm tag" aria-label="Thêm tag"
                    aria-expanded={expanded} aria-controls={editorId} onClick={() => setExpanded((value) => !value)}>
                    <Plus size={16} aria-hidden="true" />
                </button>}
            </div>
            {editor && <div id={editorId} hidden={!expanded}>{expanded && (typeof editor === 'function' ? editor(() => {
                setExpanded(false);
                toggleRef.current?.focus();
            }) : editor)}</div>}
        </section>
    );
}
