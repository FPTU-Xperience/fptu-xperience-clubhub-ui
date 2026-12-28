import { ArrowLeft } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams, useLocation, useNavigate } from 'react-router-dom';
import ClubPublicContent, { ClubRulesContent } from '../../../components/v2/club-detail/ClubPublicContent';
import V2Modal from '../../../components/v2/common/modal/V2Modal';
import PageState from '../../../components/v2/PageState';
import { useClubDetail } from '../discover-data';
import { useProfile } from '../profile-data';
import { isPendingClubInvitation } from '../../../services/club-invitations';
import ClubProfileHeader from '../../../components/v2/club-detail/ClubProfileHeader';
import ClubMediaGallery from '../../../components/v2/club-detail/ClubMediaGallery';
import { useEditorialContent } from '../../../components/v2/common/EditorialContent';
import { useEntityMedia } from '../../../components/media/EntityMediaContext';
import { isAffairsViewer } from '../affairs-access';
import ClubHeaderActions from '../../../components/v2/club-detail/ClubHeaderActions';
import PublicShareButton from '../../../components/v2/common/PublicShareButton';
import { useDiscoveryInteraction } from '../../../services/discovery-interactions';
import { useActivityFeed } from '../activity-data';
import './ClubDetailPage.scss';

const joinProfile = (viewer, profileSnapshot) => ({
    fullName: profileSnapshot?.profile?.displayName || viewer?.name || '',
    dateOfBirth: profileSnapshot?.personal?.dateOfBirth || '',
    gender: '',
    email: viewer?.email || '',
    phoneNumber: profileSnapshot?.personal?.phoneNumber || '',
    address: profileSnapshot?.personal?.address || '',
    hobbies: profileSnapshot?.profile?.interests?.join(', ') || '',
    skills: profileSnapshot?.profile?.skills?.join(', ') || '',
    reason: '',
    expectations: '',
    contributions: '',
    message: '',
    acceptedClubRules: false,
    committedToParticipate: false,
});

