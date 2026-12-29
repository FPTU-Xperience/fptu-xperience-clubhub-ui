import { activityWorkspacePath } from '../../../services/activity-club-navigation';
import StudentActivityActions from '../../../components/v2/activity-detail/StudentActivityActions';
import { useMyClubSelection, useMyApprovedMemberships } from '../my-clubs-data';
import { useEffect, useRef, useState } from 'react';
import { Link, useParams, useLocation } from 'react-router-dom';
import { useActivityDetail } from '../activity-data';
import { isActivityPublic } from '../activity-publication';
import { useClubDirectory } from '../discover-data';
import PageState from '../../../components/v2/PageState';
import ActivityProfileLayout, { ActivityOverview } from '../../../components/v2/activity-detail/ActivityProfileLayout';
import ActivityResources, { activityGalleryImages } from '../../../components/v2/activity-detail/ActivityResources';
import { useEditorialContent } from '../../../components/v2/common/EditorialContent';
import ActivityAttendance from '../../../components/v2/activity-detail/ActivityAttendance';
import { publicActivityResources } from '../../../components/v2/activity-detail/activity-resources-data';
import '../../../components/v2/activity-card/ActivityCard.scss';
import './ActivityDetailPage.scss';
import ClubNavigationLinks from '../../../components/v2/common/ClubNavigationLinks';
import PublicShareButton from '../../../components/v2/common/PublicShareButton';
import ActivityStaffingPanel from '../../../components/v2/activity-detail/ActivityStaffingPanel';
import useActivityStaffing from '../../../components/v2/activity-detail/useActivityStaffing';
import CampusActivityStaffing, { useCampusActivityStaffing } from '../../../components/v2/activity-detail/CampusActivityStaffing';
import { hasRecruitmentPositions } from '../../../services/activity-staffing';
import { SharedAttendanceCode } from '../../../components/v2/activity-detail/AttendanceQr';
import StudentSessionSources from '../../../components/v2/activity-detail/StudentSessionSources';
import { useAttendanceOpen } from '../../../components/v2/activity-detail/useAttendanceOpen';
import ActivityContest, { useActivityContest } from '../../../components/v2/activity-detail/ActivityContest';
import ActivityRewards from '../../../components/v2/activity-detail/ActivityRewards';
import { useDiscoveryInteraction } from '../../../services/discovery-interactions';
import { useAuth } from '../../../context/AuthContext';
import { isAffairsViewer, getAdminSectionUrl } from '../affairs-access';
import { ArrowUpRight } from 'lucide-react';

