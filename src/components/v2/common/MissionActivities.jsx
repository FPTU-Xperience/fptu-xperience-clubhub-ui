import { useId, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, CalendarDays, ChevronDown } from 'lucide-react';
import './MissionActivities.scss';

export function MissionActivityRow({ activityId, title, to, onClick }) {
    return (
        <li>
            <Link to={to ?? '/activities/' + encodeURIComponent(activityId)} title={title} onClick={onClick}>
                <span>{title}</span>
                <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
        </li>
    );
}

export function MissionAvailabilitySkeleton() {
    return (
        <div className="mission-availability-skeleton" role="status" aria-label="Đang kiểm tra hoạt động còn mở đăng ký" aria-busy="true">
            {[0, 1, 2, 3].map((row) => (
                <div key={row} className="mission-activities-skeleton"><span aria-hidden="true" /></div>
            ))}
        </div>
    );
}

export default function MissionActivities({ count, label = 'Hoạt động liên quan', loading = false, children }) {
    const labelId = useId();
    const [opened, setOpened] = useState(false);
    if (!count && !loading) return null;
    const scrollable = count > 4;

    return (
        <details className="mission-activities" onToggle={(event) => {
            if (event.currentTarget.open) setOpened(true);
        }}>
            <summary>
                <CalendarDays size={17} aria-hidden="true" />
                <span id={labelId}>{label}</span>
                {!loading && <span className="mission-activities-count">{count}</span>}
                <ChevronDown className="mission-activities-chevron" size={17} aria-hidden="true" />
            </summary>
            {opened && (
                <div className="mission-activities-scroll" data-scrollable={scrollable}
                    role={scrollable ? 'region' : undefined}
                    aria-labelledby={scrollable ? labelId : undefined}
                    tabIndex={scrollable ? 0 : undefined}>
                    <ul aria-busy={loading || undefined} aria-label={loading ? 'Đang tải tên hoạt động' : undefined}>
                        {loading
                            ? Array.from({ length: Math.min(count || 4, 4) }, (_, index) => (
                                <li key={index} className="mission-activities-skeleton" aria-hidden="true"><span /></li>
                            ))
                            : children}
                    </ul>
                </div>
            )}
        </details>
    );
}
