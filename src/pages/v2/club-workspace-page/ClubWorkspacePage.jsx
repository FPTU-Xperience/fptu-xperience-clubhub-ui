import { clubLeadership, clubRoleSummary } from '../../../services/club-capabilities';
import {
    WorkspaceSemesterProvider,
    WorkspaceSemesterSelect,
    useWorkspaceSemesterSelection,
} from './WorkspaceSemesterContext';
import { ChevronRight } from 'lucide-react';
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import PageState from '../../../components/v2/PageState';
import { useClubWorkspace } from '../workspace-data';
import { useWorkspaceDashboard } from '../workspace-dashboard-data';
import WorkspaceTabView from './tabs/WorkspaceTabView';
import WorkspaceLeftRail, { getWorkspaceSections } from './WorkspaceLeftRail';
import ActivityManagementPage from './tabs/activities/ActivityManagementPage';
import WorkspaceHome from './WorkspaceHome';
import ClubDisbandRequest from './ClubDisbandRequest';
import ReportDetailPage from '../report-detail-page/ReportDetailPage';
import ReportEditorPage from '../report-detail-page/ReportEditorPage';
import { reportTemplateContext } from '../report-detail-page/report-templates';
import { canViewClubDeclarations } from './tabs/student-declarations/club-declarations-data';
import './ClubWorkspacePage.scss';
import { useAuth } from '../../../context/AuthContext';
export default function ClubWorkspacePage({ api, sessionKey, viewer }) {
    const { clubCode: routeClubCode } = useParams();
    const result = useClubWorkspace(api, sessionKey, routeClubCode);
    return <ClubWorkspaceView api={api} sessionKey={sessionKey} viewer={viewer} result={result} />;
}

