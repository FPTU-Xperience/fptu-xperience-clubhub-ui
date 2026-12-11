import { useEffect, useId, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { Link } from 'react-router-dom';
import DirectoryPagination from '../../../../../components/v2/directory-pagination/DirectoryPagination';
import { reportTemplateUrl } from '../../../report-detail-page/report-templates';
import {
    applicationInboxPage,
    applicationResumeUrl,
    applicationStatusLabels as labels,
} from '../../../activity-application/application-inbox.js';
import './ActivityApplicationInbox.scss';

export default function ActivityApplicationInbox({ api, clubId, clubCode, semester }) {
    const panelId = useId();
    const [expanded, setExpanded] = useState(true);
    const [page, setPage] = useState(1);
    const [status, setStatus] = useState('ALL');
    const [attempt, retry] = useState(0);
    const [result, setResult] = useState(null);
    const [error, setError] = useState('');
    const period = semester?.id;
    useEffect(() => {
        let active = true;
        setResult(null);
        setError('');
        if (!period) return;
        const params = new URLSearchParams({
            clubId: String(clubId),
            semesterId: period,
            page: String(page),
            pageSize: '10',
        });
        if (status !== 'ALL') params.set('status', status);
        api.request(`/api/activity-applications?${params}`)
            .then((value) => {
                if (active) setResult(applicationInboxPage(value, clubId));
            })
            .catch((issue) => {
                if (active) setError(issue.message || 'Không tải được hồ sơ hoạt động.');
            });
        return () => {
            active = false;
        };
    }, [api, clubId, period, page, status, attempt]);
    const editor = reportTemplateUrl(
        'create-activity',
        clubId,
        semester,
        null,
        `/my-clubs/${encodeURIComponent(clubCode)}/reports`,
    );
    return (
        <section className="v2-application-inbox" aria-label="Hồ sơ hoạt động CLB">
            <div className="v2-application-inbox-heading">
                <h2>Hồ sơ hoạt động</h2>
                <div className="v2-application-inbox-actions">
                    {expanded && (
                        <button className="v2-button" type="button" onClick={() => retry((value) => value + 1)}>
                            Tải lại
                        </button>
                    )}
                    <button
                        className="v2-button"
                        type="button"
                        aria-expanded={expanded}
                        aria-controls={panelId}
                        onClick={() => setExpanded((value) => !value)}
                    >
                        {expanded ? 'Thu gọn' : 'Mở rộng'}
                        {expanded ? (
                            <ChevronUp size={16} aria-hidden="true" />
                        ) : (
                            <ChevronDown size={16} aria-hidden="true" />
                        )}
                    </button>
                </div>
            </div>
            <div id={panelId} hidden={!expanded}>
                <p>Theo dõi xét duyệt và bổ sung hồ sơ trong học kỳ đang chọn.</p>
                <label>
                    Trạng thái hồ sơ{' '}
                    <select
                        value={status}
                        onChange={(event) => {
                            setStatus(event.target.value);
                            setPage(1);
                        }}
                    >
                        <option value="ALL">Tất cả</option>
                        {Object.entries(labels).map(([value, label]) => (
                            <option key={value} value={value}>
                                {label}
                            </option>
                        ))}
                    </select>
                </label>
                {!period && <p>Chọn học kỳ để tải hồ sơ.</p>}
                {period && !result && !error && <p role="status">Đang tải hồ sơ…</p>}
                {error && <p role="alert">{error}</p>}
                {result && (
                    <>
                        {!result.items.length && <p>Không có hồ sơ phù hợp trong học kỳ này.</p>}
                        <ul className="v2-application-inbox-list">
                            {result.items.map((row) => (
                                <li key={row.id}>
                                    <div>
                                        <strong>{row.title || `Hồ sơ ${row.id}`}</strong>
                                        <span>{labels[row.status]}</span>
                                    </div>
                                    {row.reviewReason && (
                                        <p>
                                            <strong>Ý kiến CTSV:</strong> {row.reviewReason}
                                        </p>
                                    )}
                                    {row.status === 'REVISION_REQUESTED' && (
                                        <p>Cập nhật nội dung theo ý kiến CTSV rồi gửi duyệt lại.</p>
                                    )}
                                    <Link className="v2-button" to={applicationResumeUrl(editor, row.id, semester.id)}>
                                        {row.status === 'REVISION_REQUESTED'
                                            ? 'Bổ sung hồ sơ'
                                            : row.status === 'DRAFT'
                                              ? 'Tiếp tục bản nháp'
                                              : 'Xem hồ sơ'}
                                    </Link>
                                </li>
                            ))}
                        </ul>
                        <DirectoryPagination
                            currentPage={page}
                            totalPages={Math.max(1, result.totalPages)}
                            onPageChange={setPage}
                        />
                    </>
                )}
            </div>
        </section>
    );
}
