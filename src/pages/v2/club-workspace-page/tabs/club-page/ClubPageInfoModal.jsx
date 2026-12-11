import DetailTabBar from '../../../../../components/v2/common/DetailTabBar';
import { useEffect, useRef, useState } from 'react';
import RichDescriptionField from '../../../../../components/v2/common/RichDescriptionField';
import { Eye } from 'lucide-react';
import V2Modal from '../../../../../components/v2/common/modal/V2Modal';
import { CLUB_PAGE_FIELDS as fields, CLUB_PAGE_TABS as tabs } from './club-page-fields';
import ClubScheduleEditor from './ClubScheduleEditor';
import ClubTextItemsEditor from './ClubTextItemsEditor';
import { useWorkspaceSemester } from '../../WorkspaceSemesterContext';
import { persistedClubScheduleLabel } from './club-schedule-data';

const itemEditorLabels = {
    membershipRequirements: { itemLabel: 'Điều kiện', contentLabel: 'Nội dung điều kiện', addLabel: 'Thêm điều kiện' },
    rules: { itemLabel: 'Điều', contentLabel: 'Nội dung nội quy', addLabel: 'Thêm điều nội quy' },
};

export default function ClubPageInfoModal({ club: sourceClub, saving, error, onClose, onPreview, api, descriptionDraft, editorial, initialTab = 'description' }) {
    const { semester } = useWorkspaceSemester();
    const club = {
        ...sourceClub,
        advisorNeeded: sourceClub.advisorNeeded ?? false,
        scheduleLabel: persistedClubScheduleLabel(sourceClub.schedule, semester) || sourceClub.scheduleLabel,
    };
    const [categories, setCategories] = useState(null);
    const [categoryError, setCategoryError] = useState('');
    useEffect(() => {
        let active = true;
        if (api)
            api.request('/api/clubs/categories')
                .then((value) => {
                    const rows = Array.isArray(value) ? value : value?.items;
                    if (!Array.isArray(rows)) throw new Error('Không tải được lĩnh vực từ máy chủ.');
                    if (active) setCategories(Object.fromEntries(rows.map((row) => [row.code, row.name])));
                })
                .catch((issue) => {
                    if (active) setCategoryError(issue.message);
                });
        return () => {
            active = false;
        };
    }, [api]);
    const [draft, setDraft] = useState(() =>
        Object.fromEntries(fields.map(({ name }) => [name, String(club[name] ?? '')])),
    );
    const [activeTab, setActiveTab] = useState(initialTab);
    const [validation, setValidation] = useState('');
    const controls = useRef({});
    const tabButtons = useRef({});
    const changed = fields.some(({ name }) => draft[name].trim() !== String(club[name] ?? '').trim());
    const revealInvalid = (name) => {
        setActiveTab(tabs.find((tab) => tab.fields.includes(name)).id);
        requestAnimationFrame(() => {
            controls.current[name]?.focus();
            controls.current[name]?.reportValidity?.();
        });
    };
    const submit = (event) => {
        event.preventDefault();
        if (saving || !changed) return;
        const values = Object.fromEntries(fields.map(({ name }) => [name, draft[name].trim()]));
        if (!values.name) {
            setValidation('Vui lòng nhập tên CLB.');
            revealInvalid('name');
            return;
        }
        const descriptionLimit = fields.find(({ name }) => name === 'description').maxLength;
        if (values.description.length > descriptionLimit) {
            setValidation(`Mô tả CLB vượt giới hạn lưu trữ ${descriptionLimit.toLocaleString('vi-VN')} ký tự.`);
            revealInvalid('description');
            return;
        }
        const oversized = fields.find(({ name, maxLength }) =>
            Object.hasOwn(itemEditorLabels, name) && values[name].length > maxLength);
        if (oversized) {
            setValidation(oversized.label + ' vượt quá ' + oversized.maxLength.toLocaleString('vi-VN') + ' ký tự.');
            revealInvalid(oversized.name);
            return;
        }
        const invalid = fields.find(({ name }) => name !== 'description' && !Object.hasOwn(itemEditorLabels, name)
            && !controls.current[name]?.checkValidity());
        if (invalid) {
            revealInvalid(invalid.name);
            return;
        }
        setValidation('');
        onPreview(
            Object.fromEntries(
                Object.entries(values).filter(([name, value]) => value !== String(club[name] ?? '').trim()),
            ),
        );
    };
    const navigateTabs = (event, index) => {
        let next;
        if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
        if (event.key === 'ArrowLeft') next = (index + tabs.length - 1) % tabs.length;
        if (event.key === 'Home') next = 0;
        if (event.key === 'End') next = tabs.length - 1;
        if (next === undefined) return;
        event.preventDefault();
        setActiveTab(tabs[next].id);
        tabButtons.current[tabs[next].id]?.focus();
    };
    return (
        <V2Modal title="Chỉnh sửa thông tin CLB" onClose={onClose} wide>
            <form className="club-page-modal-form" onSubmit={submit} aria-busy={saving} noValidate>
                <p>Xem trước nội dung trên trang CLB, sau đó xác nhận lưu thay đổi.</p>
                {categoryError && <p role="status">{categoryError}</p>}
                <DetailTabBar className="v2-workspace-view-tabs" role="tablist" aria-label="Nội dung chỉnh sửa">
                    {tabs.map((tab, index) => (
                        <button
                            key={tab.id}
                            ref={(node) => {
                                tabButtons.current[tab.id] = node;
                            }}
                            id={`club-page-tab-${tab.id}`}
                            type="button"
                            role="tab"
                            aria-selected={activeTab === tab.id}
                            aria-controls={`club-page-panel-${tab.id}`}
                            tabIndex={activeTab === tab.id ? 0 : -1}
                            onClick={() => setActiveTab(tab.id)}
                            onKeyDown={(event) => navigateTabs(event, index)}
                        >
                            {tab.label}
                        </button>
                    ))}
                </DetailTabBar>
                <div className="club-page-info-panels">
                    {tabs.map((tab) => (
                        <div
                            key={tab.id}
                            id={`club-page-panel-${tab.id}`}
                            role="tabpanel"
                            aria-labelledby={`club-page-tab-${tab.id}`}
                            hidden={activeTab !== tab.id}
                            className="club-page-info-panel"
                        >
                            <div className="club-page-info-fields">
                                {fields
                                    .filter(({ name }) => tab.fields.includes(name))
                                    .map(({ name, label, options, multiline, hint, ...constraints }) => {
                                        if (name === 'category' && api)
                                            options = categories || { [draft.category]: draft.category };
                                        if (name === 'description') return (
                                            <div className="is-wide" key={name} ref={(node) => {
                                                controls.current[name] = node?.querySelector('[role="textbox"]');
                                            }}>
                                                <RichDescriptionField id="club-page-description" name="description" label={label} value={draft.description}
                                                    maxLength={constraints.maxLength} disabled={saving} draft={descriptionDraft} editorial={editorial}
                                                    onChange={(value) => {
                                                        setDraft((current) => ({ ...current, description: value }));
                                                        setValidation('');
                                                    }} />
                                            </div>
                                        );
                                        if (Object.hasOwn(itemEditorLabels, name)) return (
                                            <ClubTextItemsEditor key={name} label={label} {...itemEditorLabels[name]}
                                                value={draft[name]} disabled={saving} maxLength={constraints.maxLength}
                                                onChange={(value) => {
                                                    setDraft((current) => ({ ...current, [name]: value }));
                                                    setValidation('');
                                                }} />
                                        );
                                        if (name === 'scheduleLabel')
                                            return (
                                                <div className="is-wide" key={name}>
                                                    <ClubScheduleEditor
                                                        ref={(control) => {
                                                            controls.current[name] = control;
                                                        }}
                                                        value={draft[name]}
                                                        disabled={saving}
                                                        onChange={(value) => {
                                                            setDraft((current) => ({ ...current, [name]: value }));
                                                            setValidation('');
                                                        }}
                                                    />
                                                </div>
                                            );
                                        const props = {
                                            id: `club-page-${name}`,
                                            name,
                                            'aria-label': label,
                                            value: draft[name],
                                            disabled: saving,
                                            ref: (node) => {
                                                controls.current[name] = node;
                                            },
                                            onChange: (event) => {
                                                setDraft((current) => ({ ...current, [name]: event.target.value }));
                                                setValidation('');
                                            },
                                            ...constraints,
                                        };
                                        return (
                                            <label key={name} htmlFor={props.id} className={multiline ? 'is-wide' : ''}>
                                                <span>{label}</span>
                                                {options ? (
                                                    <select {...props} required>
                                                        {!options[draft[name]] && (
                                                            <option value={draft[name]}>
                                                                {draft[name] || 'Chọn lĩnh vực'}
                                                            </option>
                                                        )}
                                                        {Object.entries(options).map(([value, text]) => (
                                                            <option key={value} value={value}>
                                                                {text}
                                                            </option>
                                                        ))}
                                                    </select>
                                                ) : multiline ? (
                                                    <textarea
                                                        {...props}
                                                        rows={3}
                                                    />
                                                ) : (
                                                    <input {...props} />
                                                )}
                                                {hint && <small className="club-page-field-hint">{hint}</small>}
                                                {multiline && (
                                                    <small>
                                                        {draft[name].length}/{constraints.maxLength} ký tự
                                                    </small>
                                                )}
                                            </label>
                                        );
                                    })}
                            </div>
                        </div>
                    ))}
                </div>
                {(validation || error) && (
                    <div className="club-page-modal-error" role="alert">
                        {validation || error}
                    </div>
                )}
                <footer>
                    <button type="button" className="v2-button" onClick={onClose} disabled={saving}>
                        Hủy
                    </button>
                    <button type="submit" className="v2-button v2-button--primary" disabled={saving || !changed}>
                        <Eye size={16} aria-hidden="true" />
                        Xem trước
                    </button>
                </footer>
            </form>
        </V2Modal>
    );
}
