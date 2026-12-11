import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUpRight, BookOpenText, CalendarDays, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { createPersonalExperienceClient, EXPERIENCE_STATES } from '../personal-experience/personal-experience-data';
import { createJourneyFeed, groupJourney } from './profile-journey';
import './ProfileJourney.scss';

const dateFormat = new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'medium',
    timeZone: 'Asia/Ho_Chi_Minh',
});

function activityEntry(row) {
    return {
        id: `activity:${row.activityId}:${row.sessionId ?? ''}:${row.attendanceId ?? ''}`,
        title: row.title,
        semesterId: row.semesterId,
        date: row.startTime,
        description: [
            row.clubName || 'Hoạt động',
            { VERIFIED: 'Đã xác minh điểm danh', REVOKED: 'Đã thu hồi xác minh' }[row.verificationStatus],
        ].filter(Boolean).join(' · '),
        href: `/activities/${row.activityId}`,
        activityId: String(row.activityId),
        kind: 'activity',
    };
}

function contributionEntry(row) {
    const params = new URLSearchParams({ record: row.id });
    if (row.sourceNamespace === 'LEGACY_DECLARATION') params.set('legacy', '1');
    return {
        id: `experience:${row.id}`,
        title: row.title,
        semesterId: row.semesterId,
        date: row.occurredAt || row.startDate,
        description: ['Đóng góp & trải nghiệm', EXPERIENCE_STATES[row.status]].filter(Boolean).join(' · '),
        href: `/personal-experience?${params}`,
        kind: 'contribution',
    };
}

