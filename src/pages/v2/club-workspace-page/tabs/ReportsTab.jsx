import { clubCapability, clubDraftReport, clubLeadership } from '../../../../services/club-capabilities';
import { useListQuery } from '../../use-list-query';
import { useWorkspaceSemester } from '../WorkspaceSemesterContext';
import { workspaceSemesterQuery, workspaceSemesterKey, workspaceSemesterPath } from '../workspace-semester-data';
import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, ChevronRight, ClipboardCheck, FileText, Plus } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../../../../context/AuthContext';
import WorkspaceTabLayout from './WorkspaceTabLayout';
import useWorkspaceResource from './useWorkspaceResource';
import ReportTemplateModal from '../../report-detail-page/ReportTemplateModal';
import { reportTemplateLabel } from '../../report-detail-page/report-templates';
import { reportDate } from '../../report-detail-page/report-detail-data';
import { formatReportType } from '../../../../locales/vi';
import ClubExperiencePanel from './ClubExperiencePanel';
import './ReportsTab.scss';

const statusLabels = {
    DRAFT: 'Bản nháp',
    SUBMITTED: 'Đã nộp',
    AWAITINGFINANCE: 'Chờ tài chính',
    UNDERREVIEW: 'Đang duyệt',
    APPROVED: 'Đã duyệt',
    REJECTED: 'Cần chỉnh sửa',
    ARCHIVED: 'Lưu trữ',
};
const PAGE_SIZE = 100;

function ReportRow({ report, basePath, search }) {
    const type = reportTemplateLabel(report) || (report.reportType ? formatReportType(report.reportType) : '');
    const title = report.title || report.details?.[0]?.activityName || type || report.tag || `Báo cáo #${report.id}`;
    const metadata = [type !== title && type, report.period].filter(Boolean).join(' · ');
    const status = (report.status || '').toUpperCase().replace(/\s+/g, '');
    return (
        <li>
            <Link className="v2-workspace-report-row" to={`${basePath}/${encodeURIComponent(report.id)}${search}`}>
                <div className="v2-workspace-report-name">
                    <strong>{title}</strong>
                    {metadata && <small>{metadata}</small>}
                </div>
                <span className="v2-workspace-report-status" data-status={status}>
                    {statusLabels[status] || report.status || 'Chưa cập nhật'}
                </span>
                <span className="v2-workspace-report-date">
                    <span>Hạn nộp</span> {report.dueDate ? reportDate(report.dueDate) : 'Chưa đặt'}
                </span>
                <ChevronRight size={17} aria-hidden="true" />
            </Link>
        </li>
    );
}

