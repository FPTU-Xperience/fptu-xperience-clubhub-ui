import { useState } from 'react';
import { Plus } from 'lucide-react';
import { readClubRuleItems, writeClubRuleItems } from '../../../../../components/v2/club-detail/club-rule-items';

const newItem = () => ({ id: crypto.randomUUID(), title: '', description: '' });

export default function ClubTextItemsEditor({ label, itemLabel, contentLabel, addLabel, value, maxLength, disabled, onChange }) {
    const [items, setItems] = useState(() => {
        const saved = readClubRuleItems(value);
        return saved.length ? saved.map((item) => ({ ...newItem(), ...item })) : [newItem()];
    });

    function update(next) {
        setItems(next);
        onChange(writeClubRuleItems(next));
    }

    return (
        <div className="club-rule-items-editor is-wide">
            <h3>{label}</h3>
            {items.map(({ id, title, description }, index) => (
                <fieldset key={id} className="club-rule-item">
                    <legend>{itemLabel} {index + 1}</legend>
                    <label>Tiêu đề
                        <input value={title} maxLength={120} disabled={disabled}
                            onChange={(event) => update(items.map((item) =>
                                item.id === id ? { ...item, title: event.target.value } : item))} />
                    </label>
                    <label>{contentLabel}
                        <textarea value={description} rows={4} maxLength={maxLength} disabled={disabled}
                            onChange={(event) => update(items.map((item) =>
                                item.id === id ? { ...item, description: event.target.value } : item))} />
                    </label>
                    <button type="button" className="v2-button" disabled={disabled}
                        onClick={() => {
                            const remaining = items.filter((item) => item.id !== id);
                            update(remaining.length ? remaining : [newItem()]);
                        }}>
                        Xóa {itemLabel.toLocaleLowerCase('vi-VN')} {index + 1}
                    </button>
                </fieldset>
            ))}
            <div className="club-rule-items-actions">
                <button type="button" className="v2-button" disabled={disabled}
                    onClick={() => update([...items, newItem()])}>
                    <Plus size={16} aria-hidden="true" /> {addLabel}
                </button>
                <small>{value.length.toLocaleString('vi-VN')}/{maxLength.toLocaleString('vi-VN')} ký tự</small>
            </div>
        </div>
    );
}
