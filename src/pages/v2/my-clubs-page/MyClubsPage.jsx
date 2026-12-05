import { ArrowUpRight, Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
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

export default function MyClubsPage({ api, sessionKey }) {
    const { user, hasPermission, refreshClubAccess } = useAuth();
    const canRegister = hasPermission(PERMISSIONS.APPLY_FOR_CLUB);
    const [params] = useSearchParams();
    const linkedSection = params.get('section');
    useEffect(() => {
        if (['applications', 'nominations', 'formation'].includes(linkedSection))
            document.getElementById(`my-clubs-${linkedSection}`)?.scrollIntoView({ block: 'start' });
    }, [linkedSection]);
    const [registrationOpen, setRegistrationOpen] = useState(false);
    const [registrationNotice, setRegistrationNotice] = useState('');
    const [formationRevision, setFormationRevision] = useState(0);
    const [revising, setRevising] = useState(null);
    useEffect(() => {
        setRegistrationOpen(false);
        setRegistrationNotice('');
        setRevising(null);
    }, [sessionKey]);
    const { selection, pinnedClubs, togglePin } = usePinnedClubs();
    const applications = useMyMembershipApplications(api, sessionKey);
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
    const [invitationError, setInvitationError] = useState('');
    const invitationRequest = useRef(0);
    const invitationLock = useRef(false);
    useEffect(() => {
        invitationRequest.current++;
        invitationLock.current = false;
        setAcceptingId('');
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
                        setRegistrationNotice('Đã gửi đơn đăng ký mở CLB. Đơn đang chờ xét duyệt.');
                    }}
                />
            )}
            <div id="my-clubs-formation">
                {canRegister && linkedSection === 'formation' && (
                    <button type="button" className="v2-button" onClick={() => { setRevising(null); setRegistrationOpen(true); }}>
                        Mở hồ sơ thành lập mới
                    </button>
                )}
                {!canRegister && linkedSection === 'formation' && <p role="status">Tài khoản hiện tại chưa có quyền đăng ký thành lập CLB.</p>}
                {canRegister && <MyClubFormationApplications key={sessionKey} api={api} userId={user?.id} revision={formationRevision} onRevise={row => { setRevising(row); setRegistrationOpen(true); }} />}
            </div>
            <PageState
                status={selection.status}
                onRetry={selection.retry}
                title={selection.status === 'empty' ? 'Cộng đồng đầu tiên đang chờ bạn' : undefined}
                description={
                    selection.status === 'empty' ? 'Khám phá một CLB phù hợp và bắt đầu hành trình mới.' : undefined
                }
            >
                {selection.data.length ? (
                    <div className="v2-my-clubs-grid">
                        {selection.data.map((club) => (
                            <MyClubCard
                                key={club.clubId}
                                club={club}
                                pinned={pinnedClubs.some((pinned) => pinned.clubId === club.clubId)}
                                onTogglePin={() => togglePin(club.clubId)}
                            />
                        ))}
                    </div>
                ) : null}
            </PageState>
            <div id="my-clubs-applications"><PageState
                status={applications.status}
                onRetry={applications.retry}
                title="Đơn tham gia của tôi"
                description={applications.status === 'empty' ? 'Bạn chưa có đơn tham gia nào.' : undefined}
            >
                <MyMembershipApplications
                    applications={visibleSentApplications(applications.data, now)}
                    withdrawingId={withdrawingId}
                    onWithdraw={withdraw}
                    acceptingId={acceptingId}
                    onAcceptInvitation={openInvitation}
                />
                {applications.data.some((item) => item.canAcceptInvitation) && (
                    <MyMembershipApplications
                        invitations
                        applications={applications.data.filter((item) => item.canAcceptInvitation)}
                        acceptingId={acceptingId}
                        onAcceptInvitation={openInvitation}
                    />
                )}
                {invitationError && (
                    <p className="v2-my-clubs-error" role="alert">
                        {invitationError}
                    </p>
                )}
                {withdrawError && (
                    <p className="v2-my-clubs-error" role="alert">
                        {withdrawError}
                    </p>
                )}
            </PageState></div>
        </div>
    );
}