function ClubDetailContent({ club, api, sessionKey, affairs, exposureRef, membershipAction, editorial }) {
    const location = useLocation();
    const navigate = useNavigate();
    const hasActivityFeed = !affairs && Number(club.id) > 0;
    const activities = useActivityFeed(api, sessionKey, club.id, hasActivityFeed);

    return (
        <ClubPublicContent
            club={club}
            api={api}
            sessionKey={sessionKey}
            editorialState={editorial}
            exposureRef={exposureRef}
            selectedTab={location.hash.replace(/^#club-/, '')}
            featuredGift={new URLSearchParams(location.search).get('gift')}
            onTabChange={(tab) => navigate(
                { pathname: location.pathname, search: location.search, hash: tab === 'overview' ? '' : `#club-${tab}` },
                { preventScrollReset: true, state: location.state },
            )}
            activities={hasActivityFeed ? activities : null}
            membershipAction={membershipAction}
            showMissions={!affairs}
        />
    );
}

export default function ClubDetailPage({ api, viewer, viewerAccess, sessionKey }) {
    const location = useLocation();
    const { clubCode } = useParams();
    const result = useClubDetail(api, clubCode, viewerAccess, sessionKey);
    const profileResult = useProfile(viewer, sessionKey, api);
    const club = result.data;
    const mediaClub = useEntityMedia('club', club);
    const editorial = useEditorialContent(api, 'club', club?.id, sessionKey);
    const affairs = isAffairsViewer(viewer);
    const interaction = useDiscoveryInteraction(
        affairs ? null : api,
        'club',
        club?.id,
        club?.discoveryTags?.length > 0,
    );
    const [joinOpen, setJoinOpen] = useState(false);
    const [rulesOpen, setRulesOpen] = useState(false);
    const [form, setForm] = useState(() => joinProfile(viewer));
    const [submitting, setSubmitting] = useState(false);
    const [joinError, setJoinError] = useState('');
    const submissionRef = useRef(false);
    const [pendingScope, setPendingScope] = useState(null);
    const membershipScope = `${sessionKey}:${club?.id ?? ''}`;
    const joined = pendingScope === membershipScope;
    const [params] = useSearchParams();
    const invitationId = params.get('invitation');
    const [invitation, setInvitation] = useState(null);
    useEffect(() => {
        let active = true;
        setInvitation(null);
        if (affairs || !viewer || !club?.id) return undefined;
        api.getMyMemberships()
            .then((memberships) => {
                if (!active) return;
                const items = Array.isArray(memberships) ? memberships : memberships?.items || [];
                const pending = items.find((member) => String(member.clubId) === String(club.id) &&
                    String(member.status).toUpperCase() === 'PENDING');
                if (isPendingClubInvitation(pending)) {
                    if (String(pending.id) === invitationId) setInvitation({ id: pending.id, clubId: String(club.id) });
                } else if (pending) {
                    setPendingScope(membershipScope);
                }
            })
            .catch((issue) => {
                if (active && invitationId) setJoinError(issue?.message || 'Không thể tải lời mời.');
            });
        return () => {
            active = false;
        };
    }, [api, club?.id, invitationId, membershipScope, affairs, viewer]);
    const acceptingInvitation =
        invitation && String(invitation.id) === invitationId && invitation.clubId === String(club?.id);
    const updateForm = (event) => {
        const { name, type, checked, value } = event.target;
        setForm((current) => ({ ...current, [name]: type === 'checkbox' ? checked : value }));
    };
    const openJoin = () => {
        setForm(joinProfile(viewer, profileResult.data));
        setJoinError('');
        setJoinOpen(true);
    };
    const openRules = () => {
        setJoinOpen(false);
        setRulesOpen(true);
    };
    const closeRules = () => {
        setRulesOpen(false);
        setJoinOpen(true);
    };
    const submitJoin = async (event) => {
        event.preventDefault();
        const clubId = Number(club?.id);
        if (affairs || joined || !Number.isSafeInteger(clubId) || clubId <= 0 || submissionRef.current) return;
        if (!form.fullName || !form.dateOfBirth || !form.email || !form.phoneNumber) {
            setJoinError('Hãy cập nhật ngày sinh và số điện thoại trong Hồ sơ cá nhân trước khi gửi hồ sơ.');
            return;
        }
        submissionRef.current = true;
        setSubmitting(true);
        setJoinError('');
        try {
            await api.joinClub(clubId, {
                fullName: form.fullName.trim(),
                dateOfBirth: form.dateOfBirth,
                gender: form.gender,
                email: form.email.trim(),
                phoneNumber: form.phoneNumber.trim(),
                address: form.address.trim() || null,
                hobbies: form.hobbies.trim() || null,
                skills: form.skills.trim() || null,
                reason: form.reason.trim(),
                expectations: form.expectations.trim() || null,
                contributions: form.contributions.trim() || null,
                additionalInfo: null,
                acceptedClubRules: form.acceptedClubRules,
                committedToParticipate: form.committedToParticipate,
                message: form.message.trim() || null,
                ...(acceptingInvitation ? { invitationId: Number(invitation.id) } : {}),
            });
            setPendingScope(membershipScope);
            setJoinOpen(false);
        } catch (error) {
            if (error?.code === 'CLUB_APPLICATION_PENDING') {
                setPendingScope(membershipScope);
                setJoinOpen(false);
            } else {
                setJoinError(error?.message || 'Không thể gửi hồ sơ lúc này. Vui lòng thử lại.');
            }
        } finally {
            submissionRef.current = false;
            setSubmitting(false);
        }
    };
    return (
        <div className="v2-public-content v2-club-detail-page">
            <Link to={`/clubs${location.search}`} className="v2-back">
                <ArrowLeft size={16} /> Tất cả câu lạc bộ
            </Link>
            <PageState status={result.status} onRetry={result.retry}>
                {club && (
                    <ClubMediaGallery club={club} cover={mediaClub?.coverImageUrl} logo={mediaClub?.logoUrl} editorial={editorial} api={api}>
                        <ClubProfileHeader club={club}>
                            <ClubHeaderActions
                                club={club}
                                clubCode={clubCode}
                                viewer={viewer}
                                joined={joined}
                                acceptingInvitation={acceptingInvitation}
                                onJoin={openJoin}
                            />
                            <PublicShareButton kind="club" id={club.id} />
                        </ClubProfileHeader>
                        <ClubDetailContent
                            key={membershipScope}
                            club={club}
                            api={api}
                            sessionKey={sessionKey}
                            editorial={editorial}
                            affairs={affairs}
                            exposureRef={interaction.ref}
                            membershipAction={!affairs && (
                                <ClubHeaderActions
                                    club={club}
                                    clubCode={clubCode}
                                    viewer={viewer}
                                    joined={joined}
                                    acceptingInvitation={acceptingInvitation}
                                    onJoin={openJoin}
                                />
                            )}
                        />
                    </ClubMediaGallery>
                )}
            </PageState>
            {joinOpen && (
                <V2Modal
                    title={`${acceptingInvitation ? 'Chấp nhận lời mời từ' : 'Gia nhập'} ${club.name}`}
                    onClose={() => !submitting && setJoinOpen(false)}
                    wide
                >
                    <form className="v2-club-join-form" onSubmit={submitJoin}>
                        <p>Hồ sơ sẽ được gửi đến ban chủ nhiệm CLB để xem xét.</p>
                        <p className="v2-club-join-profile">
                            <span>Thông tin hồ sơ đã được tự điền.</span>
                            <Link to="/profile">Chỉnh sửa hồ sơ</Link>
                        </p>
                        <div className="v2-club-join-form-grid">
                            <label>
                                Họ và tên
                                <input value={form.fullName} readOnly maxLength="200" />
                            </label>
                            <label>
                                Ngày sinh
                                <input value={form.dateOfBirth} readOnly type="date" />
                            </label>
                            <label>
                                Email
                                <input value={form.email} readOnly type="email" maxLength="255" />
                            </label>
                            <label>
                                Số điện thoại
                                <input
                                    value={form.phoneNumber}
                                    readOnly
                                    inputMode="tel"
                                    placeholder="Cập nhật trong Hồ sơ cá nhân"
                                />
                            </label>
                            <label>
                                <span className="v2-club-join-field-label">
                                    Địa chỉ <small>(không bắt buộc)</small>
                                </span>
                                <input value={form.address} readOnly maxLength="500" />
                            </label>
                            <label>
                                <span className="v2-club-join-field-label">
                                    Giới tính <small aria-hidden="true">&nbsp;</small>
                                </span>
                                <select name="gender" value={form.gender} onChange={updateForm} required>
                                    <option value="">Chọn giới tính</option>
                                    <option value="MALE">Nam</option>
                                    <option value="FEMALE">Nữ</option>
                                    <option value="OTHER">Khác</option>
                                </select>
                            </label>
                        </div>
                        <label>
                            Lý do bạn muốn tham gia
                            <textarea
                                name="reason"
                                value={form.reason}
                                onChange={updateForm}
                                maxLength="1000"
                                rows="4"
                                required
                            />
                        </label>
                        <div className="v2-club-join-form-grid">
                            <label>
                                <span className="v2-club-join-field-label">
                                    Sở thích <small>(lấy từ hồ sơ)</small>
                                </span>
                                <textarea value={form.hobbies} readOnly maxLength="1000" rows="3" />
                            </label>
                            <label>
                                <span className="v2-club-join-field-label">
                                    Kỹ năng <small>(lấy từ hồ sơ)</small>
                                </span>
                                <textarea value={form.skills} readOnly maxLength="1000" rows="3" />
                            </label>
                            <label>
                                <span className="v2-club-join-field-label">
                                    Kỳ vọng <small>(không bắt buộc)</small>
                                </span>
                                <textarea
                                    name="expectations"
                                    value={form.expectations}
                                    onChange={updateForm}
                                    maxLength="1000"
                                    rows="3"
                                />
                            </label>
                            <label>
                                <span className="v2-club-join-field-label">
                                    Đóng góp mong muốn <small>(không bắt buộc)</small>
                                </span>
                                <textarea
                                    name="contributions"
                                    value={form.contributions}
                                    onChange={updateForm}
                                    maxLength="1000"
                                    rows="3"
                                />
                            </label>
                        </div>
                        <label>
                            <span className="v2-club-join-field-label">
                                Lời nhắn cho CLB <small>(không bắt buộc)</small>
                            </span>
                            <textarea
                                name="message"
                                value={form.message}
                                onChange={updateForm}
                                maxLength="1000"
                                rows="3"
                            />
                        </label>
                        <div className="v2-club-join-check">
                            <input
                                id="accepted-club-rules"
                                name="acceptedClubRules"
                                checked={form.acceptedClubRules}
                                onChange={updateForm}
                                type="checkbox"
                                required
                            />
                            <label htmlFor="accepted-club-rules">
                                Tôi đã đọc và đồng ý với{' '}
                                <button type="button" className="v2-club-rules-link" onClick={openRules}>
                                    Quy định câu lạc bộ
                                </button>
                                .
                            </label>
                        </div>
                        <label className="v2-club-join-check">
                            <input
                                name="committedToParticipate"
                                checked={form.committedToParticipate}
                                onChange={updateForm}
                                type="checkbox"
                                required
                            />{' '}
                            Tôi cam kết tham gia nghiêm túc khi hồ sơ được duyệt.
                        </label>
                        {joinError && (
                            <p className="v2-club-join-error" role="alert">
                                {joinError}
                            </p>
                        )}
                        <footer>
                            <button
                                className="v2-button"
                                type="button"
                                onClick={() => setJoinOpen(false)}
                                disabled={submitting}
                            >
                                Hủy
                            </button>
                            <button className="v2-button v2-button--primary" disabled={submitting}>
                                {submitting ? 'Đang gửi…' : acceptingInvitation ? 'Chấp nhận lời mời' : 'Gửi hồ sơ'}
                            </button>
                        </footer>
                    </form>
                </V2Modal>
            )}
            {rulesOpen && (
                <V2Modal title={`Quy định tham gia ${club?.name || 'câu lạc bộ'}`} onClose={closeRules}>
                    <article className="v2-club-rules">
                        <ClubRulesContent rules={club?.rules} />
                        <h3>Cam kết chung khi đăng ký</h3>
                        <ol>
                            <li>Thông tin trong hồ sơ chính xác và thuộc về chính người nộp.</li>
                            <li>Chủ động phản hồi và thực hiện cam kết tham gia khi được CLB chấp nhận.</li>
                        </ol>
                        <footer>
                            <button className="v2-button v2-button--primary" type="button" onClick={closeRules}>
                                Đã hiểu
                            </button>
                        </footer>
                    </article>
                </V2Modal>
            )}
        </div>
    );
}
