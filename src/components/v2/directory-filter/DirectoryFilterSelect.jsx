import { useId } from 'react';
import './DirectoryFilters.scss';

export default function DirectoryFilterSelect({ id, name, label, value, options, onChange }) {
    const fallbackId = useId();
    const selectId = id || fallbackId;
    return (
        <label className="v2-directory-filter-select" htmlFor={selectId}>
            <span>{label}</span>
            <select id={selectId} name={name || selectId} value={value} onChange={(event) => onChange(event.target.value)}>
                {options.map(([key, name]) => <option key={key} value={key}>{name}</option>)}
            </select>
        </label>
    );
}
