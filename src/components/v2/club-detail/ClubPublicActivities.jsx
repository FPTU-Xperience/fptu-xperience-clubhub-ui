import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CalendarDays, MapPin } from 'lucide-react';
import PageState from '../PageState';

const PAGE_SIZE = 6;
const displayDate = new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh', day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit',
});

export default function ClubPublicActivities({ result, clubId, compact = false }) {
    const [limit, setLimit] = useState(PAGE_SIZE);
    const items = result.data.filter((activity) => activity.clubId === clubId && activity.isInternal !== true);

    if (result.status === 'empty' || (result.status === 'populated' && !items.length)) {
        return <p className="club-public-empty">Chưa có hoạt động công khai đang hoặc sắp diễn ra.</p>;
    }
    if (result.status !== 'populated') {
        return (
            <PageState
                status={result.status}
                title={result.status === 'loading' ? 'Đang tải hoạt động…' : undefined}
                description={result.status === 'loading' ? 'Đang cập nhật danh sách hoạt động của CLB.' : undefined}
                onRetry={result.retry}
            />
        );
    }

    return (
        <>
            <ul className="club-public-events">
                {items.slice(0, compact ? 2 : limit).map((activity) => {
                    const start = new Date(activity.startTime || '');
                    return (
                        <li key={activity.id}>
                            <Link to={`/activities/${encodeURIComponent(activity.id)}`}>
                                <span className="club-public-icon"><CalendarDays size={19} aria-hidden="true" /></span>
                                <div>
                                    <span className={`club-public-status${activity.status === 'LIVE' ? ' is-open' : ''}`}>
                                        {activity.status === 'LIVE' ? 'Đang diễn ra' : 'Sắp diễn ra'}
                                    </span>
                                    <h3>{activity.title}</h3>
                                    <div className="club-public-event-meta">
                                        {Number.isFinite(start.getTime()) && (
                                            <time dateTime={start.toISOString()}>{displayDate.format(start)}</time>
                                        )}
                                        {activity.location && <span><MapPin size={14} aria-hidden="true" />{activity.location}</span>}
                                    </div>
                                </div>
                                <ArrowRight className="club-public-event-arrow" size={17} aria-hidden="true" />
                            </Link>
                        </li>
                    );
                })}
            </ul>
            {!compact && items.length > limit && (
                <button type="button" className="club-public-detail-link" onClick={() => setLimit(limit + PAGE_SIZE)}>
                    Xem thêm hoạt động
                </button>
            )}
        </>
    );
}
