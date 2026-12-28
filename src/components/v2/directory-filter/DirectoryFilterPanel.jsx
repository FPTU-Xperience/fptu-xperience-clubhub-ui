import { SlidersHorizontal } from 'lucide-react';
import './DirectoryFilters.scss';

export default function DirectoryFilterPanel({ children, search, onReset, active, advanced, advancedActive, advancedLabel = 'Thêm bộ lọc & sắp xếp' }) {
    return <section className="v2-directory-panel" aria-label="Bộ lọc tìm kiếm">
        <div className="v2-directory-panel-heading">
            <h2><SlidersHorizontal size={18} aria-hidden="true" /> Tìm kiếm & bộ lọc</h2>
            <button type="button" onClick={onReset} disabled={!active}>Xóa bộ lọc</button>
        </div>
        <div className="v2-directory-panel-search">{search}</div>
        <div className="v2-directory-panel-fields">{children}</div>
        {advanced && <details className="v2-directory-panel-advanced" open={advancedActive || undefined}>
            <summary>{advancedLabel}{advancedActive ? ' · Đang áp dụng' : ''}</summary>
            <div className="v2-directory-panel-fields">{advanced}</div>
        </details>}
    </section>;
}