export default function ReportsTab({ workspace, readOnly = false }) {
    const [list, setList] = useListQuery({ page: 1 });
    const { page } = list;
    const setPage = (value) => setList('page', value);
    const [choosingTemplate, setChoosingTemplate] = useState(false);
    const location = useLocation();
    const clubId = workspace?.clubId;
    const { api, clubAccess } = useAuth();
    const access = clubAccess.find((item) => String(item.clubId) === String(clubId));
    const canCreate =
        clubCapability(access, 'club.reports.draft.write') || clubCapability(access, 'club.finance.draft.write');
    const { semester } = useWorkspaceSemester();
    const canCreateInSemester = canCreate && !readOnly && semester?.editable !== false;
    const leadership = clubLeadership(access);
    const basePath = location.pathname.replace(/\/$/, '');
    const completedActivities = workspaceSemesterPath(
        `${basePath.replace(/\/reports$/, '')}/activities?status=COMPLETED`,
        semester,
    );
    useEffect(() => {
        setChoosingTemplate(false);
    }, [clubId, semester]);
    const load = useCallback(
        (id) =>
            api.getReports({ ...workspaceSemesterQuery(semester, 'reports'), clubId: id, page, pageSize: PAGE_SIZE }),
        [api, semester, page],
    );
    const result = useWorkspaceResource(clubId, load, `${workspaceSemesterKey(semester)}:${page}`);
    const reports = result.data?.items || [];
    const total = result.data?.total;
    const pageCount = Number.isFinite(total) ? Math.max(1, Math.ceil(total / PAGE_SIZE)) : null;
    return (
        <WorkspaceTabLayout
            title="Báo cáo"
            className="v2-workspace-reports"
            description={
                semester?.reportPeriod && semester.label
                    ? `Hồ sơ và kết quả hoạt động · ${semester.label}`
                    : 'Hồ sơ và kết quả hoạt động của CLB'
            }
            action={
                canCreateInSemester && (
                    <button
                        type="button"
                        className="v2-button v2-button--primary"
                        onClick={() => setChoosingTemplate(true)}
                    >
                        <Plus size={17} aria-hidden="true" /> Tạo báo cáo CLB
                    </button>
                )
            }
            records={reports}
        >
            {(records) => (
                <>
                    {leadership && !readOnly && (
                        <aside className="v2-workspace-reports-recap" aria-labelledby="workspace-reports-recap">
                            <span className="v2-workspace-report-icon" aria-hidden="true">
                                <ClipboardCheck size={20} />
                            </span>
                            <div>
                                <h2 id="workspace-reports-recap">Báo cáo kết thúc để ghi nhận XP</h2>
                                <p>Mở hoạt động và nộp báo cáo trong tab Recap để CTSV xét duyệt.</p>
                            </div>
                            <Link to={completedActivities} className="v2-button">
                                Xem hoạt động đã hoàn thành <ArrowRight size={16} aria-hidden="true" />
                            </Link>
                        </aside>
                    )}
                    <div className={`v2-workspace-reports-content${leadership ? ' has-overview' : ''}`}>
                        <section className="v2-workspace-report-panel" aria-labelledby="workspace-report-list">
                            <header className="v2-workspace-report-panel-header">
                                <h2 id="workspace-report-list">
                                    <FileText size={19} aria-hidden="true" /> Báo cáo CLB
                                </h2>
                                {result.status === 'ready' && <span>{total ?? records.length} báo cáo</span>}
                            </header>
                            {result.status === 'loading' && (
                                <p className="v2-workspace-report-note" role="status">
                                    Đang tải báo cáo…
                                </p>
                            )}
                            {result.status !== 'loading' && result.status !== 'ready' && (
                                <div className="v2-workspace-report-note" role="alert">
                                    Không tải được báo cáo.
                                    <button className="v2-button" type="button" onClick={result.retry}>
                                        Thử lại
                                    </button>
                                </div>
                            )}
                            {result.status === 'ready' && records.length === 0 && (
                                <p className="v2-workspace-report-note">
                                    {page > 1
                                        ? 'Trang này chưa có báo cáo.'
                                        : 'Chưa có báo cáo CLB trong phạm vi đang xem.'}
                                </p>
                            )}
                            {records.length > 0 && (
                                <ul className="v2-workspace-report-list" role="list">
                                    {records.map((report) => (
                                        <ReportRow
                                            key={report.id}
                                            report={report}
                                            basePath={basePath}
                                            search={location.search}
                                        />
                                    ))}
                                </ul>
                            )}
                            {(page > 1 || pageCount > 1) && (
                                <nav className="v2-workspace-report-pagination" aria-label="Phân trang báo cáo">
                                    <button
                                        className="v2-button"
                                        type="button"
                                        aria-label="Trang trước"
                                        disabled={page === 1 || result.status === 'loading'}
                                        onClick={() => setPage((value) => value - 1)}
                                    >
                                        <ArrowLeft size={16} aria-hidden="true" />
                                    </button>
                                    <span aria-live="polite">
                                        Trang {page}
                                        {pageCount ? ` / ${pageCount}` : ''}
                                    </span>
                                    <button
                                        className="v2-button"
                                        type="button"
                                        aria-label="Trang sau"
                                        disabled={result.status !== 'ready' || !pageCount || page >= pageCount}
                                        onClick={() => setPage((value) => value + 1)}
                                    >
                                        <ArrowRight size={16} aria-hidden="true" />
                                    </button>
                                </nav>
                            )}
                        </section>
                        {leadership && (
                            <ClubExperiencePanel
                                key={`${clubId}:${semester?.id}`}
                                clubId={clubId}
                                semester={semester}
                                readOnly={readOnly || semester?.editable === false}
                            />
                        )}
                    </div>
                    {choosingTemplate && canCreateInSemester && (
                        <ReportTemplateModal
                            key={`${clubId}:${workspaceSemesterKey(semester)}`}
                            api={api}
                            workspace={workspace}
                            semester={semester}
                            basePath={basePath}
                            canUseTemplate={(template) => clubDraftReport(access, template)}
                            onClose={() => setChoosingTemplate(false)}
                        />
                    )}
                </>
            )}
        </WorkspaceTabLayout>
    );
}
