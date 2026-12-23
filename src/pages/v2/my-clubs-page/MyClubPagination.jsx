import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react';

export function useMyClubsPagination(items, ready, resetKey) {
    const [selectedPage, setPage] = useState(1);
    const pageCount = Math.ceil(items.length / itemsPerPage);
    const lastPage = Math.max(1, pageCount);
    const page = Math.min(selectedPage, lastPage);
    const start = (page - 1) * itemsPerPage;

    useEffect(() => setPage(1), [resetKey]);
    useEffect(() => {
        if (ready) setPage((current) => Math.min(current, lastPage));
    }, [lastPage, ready]);

    return { items: items.slice(start, start + itemsPerPage), page, pageCount, onChange: setPage };
}

const itemsPerPage = 4;

export default function MyClubPagination({ label, page, pageCount, onChange }) {
    if (pageCount <= 1) return null;
    const firstPage = page === 1;
    const lastPage = page === pageCount;
    return (
        <nav className="v2-my-clubs-pagination" aria-label={label}>
            <div className="v2-my-clubs-page-arrows">
                <button type="button" aria-label="Trang đầu" title="Trang đầu" disabled={firstPage} onClick={() => onChange(1)}>
                    <ChevronsLeft size={18} aria-hidden="true" />
                </button>
                <button type="button" aria-label="Trang trước" title="Trang trước" disabled={firstPage} onClick={() => onChange(page - 1)}>
                    <ChevronLeft size={18} aria-hidden="true" />
                </button>
            </div>
            <div className="v2-my-clubs-page-dots">
                {Array.from({ length: pageCount }, (_, index) => index + 1).map((target) => (
                    <button
                        key={target}
                        type="button"
                        aria-label={`Trang ${target} / ${pageCount}`}
                        aria-current={target === page ? 'page' : undefined}
                        onClick={() => onChange(target)}
                    />
                ))}
            </div>
            <div className="v2-my-clubs-page-arrows">
                <button type="button" aria-label="Trang sau" title="Trang sau" disabled={lastPage} onClick={() => onChange(page + 1)}>
                    <ChevronRight size={18} aria-hidden="true" />
                </button>
                <button type="button" aria-label="Trang cuối" title="Trang cuối" disabled={lastPage} onClick={() => onChange(pageCount)}>
                    <ChevronsRight size={18} aria-hidden="true" />
                </button>
            </div>
        </nav>
    );
}
