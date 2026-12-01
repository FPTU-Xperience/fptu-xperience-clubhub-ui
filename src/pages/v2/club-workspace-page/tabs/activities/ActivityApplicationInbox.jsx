import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import DirectoryPagination from '../../../../../components/v2/directory-pagination/DirectoryPagination';
import { reportTemplateUrl } from '../../../report-detail-page/report-templates';
import { applicationInboxPage, applicationResumeUrl } from '../../../activity-application/application-inbox.js';
import './ActivityApplicationInbox.scss';

const labels = {
    DRAFT: 'Bản nháp',
    REVISION_REQUESTED: 'Cần bổ sung',
    SUBMITTED: 'Chờ CTSV duyệt',
    APPROVED: 'Đã duyệt',
    REJECTED: 'Đã từ chối',
};

export default function ActivityApplicationInbox({ api, clubId, clubCode, semester }) {
    const [page, setPage] = useState(1);
    const [status, setStatus] = useState('ALL');
    const [attempt, retry] = useState(0);
    const [result, setResult] = useState(null);
    const [error, setError] = useState('');
    const period = semester?.reportPeriod || semester?.invitationCode || semester?.code || semester?.id;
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
        `/v2/my-clubs/${encodeURIComponent(clubCode)}/reports`,
    );
    return (
        <section className="v2-application-inbox" aria-label="Hồ sơ hoạt động CLB">
            <div className="v2-application-inbox-heading">
                <div>
                    <h2>Hồ sơ hoạt động</h2>
                    <p>Theo dõi xét duyệt và bổ sung hồ sơ trong học kỳ đang chọn.</p>
                </div>
                <button className="v2-button" type="button" onClick={() => retry((value) => value + 1)}>
                    Tải lại
                </button>
            </div>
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
                                {['DRAFT', 'REVISION_REQUESTED', 'SUBMITTED'].includes(row.status) && (
                                    <Link className="v2-button" to={applicationResumeUrl(editor, row.id, semester?.id)}>
                                        {row.status === 'SUBMITTED'
                                            ? 'Xem hồ sơ đã gửi'
                                            : row.status === 'REVISION_REQUESTED'
                                              ? 'Bổ sung hồ sơ'
                                              : 'Tiếp tục bản nháp'}
                                    </Link>
                                )}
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
        </section>
    );
}