export function ClubWorkspaceView({ api, sessionKey, viewer, result, observation = false }) {
    const access = useAuth()?.clubAccess?.find(item => String(item.clubId) === String(result.clubId));
    const treasurer = !observation && access?.isTreasurer === true;
    const { clubCode: routeClubCode } = useParams();
    const location = useLocation();
    const navigate = useNavigate();
    const manager = !observation && clubLeadership(access);
    const encodedCode = encodeURIComponent(result.workspace?.clubCode || routeClubCode || '');
    const base = observation ? `/ctsv/clubs/${encodedCode}/workspace` : `/my-clubs/${encodedCode}`;
    const reportCreate = location.pathname.slice(base.length).replace(/\/$/, '') === '/reports/create';
    const createContext = reportCreate ? reportTemplateContext(location.search) : null;
    const activityApplication = createContext?.template.id === 'create-activity';
    const semesterSelection = useWorkspaceSemesterSelection(
        sessionKey,
        result.clubId,
        result.workspace?.semesters,
        api,
        activityApplication ? createContext.period : undefined,
    );
    // Refresh shared summaries when entering activities or the member roster.
    const dashboardRefreshKey = /\/(activities|members)\/?$/.test(location.pathname) ? location.key : null;
    const dashboard = useWorkspaceDashboard(
        api,
        result.status === 'populated' ? result.clubId : null,
        manager,
        sessionKey,
        semesterSelection.semester,
        dashboardRefreshKey,
    );
    if (result.status !== 'populated')
        return (
            <div className="v2-public-content v2-workspace-state">
                <PageState
                    status={result.status}
                    onRetry={result.retry}
                    title={result.status === 'empty' ? 'Bạn chưa có không gian CLB' : undefined}
                    description={
                        result.status === 'empty'
                            ? 'Khi được duyệt vào một CLB, không gian của bạn sẽ xuất hiện tại đây.'
                            : undefined
                    }
                >
                    {null}
                </PageState>
                {['not-found', 'forbidden'].includes(result.status) && (
                    <Link className="v2-button" to={observation || result.status === 'forbidden' ? '/clubs' : '/my-clubs'}>
                        {observation || result.status === 'forbidden' ? 'Về danh sách CLB' : 'Về CLB của tôi'}
                    </Link>
                )}
            </div>
        );
    const canViewDeclarations = canViewClubDeclarations(manager, result.workspace, observation, access);
    const availableSections = getWorkspaceSections(manager, observation, canViewDeclarations, treasurer, observation ? null : access);
    const relativePath = location.pathname.slice(base.length).split('/').filter(Boolean)[0] || '';
    if (observation && relativePath === 'club-page') return <Navigate to={base} replace />;
    if (relativePath === 'attendance') return <Navigate to={`${base}/activities`} replace />;
    const activeSection = availableSections.find(([path]) => path === relativePath);
    const activityDetailId =
        !observation && location.pathname.slice(base.length).match(/^\/activities\/([^/]+)\/?$/)?.[1];
    const reportDetailId = location.pathname.slice(base.length).match(/^\/reports\/([^/]+)\/?$/)?.[1];
    const reportEditId = location.pathname.slice(base.length).match(/^\/reports\/([^/]+)\/edit\/?$/)?.[1];
    const declarationSection = relativePath === 'student-declarations';
    const sectionLabel = activityApplication ? 'Hồ sơ hoạt động'
        : declarationSection && !observation ? 'Trải nghiệm tự khai' : activeSection?.[1] || 'Trang không khả dụng';
    return (
        <WorkspaceSemesterProvider value={semesterSelection}>
            <div
                data-help-workspace={observation ? undefined : routeClubCode}
                data-help-club-id={observation ? undefined : result.clubId}
                data-help-semester={observation ? undefined : semesterSelection.semester?.id}
                className={`v2-production-workspace${activeSection && !relativePath ? ' v2-production-workspace--home' : ''}${relativePath === 'reports' ? ' v2-production-workspace--report' : ''}${activityDetailId ? ' v2-production-workspace--activity-detail' : ''}`}
            >
                <WorkspaceLeftRail
                    workspace={{
                        ...result.workspace,
                        ...(access ? { displayRole: access.isManager ? 'CLUB_OWNER' : clubLeadership(access) ? 'VICE_PRESIDENT' : access.isTreasurer ? 'TREASURER' : 'MEMBER' } : {}),
                        pendingApplications: dashboard.data?.pendingApplications ?? null,
                        ongoingActivityCount: dashboard.data?.ongoingActivityCount ?? null,
                    }}
                    selections={result.data}
                    base={base}
                    manager={manager}
                    observation={observation}
                    canViewDeclarations={canViewDeclarations}
                    treasurer={treasurer}
                    access={observation ? null : access}
                    onClubChange={(clubCode) => navigate(`/my-clubs/${encodeURIComponent(clubCode)}`)}
                />
                <main className="v2-workspace-main">
                    <header className="v2-workspace-bar">
                        <div>
                            <span>{observation ? 'Câu lạc bộ' : 'CLB của tôi'}</span>
                            <ChevronRight size={14} />
                            <span className="v2-workspace-breadcrumb-club" title={result.workspace.name}>
                                {result.workspace.name}
                            </span>
                            <ChevronRight size={14} /> <strong title={sectionLabel}>{sectionLabel}</strong>
                        </div>
                        <div>
                            <span className={`v2-workspace-role ${manager ? 'is-manager' : ''}`}>
                                {observation ? 'CTSV · Chỉ xem' : clubRoleSummary(access)}
                            </span>
                            {!activityApplication && <WorkspaceSemesterSelect activityApplications={relativePath === 'activities'} />}
                        </div>
                    </header>
                    <div className="v2-workspace-content">
                        {declarationSection && observation ? (
                            <PageState
                                status="forbidden"
                                description="Chỉ BQL được cấp quyền trong CLB mới có thể mở trải nghiệm của sinh viên."
                            />
                        ) : reportCreate || reportEditId ? (
                            <ReportEditorPage
                                key={`${sessionKey}:${result.clubId}:${reportEditId || 'create'}:${location.search}:${activityApplication ? semesterSelection.semester?.id ?? '' : ''}`}
                                api={api}
                                sessionKey={sessionKey}
                                workspace={result.workspace}
                                base={base}
                                semester={semesterSelection.semester}
                                semesterCatalog={activityApplication ? semesterSelection : undefined}
                                reportId={reportEditId}
                                readOnly={observation || (!activityApplication && semesterSelection.semester?.editable === false)}
                            />
                        ) : reportDetailId ? (
                            <ReportDetailPage
                                key={`${sessionKey}:${result.clubId}:${reportDetailId}`}
                                api={api}
                                sessionKey={sessionKey}
                                reportId={reportDetailId}
                                workspace={result.workspace}
                                base={base}
                                readOnly={observation || semesterSelection.semester?.editable === false}
                            />
                        ) : activityDetailId ? (
                            <ActivityManagementPage
                                key={`${sessionKey}:${result.clubId}:${activityDetailId}`}
                                api={api}
                                sessionKey={sessionKey}
                                activityId={activityDetailId}
                                workspace={result.workspace}
                                manager={manager}
                                base={base}
                            />
                        ) : activeSection && !relativePath ? (
                            <WorkspaceHome
                                workspace={result.workspace}
                                manager={manager}
                                base={base}
                                viewer={viewer}
                                dashboard={dashboard}
                                observation={observation}
                            />
                        ) : (
                            <>
                                <WorkspaceTabView
                                    label={sectionLabel}
                                    manager={manager}
                                    readOnly={observation}
                                    dashboard={dashboard}
                                    workspace={result.workspace}
                                />
                                {activeSection && relativePath === 'members' && !observation && access?.isManager === true && (
                                    <ClubDisbandRequest key={`${sessionKey}:${result.clubId}`} api={api} clubId={result.clubId} />
                                )}
                            </>
                        )}
                    </div>
                </main>
            </div>
        </WorkspaceSemesterProvider>
    );
}
