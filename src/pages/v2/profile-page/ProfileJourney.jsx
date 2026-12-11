import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { createPersonalExperienceClient, EXPERIENCE_STATES } from '../personal-experience/personal-experience-data';
import { groupJourney, loadJourneyPages } from './profile-journey';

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
    };
}

export default function ProfileJourney({ api, userId }) {
    const [attempt, retry] = useState(0);
    const [result, setResult] = useState(null);

    useEffect(() => {
        let active = true;
        const client = createPersonalExperienceClient(api, userId);
        Promise.allSettled([
            loadJourneyPages((params) => api.getMyActivityHistory(params), () => active),
            loadJourneyPages(client.list, () => active),
        ]).then(([history, contributions]) => {
            if (!active) return;
            const entries = [
                ...(history.value ?? []).map(activityEntry),
                ...(contributions.value ?? []).map(contributionEntry),
            ];
            setResult({
                years: groupJourney([...new Map(entries.map((entry) => [entry.id, entry])).values()]),
                failures: [
                    history.status === 'rejected' && 'hoạt động',
                    contributions.status === 'rejected' && 'đóng góp và trải nghiệm',
                ].filter(Boolean),
            });
        });
        return () => { active = false; };
    }, [api, userId, attempt]);

    return (
        <section className="v2-profile-panel v2-profile-journey">
            <h2>Hành trình sinh viên</h2>
            <p>Hoạt động, đóng góp và trải nghiệm của bạn qua từng năm và học kỳ.</p>
            {!result && <p role="status">Đang tải hành trình…</p>}
            {result?.failures.length > 0 && (
                <div>
                    <p role="alert">Không thể tải lịch sử {result.failures.join(' và ')}.</p>
                    <button type="button" className="v2-button" onClick={() => {
                        setResult(null);
                        retry((previous) => previous + 1);
                    }}>Thử lại</button>
                </div>
            )}
            {result && !result.failures.length && !result.years.length && <p>Chưa có hoạt động hoặc trải nghiệm nào.</p>}
            {result?.years.map(({ year, chapters }, index) => (
                <details key={year} open={index === 0} className="v2-profile-journey-year">
                    <summary>{year ? `Năm ${year}` : 'Chưa xác định năm'}</summary>
                    {chapters.map(({ id, label, entries }) => (
                        <section key={id} className="v2-profile-journey-term">
                            <h3>{label}</h3>
                            <ol>
                                {entries.map((entry) => (
                                    <li key={entry.id}>
                                        {Number.isFinite(entry.timestamp) && (
                                            <time dateTime={new Date(entry.timestamp).toISOString()}>
                                                {dateFormat.format(entry.timestamp)}
                                            </time>
                                        )}
                                        <Link to={entry.href}>{entry.title}</Link>
                                        <small>{entry.description}</small>
                                    </li>
                                ))}
                            </ol>
                        </section>
                    ))}
                </details>
            ))}
        </section>
    );
}