const tabs = [
    ['overview', 'Tổng quan'],
    ['rewards', 'Phần thưởng'],
    ['documents', 'Tài liệu'],
    ['media', 'Media'],
    ['assignments', 'Phân công'],
    ['recruitment', 'Tuyển nhân sự'],
    ['attendance', 'Điểm danh'],
];
export function PublicActivityProfile({
    activity,
    clubCode,
    sessionKey,
    api,
    onChanged,
    workspaceRead = false,
    workspaceRecap,
    activeTab,
    onTabChange,
    refreshing = false,
    observation = false,
    managementAction,
    shareAction,
}) {
    const { hash } = useLocation();
    const contestSection = useRef(null);
    const contest = useActivityContest(api, activity.id, sessionKey);
    const editorial = useEditorialContent(api, 'activity', activity.id, sessionKey);
    const [localTab, setLocalTab] = useState('overview');
    const [attendanceRevision, setAttendanceRevision] = useState(0);
    const [registrationChange, setRegistrationChange] = useState(null);
    const registered = registrationChange?.activity === activity
        ? registrationChange.registered : activity.isRegistered === true;
    const [operator, setOperator] = useState(null);
    const operatorKey = `${sessionKey}:${activity.id}`;
    useEffect(() => {
        if (observation) return;
        const controller = new AbortController();
        let busy = false;
        const refresh = async () => {
            if (busy) return;
            busy = true;
            try {
                const data = await api.request(`/api/activities/${activity.id}/sessions/operator`, { signal: controller.signal });
                if (!controller.signal.aborted) setOperator({ key: operatorKey, sessions: data.availableSessions });
            } catch { if (!controller.signal.aborted) setOperator(null); }
            finally { busy = false; }
        };
        refresh();
        const timer = setInterval(refresh, 15000);
        return () => { controller.abort(); clearInterval(timer); };
    }, [api, activity.id, operatorKey, observation]);
    const isOperator = operator?.key === operatorKey;
    const showAttendance = !observation && (registered || isOperator) && contest.data?.requiresAttendance !== false;
    const attendanceOpen = useAttendanceOpen(api, activity.id,
        registered && !observation && !['COMPLETED', 'CANCELLED', 'POSTPONED'].includes(activity.status));
    const selectedTab = activeTab ?? localTab;
    const staffing = useActivityStaffing(api, activity.clubId ? activity.id : null, sessionKey);
    const campusActivity = !activity.clubId && Boolean(activity.organizerCampusCode);
    const campusStaffing = useCampusActivityStaffing(api, campusActivity ? activity.id : null, sessionKey);
    const showCampusDuties = Boolean(campusStaffing.data?.duties.length);
    const showRecruitment = campusActivity
        ? Boolean(campusStaffing.data?.positions.length) && (campusStaffing.data.canApply || campusStaffing.data.applications.length > 0 || observation && campusStaffing.data.status !== 'DRAFT')
        : hasRecruitmentPositions(staffing.data);
    const tab = selectedTab === 'attendance' && !showAttendance ? 'overview'
        : selectedTab === 'recruitment' && !showRecruitment && !campusActivity ? 'assignments'
        : selectedTab === 'assignments' && campusActivity && !showCampusDuties ? 'overview'
        : selectedTab;
    const showContest = tab === 'contest' && !refreshing && contest.data?.enabled;
    const currentTab = tab === 'contest' && !contest.data?.enabled ? 'overview' : tab;
    useEffect(() => {
        if (showContest && hash === '#activity-contest') contestSection.current?.scrollIntoView();
    }, [activity.id, hash, showContest]);
    const setTab = onTabChange ?? setLocalTab;
    const selectTab = (next) => {
        if (next === 'assignments' || next === 'recruitment') {
            if (campusActivity) campusStaffing.reload();
            else staffing.retry();
        }
        setTab(next);
    };
    const resources = workspaceRead || observation ? activity.resources : publicActivityResources(activity.resources);
    const membership = useMyClubSelection(api, sessionKey);
    const approvedMemberships = useMyApprovedMemberships(api, sessionKey);
    const workspacePath =
        activityWorkspacePath(activity.clubId, membership, approvedMemberships) ||
        (observation && clubCode ? `/ctsv/clubs/${encodeURIComponent(clubCode)}/workspace` : null);
    const clubLink = <ClubNavigationLinks clubCode={clubCode} workspacePath={workspacePath} />;
    const showRecap = workspaceRead && Boolean(workspaceRecap);
    const interaction = useDiscoveryInteraction(
        workspaceRead || observation ? null : api,
        'activity',
        activity.id,
        activity.discoveryTags?.length > 0,
    );
    const visibleTabs = tabs.filter(
        ([id]) =>
            (id !== 'attendance' || showAttendance) && (id !== 'recruitment' || showRecruitment)
            && (id !== 'assignments' || !campusActivity || showCampusDuties),
    );
    const availableTabs = contest.data?.enabled ? [...visibleTabs, ['contest', 'Cuộc thi']] : visibleTabs;
    return (
        <ActivityProfileLayout
            activity={activity}
            api={api}
            images={activityGalleryImages(resources, editorial, activity.description)}
            contest={contest.data}
            identityRef={interaction.ref}
            tabs={showRecap ? [...availableTabs, ['recap', 'Recap']] : availableTabs}
            tabBadges={attendanceOpen ? { attendance: 'Đang mở' } : undefined}
            tab={currentTab}
            onTabChange={selectTab}
            actions={
                <>
                    {clubLink}
                    {managementAction}
                    {shareAction}
                </>
            }
            registrationActions={
                !observation && (
                    <StudentActivityActions
                        api={api}
                        activity={activity}
                        onChanged={(isRegistered) => {
                            setRegistrationChange({ activity, registered: isRegistered });
                            if (!isRegistered && tab === 'attendance') setTab('overview');
                            onChanged?.();
                        }}
                        disabled={refreshing}
                        compact
                    />
                )
            }
        >
            {refreshing ? (
                <PageState status="loading" />
            ) : (
                <>
                    {currentTab === 'overview' && <ActivityOverview activity={activity} clubLink={clubLink} editorial={editorial} />}
                    {tab === 'rewards' && <ActivityRewards key={`${sessionKey}:${activity.id}`} api={api} activity={activity} contest={contest} clubCode={clubCode} />}
                    {showContest && (
                        <div ref={contestSection} id="activity-contest">
                            <ActivityContest
                                api={api}
                                activityId={activity.id}
                                clubId={activity.clubId}
                                contest={contest}
                                allowSubmissions={!observation}
                                onShowRewards={() => setTab('rewards')}
                            />
                        </div>
                    )}
                    {tab === 'recap' && showRecap && workspaceRecap}
                    {['documents', 'media'].includes(tab) && (
                        <section className="v2-activity-profile-panel" aria-labelledby="activity-resources-title">
                            <h2 id="activity-resources-title" className={tab === 'media' ? 'v2-activity-media-title' : undefined}>
                                {tab === 'documents' ? 'Tài liệu hoạt động' : 'Thư viện media'}
                            </h2>
                            <ActivityResources resources={resources} kind={tab === 'documents' ? 'DOCUMENT' : 'MEDIA'}
                                editorial={editorial} description={activity.description} />
                            {activity.resourceAvailability !== 'AVAILABLE' && (
                                <p role="status">Chưa tải được nguồn tài nguyên hoặc bạn chưa có quyền xem.</p>
                            )}
                        </section>
                    )}
                    {['assignments', 'recruitment'].includes(tab) && (campusActivity ? (
                        <CampusActivityStaffing key={`${sessionKey}:${activity.id}`} api={api} activityId={activity.id}
                            staffing={campusStaffing} mode={tab} readOnly={observation} />
                    ) : (
                        <ActivityStaffingPanel
                            key={`${sessionKey}:${activity.id}:${tab}`}
                            activityId={activity.id}
                            mode={tab}
                            readOnly={observation}
                            staffing={staffing}
                            contactPoint={activity.contactPoint}
                        />
                    ))}
                    {tab === 'attendance' && (
                        <div className="v2-activity-attendance-content">
                            {isOperator && operator.sessions.map(row => row.mode === 'ONLINE'
                                ? <SharedAttendanceCode key={row.id} api={api} activityId={activity.id} session={row} />
                                : <p key={row.id}>Phiên #{row.id}: dùng mục Quét QR trên ứng dụng để xác nhận QR cá nhân.</p>)}
                            {isOperator && !operator.sessions.length && <p>Chưa có phiên điểm danh đang mở.</p>}
                            {registered && <StudentSessionSources
                                key={`sessions:${sessionKey}:${activity.id}`}
                                api={api}
                                activityId={activity.id}
                                attendanceOpen={attendanceOpen}
                                onChanged={() => {
                                    setAttendanceRevision((value) => value + 1);
                                    onChanged?.();
                                }}
                            />}
                            <div className="v2-activity-profile-panel">
                                <ActivityAttendance
                                    key={`${sessionKey}:${activity.id}`}
                                    activity={activity}
                                    manager={false}
                                    revision={attendanceRevision}
                                />
                            </div>
                        </div>
                    )}
                </>
            )}
        </ActivityProfileLayout>
    );
}

export default function ActivityDetailPage({ api, sessionKey }) {
    const { activityId } = useParams();
    const location = useLocation();
    useEffect(() => {
        window.scrollTo({ top: 0 });
    }, [activityId]);
    const { user } = useAuth();
    const observation = isAffairsViewer(user);
    const fromAffairs = observation && new URLSearchParams(location.search).get('from') === 'ctsv';
    const [selection, setSelection] = useState({ activityId, tab: 'overview' });
    const params = new URLSearchParams(location.search);
    const requestedTab = params.get('tab');
    const linkedTab = location.hash === '#activity-contest' ? 'contest'
        : ['rewards', 'recruitment', 'contest'].includes(requestedTab) || (requestedTab === 'attendance' && !observation)
            ? requestedTab : 'overview';
    params.delete('tab');
    const backSearch = params.size ? `?${params}` : '';
    const tab = selection.activityId === activityId && selection.locationKey === location.key ? selection.tab : linkedTab;
    const result = useActivityDetail(api, sessionKey, activityId, !observation, tab, observation);
    const activity =
        result.data && observation && result.data.publicationStatus === 'DRAFT'
            ? { ...result.data, status: 'DRAFT' }
            : result.data;
    const directory = useClubDirectory(api, sessionKey);
    const clubCode =
        directory.data?.find((club) => String(club.id) === String(activity?.clubId))?.code || activity?.clubCode || '';
    const adminUrl =
        observation &&
        activity &&
        getAdminSectionUrl(
            `/ctsv/activities?view=${!activity.clubId ? 'school' : 'club'}&activity=${encodeURIComponent(activity.id)}`,
            { override: import.meta.env.VITE_ADMIN_APP_URL, development: import.meta.env.DEV },
        );
    const managementAction = adminUrl && (
        <a className="v2-button affairs-admin-button" href={adminUrl} target="_blank" rel="noopener noreferrer">
            Quản lý ở Admin <ArrowUpRight size={17} aria-hidden="true" />
        </a>
    );
    return (
        <div className="v2-public-content v2-activity-detail-page">
            <Link className="v2-text-link" to={fromAffairs ? '/ctsv/activities' : `/activities${backSearch}`}>
                ← Quay lại {fromAffairs ? 'hoạt động cấp trường' : 'hoạt động'}
            </Link>
            {activity && !observation && !isActivityPublic(activity) ? (
                <PageState
                    status="not-found"
                    title="Hoạt động chưa công khai"
                    description="Hoạt động này chưa được xuất bản hoặc đã được ẩn."
                />
            ) : activity ? (
                <PublicActivityProfile
                    key={`${sessionKey}:${activity.id}`}
                    activity={activity}
                    clubCode={clubCode}
                    observation={observation}
                    managementAction={managementAction}
                    shareAction={isActivityPublic(activity) && <PublicShareButton kind="activity" id={activity.id} />}
                    sessionKey={sessionKey}
                    api={api}
                    activeTab={tab}
                    onTabChange={(next) => setSelection({ activityId, locationKey: location.key, tab: next })}
                    refreshing={result.status === 'loading'}
                    onChanged={result.retry}
                />
            ) : (
                <PageState
                    status={result.status}
                    onRetry={result.retry}
                    title={result.status === 'not-found' ? 'Không tìm thấy hoạt động' : undefined}
                    description={result.status === 'not-found' ? 'Hoạt động không tồn tại hoặc đã bị xóa.' : undefined}
                />
            )}
        </div>
    );
}