export default function ProfileJourney({ api, userId, onCoverBadge, coverBadgeDisabled }) {
    const feed = useMemo(() => {
        const client = createPersonalExperienceClient(api, userId);
        return createJourneyFeed([
            async (params) => {
                const page = await api.getMyActivityHistory(params);
                return { ...page, items: page?.items?.map(activityEntry) };
            },
            async (params) => {
                const page = await client.list(params);
                return { ...page, items: page.items.map(contributionEntry) };
            },
        ]);
    }, [api, userId]);
    const [result, setResult] = useState(null);
    const current = result?.feed === feed ? result : { entries: [], loading: true, hasMore: true };
    const { entries, loading, hasMore, error } = current;
    const years = useMemo(() => groupJourney(entries), [entries]);
    const marker = useRef(null);
    const [certificates, setCertificates] = useState(() => ({ next: 1, badges: new Map() }));
    const shouldReadBadges = Boolean(certificates.next &&
        entries.some(({ activityId }) => activityId && !certificates.badges.has(activityId)));

    useEffect(() => {
        if (!shouldReadBadges) return undefined;
        const controller = new AbortController();
        api.request(`/api/activities/certificates/me?page=${certificates.next}`, { signal: controller.signal })
            .then((page) => {
                if (controller.signal.aborted) return;
                const badges = new Map();
                for (const { id, activityId, badgePng, title } of page?.items ?? []) {
                    const activityKey = String(activityId);
                    if (badgePng && !badges.has(activityKey)) badges.set(activityKey, { id, badgePng, title });
                }
                setCertificates((previous) => ({
                    next: page?.items?.length && page.hasMore ? previous.next + 1 : null,
                    badges: new Map([...previous.badges, ...badges]),
                }));
            })
            .catch(() => {
                if (!controller.signal.aborted) setCertificates((previous) => ({ ...previous, next: null }));
            });
        return () => controller.abort();
    }, [api, certificates.next, shouldReadBadges]);

    const loadMore = () => setResult((previous) => (
        previous?.feed === feed && !previous.loading && previous.hasMore
            ? { ...previous, loading: true, error: false }
            : previous
    ));

    useEffect(() => {
        if (!loading) return undefined;
        let active = true;
        feed.next().then(
            (batch) => {
                if (active) setResult((previous) => ({
                    feed,
                    entries: [...(previous?.feed === feed ? previous.entries : []), ...batch.items],
                    hasMore: batch.hasMore,
                    loading: false,
                }));
            },
            () => {
                if (active) setResult((previous) => ({
                    feed, entries: previous?.feed === feed ? previous.entries : [],
                    hasMore: true, loading: false, error: true,
                }));
            },
        );
        return () => { active = false; };
    }, [feed, loading]);

    useEffect(() => {
        if (loading || error || !hasMore || !marker.current || typeof IntersectionObserver === 'undefined') return undefined;
        const observer = new IntersectionObserver(([entry]) => {
            if (!entry.isIntersecting) return;
            observer.disconnect();
            setResult((previous) => previous?.feed === feed && !previous.loading && !previous.error
                ? { ...previous, loading: true }
                : previous);
        }, { rootMargin: '0px 0px 100px' });
        observer.observe(marker.current);
        return () => observer.disconnect();
    }, [feed, loading, error, hasMore]);

    return (
        <section className="v2-profile-journey" aria-label="Hành trình sinh viên">
            <header className="v2-journey-header">
                <BookOpenText size={24} aria-hidden="true" />
                <div>
                    <h2>Hành trình sinh viên</h2>
                    <p>Hoạt động và đóng góp của bạn qua từng học kỳ.</p>
                </div>
            </header>
            {years.map(({ year, chapters }) => (
                <section key={year} className="v2-journey-year">
                    <h3>{year ? `Năm ${year}` : 'Chưa xác định năm'}</h3>
                    {chapters.map(({ id, label, entries }) => (
                        <section key={id} className="v2-journey-term">
                            <h4>{label}</h4>
                            <ol className="v2-journey-list">
                                {entries.map((entry) => {
                                    const Icon = entry.kind === 'activity' ? CalendarDays : Sparkles;
                                    const badge = certificates.badges.get(entry.activityId);
                                    return (
                                        <li key={entry.id}>
                                            <Link to={entry.href} className="v2-journey-entry">
                                                <span className="v2-journey-entry-icon">
                                                    {badge ? (
                                                        <img
                                                            src={`data:image/png;base64,${badge.badgePng}`}
                                                            alt={badge.title ? `Huy hiệu: ${badge.title}` : 'Huy hiệu hoạt động'}
                                                            title={badge.title}
                                                            width={38}
                                                            height={38}
                                                            loading="lazy"
                                                        />
                                                    ) : <Icon size={24} aria-hidden="true" />}
                                                </span>
                                                <span className="v2-journey-entry-copy">
                                                    <strong>{entry.title}</strong>
                                                    <small>{entry.description}</small>
                                                </span>
                                                {Number.isFinite(entry.timestamp) && (
                                                    <time dateTime={new Date(entry.timestamp).toISOString()}>
                                                        {dateFormat.format(entry.timestamp)}
                                                    </time>
                                                )}
                                                <ArrowUpRight size={16} aria-hidden="true" />
                                            </Link>
                                            {badge?.id && onCoverBadge && (
                                                <button type="button" className="v2-button v2-journey-cover-action"
                                                    disabled={coverBadgeDisabled} onClick={() => onCoverBadge(badge)}>
                                                    Đặt huy hiệu lên ảnh bìa
                                                </button>
                                            )}
                                        </li>
                                    );
                                })}
                            </ol>
                        </section>
                    ))}
                </section>
            ))}
            <div className="v2-journey-pagination" ref={marker} aria-live="polite">
                {loading && <p role="status">{entries.length ? 'Đang tải thêm…' : 'Đang tải hành trình…'}</p>}
                {error && <p role="alert">Không thể tải lịch sử hành trình.</p>}
                {!loading && hasMore && (
                    <button type="button" className="v2-button" onClick={loadMore}>
                        {error ? 'Thử lại' : <><ArrowDown size={15} aria-hidden="true" /> Tải thêm</>}
                    </button>
                )}
                {!loading && !hasMore && <p>{entries.length ? 'Bạn đã xem hết hành trình.' : 'Chưa có hoạt động hoặc đóng góp nào.'}</p>}
            </div>
        </section>
    );
}
