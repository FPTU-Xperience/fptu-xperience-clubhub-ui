import { ArrowUpRight, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, Plus, RefreshCw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import MediaEditorTabs from '../../../components/media/MediaEditorTabs';
import V2Modal from '../../../components/v2/common/modal/V2Modal';
import PageState from '../../../components/v2/PageState';
import MyClubCard from '../../../components/v2/my-clubs/MyClubCard';
import MyMembershipApplications from '../../../components/v2/my-clubs/MyMembershipApplications';
import {
    APPLICATION_RESULT_WINDOW_MS,
    useMyMembershipApplications,
    visibleSentApplications,
} from '../my-clubs-data';
import { usePinnedClubs } from '../pinned-clubs';
import PersonalPageHeading from '../personal-pages/PersonalPageHeading';
import { useAuth } from '../../../context/AuthContext';
import { PERMISSIONS } from '../../../auth/permissions';
import ClubRegistrationModal from './ClubRegistrationModal';
import MyClubFormationApplications from './MyClubFormationApplications';
import EmergencyNominations from '../../../components/v2/my-clubs/EmergencyNominations';
import './MyClubsPage.scss';

const applicationTabs = [
    ['applications', 'Đơn gia nhập CLB'],
    ['formation', 'Đơn thành lập CLB'],
];
const clubsPerPage = 4;

function MyClubPagination({ page, pageCount, onChange }) {
    const firstPage = page === 1;
    const lastPage = page === pageCount;
    return (
        <nav className="v2-my-clubs-pagination" aria-label="Phân trang câu lạc bộ của tôi">
            <div className="v2-my-clubs-page-arrows">
                <button type="button" aria-label="Trang đầu" title="Trang đầu" disabled={firstPage} onClick={() => onChange(1)}>
                    <ChevronsLeft size={18} aria-hidden="true" />
                </button>
                <button type="button" aria-label="Trang trước" title="Trang trước" disabled={firstPage} onClick={() => onChange(page - 1)}>
                    <ChevronLeft size={18} aria-hidden="true" />
                </button>
            </div>
            <div className="v2-my-clubs-page-dots">
                {Array.from({ length: pageCount }, (_, index) => index + 1).map((target) => (
                    <button
                        key={target}
                        type="button"
                        aria-label={`Trang ${target} / ${pageCount}`}
                        aria-current={target === page ? 'page' : undefined}
                        onClick={() => onChange(target)}
                    />
                ))}
            </div>
            <div className="v2-my-clubs-page-arrows">
                <button type="button" aria-label="Trang sau" title="Trang sau" disabled={lastPage} onClick={() => onChange(page + 1)}>
                    <ChevronRight size={18} aria-hidden="true" />
                </button>
                <button type="button" aria-label="Trang cuối" title="Trang cuối" disabled={lastPage} onClick={() => onChange(pageCount)}>
                    <ChevronsRight size={18} aria-hidden="true" />
                </button>
            </div>
        </nav>
    );
}

export default function MyClubsPage({ api, sessionKey }) {
    const { user, hasPermission, refreshClubAccess } = useAuth();
    const canRegister = hasPermission(PERMISSIONS.APPLY_FOR_CLUB);
    const { key: locationKey, search } = useLocation();
    const linkedSection = new URLSearchParams(search).get('section');
    const linkedTab = linkedSection === 'formation' ? 'formation' : 'applications';
    const [applicationTab, setApplicationTab] = useState(linkedTab);
    useEffect(() => {
        setApplicationTab(linkedTab);
        if (['applications', 'nominations', 'formation'].includes(linkedSection)) {
            const section = linkedSection === 'nominations' ? 'my-clubs-nominations' : 'my-clubs-applications';
            document.getElementById(section)?.scrollIntoView({ block: 'start' });
        }
    }, [linkedSection, linkedTab, locationKey]);
    const [registrationOpen, setRegistrationOpen] = useState(false);
    const [registrationNotice, setRegistrationNotice] = useState('');
    const [formationRevision, setFormationRevision] = useState(0);
    const [settledFormationRevision, setSettledFormationRevision] = useState(0);
    const [animateRefreshHover, setAnimateRefreshHover] = useState(false);
    const [revising, setRevising] = useState(null);
    const [clubPage, setClubPage] = useState(1);
    useEffect(() => {
        setRegistrationOpen(false);
        setRegistrationNotice('');
        setRevising(null);
        setClubPage(1);
    }, [sessionKey]);
    const { selection, pinnedClubs, togglePin } = usePinnedClubs();
    const clubPageCount = Math.ceil(selection.data.length / clubsPerPage);
    const currentClubPage = Math.min(clubPage, Math.max(1, clubPageCount));
    const clubPageStart = (currentClubPage - 1) * clubsPerPage;
    const visibleClubs = selection.data.slice(clubPageStart, clubPageStart + clubsPerPage);
    useEffect(() => {
        if (selection.status === 'populated' || selection.status === 'empty') {
            setClubPage((page) => Math.min(page, Math.max(1, clubPageCount)));
        }
    }, [clubPageCount, selection.status]);
    const applications = useMyMembershipApplications(api, sessionKey);
    const applicationsLoaded = applications.status === 'populated' || applications.status === 'empty';
    const refreshingApplications =
        applications.isRefreshing || (canRegister && settledFormationRevision !== formationRevision);
    const refreshApplications = () => {
        if (refreshingApplications) return;
        setAnimateRefreshHover(false);
        applications.retry();
        if (canRegister) setFormationRevision((value) => value + 1);
    };
    const [now, setNow] = useState(Date.now);
    useEffect(() => {
        setNow(Date.now());
    }, [applications.data]);
    useEffect(() => {
        const currentTime = Date.now();
        const deadlines = applications.data
            .filter((item) => ['APPROVED', 'REJECTED'].includes(item.status))
            .filter((item) => Date.parse(item.reviewedAtUtc) <= currentTime)
            .map((item) => Date.parse(item.reviewedAtUtc) + APPLICATION_RESULT_WINDOW_MS)
            .filter((deadline) => deadline > currentTime);
        if (!deadlines.length) return;
        const timer = setTimeout(() => setNow(Date.now()), Math.min(...deadlines) - currentTime);
        return () => clearTimeout(timer);
    }, [applications.data, now]);
    const [withdrawingId, setWithdrawingId] = useState('');
    const [withdrawError, setWithdrawError] = useState('');
    const navigate = useNavigate();
    const [acceptingId, setAcceptingId] = useState('');
    const [declineTarget, setDeclineTarget] = useState(null);
    const [declining, setDeclining] = useState(false);
    const [invitationError, setInvitationError] = useState('');
    const invitations = applications.data.filter((item) => item.canAcceptInvitation || item.canDeclineInvitation || item.status === 'DECLINED');
    const invitationRequest = useRef(0);
    const invitationLock = useRef(false);
    useEffect(() => {
        invitationRequest.current++;
        invitationLock.current = false;
        setAcceptingId('');
        setDeclineTarget(null);
        setDeclining(false);
        setInvitationError('');
        return () => {
            invitationRequest.current++;
        };
    }, [sessionKey]);
    const openInvitation = async (item) => {
        if (invitationLock.current || !item.canAcceptInvitation) return;
        invitationLock.current = true;
        const request = ++invitationRequest.current;
        setAcceptingId(item.applicationId);
        setInvitationError('');
        try {
            const club = await api.getClub(item.club.clubId);
            if (request !== invitationRequest.current) return;
            if (!club.code) throw new Error('Không tìm thấy trang CLB để xác nhận lời mời.');
            navigate(`/clubs/${encodeURIComponent(club.code)}?invitation=${encodeURIComponent(item.applicationId)}`);
        } catch (issue) {
            if (request === invitationRequest.current) setInvitationError(issue?.message || 'Không thể mở lời mời.');
        } finally {
            if (request === invitationRequest.current) {
                invitationLock.current = false;
                setAcceptingId('');
            }
        }
    };
    const declineInvitation = async () => {
        if (invitationLock.current || !declineTarget?.canDeclineInvitation) return;
        invitationLock.current = true;
        const request = ++invitationRequest.current;
        setDeclining(true);
        setInvitationError('');
        try {
            await api.declineMyClubInvitation(declineTarget.applicationId);
            if (request !== invitationRequest.current) return;
            setDeclineTarget(null);
            applications.retry();
        } catch (issue) {
            if (request !== invitationRequest.current) return;
            if (issue?.status === 409) applications.retry();
            setInvitationError(issue?.status === 409 ? 'Lời mời đã thay đổi. Hãy kiểm tra lại danh sách.' : 'Không thể từ chối lời mời lúc này. Bạn có thể thử lại.');
            if (issue?.status === 409) setDeclineTarget(null);
        } finally {
            if (request === invitationRequest.current) {
                invitationLock.current = false;
                setDeclining(false);
            }
        }
    };
    const withdraw = async (applicationId) => {
        if (
            withdrawingId ||
            !applications.data.some((item) => item.applicationId === applicationId && item.canWithdraw)
        )
            return;
        setWithdrawingId(applicationId);
        setWithdrawError('');
        try {
            await api.withdrawMyMembershipApplication(applicationId);
            applications.retry();
            selection.retry();
        } catch {
            setWithdrawError('Không thể rút đơn lúc này. Bạn có thể thử lại.');
        } finally {
            setWithdrawingId('');
        }
    };
    return (
        <div className="v2-public-content v2-personal-page v2-my-clubs-page">
            <PersonalPageHeading
                title="Câu lạc bộ của tôi"
                description="Mỗi cộng đồng, một phần trong hành trình của bạn."
                action={
                    <div className="v2-my-clubs-heading-actions">
                        {canRegister && (
                            <button type="button" className="v2-button v2-button--primary" onClick={() => {
                                setRegistrationNotice('');
                                setRevising(null); setRegistrationOpen(true);
                            }}>
                                <Plus size={16} /> Đăng ký mở CLB
                            </button>
                        )}
                        <Link className="v2-button" to="/clubs">
                            Khám phá thêm <ArrowUpRight size={16} />
                        </Link>
                    </div>
                }
            />
            {registrationNotice && <p role="status">{registrationNotice}</p>}
            <div id="my-clubs-nominations">
                <EmergencyNominations key={`emergency-${sessionKey}`} api={api} showEmpty={linkedSection === 'nominations'}
                    onAccepted={() => { selection.retry(); applications.retry(); refreshClubAccess?.(); }} />
            </div>
            {canRegister && registrationOpen && (
                <ClubRegistrationModal
                    key={`${sessionKey}:${revising?.id || 'new'}`}
                    api={api}
                    user={user}
                    application={revising}
                    onClose={() => { setRegistrationOpen(false); setRevising(null); }}
                    onCreated={() => {
                        setRegistrationOpen(false);
                        setRevising(null);
                        setFormationRevision(value => value + 1);
                        setApplicationTab('formation');
                        setRegistrationNotice('Đã gửi đơn đăng ký mở CLB. Đơn đang chờ xét duyệt.');
                    }}
                />
            )}
            <PageState
                status={selection.status}
                onRetry={selection.retry}
                title={selection.status === 'empty' ? 'Cộng đồng đầu tiên đang chờ bạn' : undefined}
                description={
                    selection.status === 'empty' ? 'Khám phá một CLB phù hợp và bắt đầu hành trình mới.' : undefined
                }
            >
                {visibleClubs.length ? (
                    <>
                        <div className="v2-my-clubs-grid">
                            {visibleClubs.map((club) => (
                                <MyClubCard
                                    key={club.clubId}
                                    club={club}
                                    pinned={pinnedClubs.some((pinned) => pinned.clubId === club.clubId)}
                                    onTogglePin={() => togglePin(club.clubId)}
                                />
                            ))}
                        </div>
                        {clubPageCount > 1 && (
                            <MyClubPagination page={currentClubPage} pageCount={clubPageCount} onChange={setClubPage} />
                        )}
                    </>
                ) : null}
            </PageState>
            <section id="my-clubs-applications" className="v2-my-applications" aria-labelledby="my-clubs-applications-title">
                <h2 id="my-clubs-applications-title">Đơn của tôi</h2>
                <div className="v2-my-applications-toolbar">
                    <MediaEditorTabs
                        id="my-clubs-tabs"
                        items={applicationTabs}
                        value={applicationTab}
                        onChange={setApplicationTab}
                        label="Loại đơn CLB"
                    />
                    <button
                        className="v2-my-applications-refresh"
                        type="button"
                        aria-label="Tải lại đơn"
                        title="Tải lại đơn"
                        aria-busy={refreshingApplications}
                        aria-disabled={refreshingApplications}
                        data-hover-spin={animateRefreshHover || undefined}
                        onPointerEnter={(event) => setAnimateRefreshHover(event.pointerType !== 'touch' && !refreshingApplications)}
                        onClick={refreshApplications}
                    >
                        <RefreshCw size={14} aria-hidden="true" />
                    </button>
                </div>
                <div
                    id="my-clubs-tabs-panel-applications"
                    className="v2-my-applications-panel"
                    role="tabpanel"
                    aria-labelledby="my-clubs-tabs-applications"
                    tabIndex={0}
                    hidden={applicationTab !== 'applications'}
                >
                    {applicationsLoaded ? (
                        <>
                            <MyMembershipApplications
                                applications={visibleSentApplications(applications.data, now)}
                                withdrawingId={withdrawingId}
                                onWithdraw={withdraw}
                            />
                            {invitations.length > 0 && (
                                <MyMembershipApplications
                                    invitations
                                    applications={invitations}
                                    acceptingId={acceptingId}
                                    invitationBusy={Boolean(acceptingId) || declining || applications.isRefreshing}
                                    onAcceptInvitation={openInvitation}
                                    onDeclineInvitation={(item) => {
                                        setInvitationError('');
                                        setDeclineTarget(item);
                                    }}
                                />
                            )}
                            {invitationError && !declineTarget && <p className="v2-my-clubs-error" role="alert">{invitationError}</p>}
                            {withdrawError && <p className="v2-my-clubs-error" role="alert">{withdrawError}</p>}
                        </>
                    ) : (
                        <PageState status={applications.status} />
                    )}
                </div>
                <div
                    id="my-clubs-tabs-panel-formation"
                    className="v2-my-applications-panel"
                    role="tabpanel"
                    aria-labelledby="my-clubs-tabs-formation"
                    tabIndex={0}
                    hidden={applicationTab !== 'formation'}
                >
                    {canRegister ? (
                        <>
                            {linkedSection === 'formation' && (
                                <button type="button" className="v2-button" onClick={() => { setRevising(null); setRegistrationOpen(true); }}>
                                    Mở hồ sơ thành lập mới
                                </button>
                            )}
                            <MyClubFormationApplications
                                key={sessionKey}
                                api={api}
                                userId={user?.id}
                                revision={formationRevision}
                                onSettled={setSettledFormationRevision}
                                onRevise={(row) => { setRevising(row); setRegistrationOpen(true); }}
                            />
                        </>
                    ) : (
                        <p role="status">Tài khoản hiện tại chưa có quyền đăng ký thành lập CLB.</p>
                    )}
                </div>
            </section>
            {declineTarget && (
                <V2Modal title="Từ chối lời mời" onClose={() => { if (!invitationLock.current) setDeclineTarget(null); }}
                    footer={<>
                        <button type="button" className="v2-button" disabled={declining} onClick={() => setDeclineTarget(null)}>Quay lại</button>
                        <button type="button" className="v2-button v2-button--primary" disabled={declining} onClick={declineInvitation}>
                            {declining ? 'Đang gửi…' : 'Xác nhận từ chối'}
                        </button>
                    </>}
                >
                    <p>Bạn muốn từ chối lời mời tham gia {declineTarget.club.name}?</p>
                    {invitationError && <p className="v2-my-clubs-error" role="alert">{invitationError}</p>}
                </V2Modal>
            )}
        </div>
    );
}
