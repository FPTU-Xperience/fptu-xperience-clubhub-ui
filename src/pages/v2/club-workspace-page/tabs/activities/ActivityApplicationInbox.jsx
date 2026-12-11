import { useEffect, useId, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ArrowRight, FileText } from 'lucide-react';
import { useAuth } from '../../../../../context/AuthContext';
import DirectoryPagination from '../../../../../components/v2/directory-pagination/DirectoryPagination';
import { reportTemplateUrl } from '../../../report-detail-page/report-templates';
import {
    applicationInboxPage,
    applicationResumeUrl,
    applicationStatusLabels as labels,
} from '../../../activity-application/application-inbox.js';
import { applicationDraftKey, readApplicationDraft } from '../../../activity-application/application-local-draft.js';
import './ActivityApplicationInbox.scss';

function ApplicationCard({ row, to, localDraft }) {
    const title = localDraft?.draft.title?.trim() || row.title || (row.id ? `Đơn #${row.id}` : 'Đơn chưa có tiêu đề');
    const action = row.status === 'REVISION_REQUESTED' ? 'Bổ sung hồ sơ'
        : row.status === 'DRAFT' ? 'Tiếp tục bản nháp' : 'Xem hồ sơ';
    return (
        <li className="v2-application-card">
            <div className="v2-application-card-heading">
                <span className="v2-application-card-icon"><FileText size={19} aria-hidden="true" /></span>
                <div>
                    {row.id && <small>Đơn #{row.id}</small>}
                    <h3>{title}</h3>
                </div>
                <span className="v2-application-card-status" data-status={row.status}>{labels[row.status]}</span>
            </div>
            {row.reviewReason && <p className="v2-application-card-review"><strong>Ý kiến CTSV</strong>{row.reviewReason}</p>}
            <div className="v2-application-card-footer">
                {localDraft && <small>Có nội dung lưu trên thiết bị này</small>}
                <Link className="v2-button" to={to} aria-label={`${action}: ${title}`}>
                    {action} <ArrowRight size={15} aria-hidden="true" />
                </Link>
            </div>
        </li>
    );
}

export default function ActivityApplicationInbox({ api, clubId, clubCode, semester }) {
    const panelId = useId();
    const [expanded, setExpanded] = useState(true);
    const { user } = useAuth();
    const [page, setPage] = useState(1);
    const [status, setStatus] = useState('ALL');
    const [attempt, retry] = useState(0);
    const [result, setResult] = useState(null);
    const [error, setError] = useState('');
    const period = semester?.id;
    const pendingDraft = status === 'ALL' || status === 'DRAFT'
        ? readApplicationDraft(applicationDraftKey(user?.id, clubId, period)) : null;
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
                <div className="v2-tabs v2-application-inbox-filters" role="group" aria-label="Trạng thái hồ sơ">
                    {[['ALL', 'Tất cả'], ...Object.entries(labels)].map(([value, label]) => (
                        <button key={value} type="button" className={status === value ? 'active' : ''}
                            aria-pressed={status === value} onClick={() => { setStatus(value); setPage(1); }}>
                            {label}
                        </button>
                    ))}
                </div>
                {!period && <p>Chọn học kỳ để tải hồ sơ.</p>}
                {period && !result && !error && <p role="status">Đang tải hồ sơ…</p>}
                {error && <p role="alert">{error}</p>}
                {(pendingDraft || result) && (
                    <ul className="v2-application-inbox-list">
                        {pendingDraft && page === 1 && (
                            <ApplicationCard row={{ status: 'DRAFT' }} localDraft={pendingDraft} to={editor} />
                        )}
                        {result?.items.map((row) => (
                            <ApplicationCard key={row.id} row={row} to={applicationResumeUrl(editor, row.id, period)}
                                localDraft={['DRAFT', 'REVISION_REQUESTED'].includes(row.status)
                                    ? readApplicationDraft(applicationDraftKey(user?.id, clubId, period, row.id)) : null} />
                        ))}
                    </ul>
                )}
                {result && (
                    <>
                        {!pendingDraft && !result.items.length && <p>Không có hồ sơ phù hợp trong học kỳ này.</p>}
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
