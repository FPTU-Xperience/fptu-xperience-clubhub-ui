import { Link } from 'react-router-dom';
import { useEntityMedia } from '../../media/EntityMediaContext';
import MyApplicationsEmptyState from './MyApplicationsEmptyState';

const labels = { PENDING: 'Chờ duyệt', APPROVED: 'Đã duyệt', REJECTED: 'Từ chối', WITHDRAWN: 'Đã rút đơn', DECLINED: 'Đã từ chối' };
const clubDestinations = { APPROVED: '/my-clubs/', PENDING: '/clubs/', REJECTED: '/clubs/' };

function ApplicationLogo({ club: input }) {
    const club = useEntityMedia('club', input);
    return club.logoUrl ? <img src={club.logoUrl} alt="" /> : <span className="v2-my-application-club-code" title={club.clubCode}>{club.clubCode}</span>;
}

export default function MyMembershipApplications({
    applications,
    withdrawingId,
    onWithdraw,
    acceptingId,
    onAcceptInvitation,
    onDeclineInvitation,
    invitationBusy,
    invitations = false,
}) {
    if (!invitations && !applications.length) return <MyApplicationsEmptyState />;

    return (
        <div className="v2-my-membership-applications">
            <div className="v2-my-applications-header">
                {invitations && <h3>Lời mời tham gia CLB</h3>}
                <p>
                    {invitations
                        ? 'Xem và phản hồi lời mời từ các câu lạc bộ.'
                        : 'Đơn đang chờ duyệt và kết quả duyệt trong 7 ngày gần đây.'}
                </p>
            </div>
            {applications.length ? (
                applications.map((item) => {
                    const destination = clubDestinations[item.status];
                    const clubCode = item.club.clubCode;
                    return (
                        <div className="v2-my-application" key={item.applicationId}>
                            <div className="v2-my-club-mark" aria-hidden="true">
                                <ApplicationLogo club={item.club} />
                            </div>
                            <div>
                                <strong>
                                    {destination && clubCode ? (
                                        <Link className="v2-my-application-link" to={destination + encodeURIComponent(clubCode)}>
                                            {item.club.name}
                                        </Link>
                                    ) : item.club.name}
                                </strong>
                                {item.canAcceptInvitation ? (
                                    <p>CLB mời bạn tham gia. Hãy xem thông tin và xác nhận nội quy trước khi chấp nhận.</p>
                                ) : (
                                    item.reason && <p>{item.reason}</p>
                                )}
                            </div>
                            <span className={`v2-my-application-status is-${item.status.toLowerCase()}`}>
                                {item.canAcceptInvitation || item.canDeclineInvitation ? 'Lời mời tham gia' : labels[item.status]}
                            </span>
                            {(item.canAcceptInvitation || item.canDeclineInvitation) && (
                                <div className="v2-my-application-withdraw">
                                    {item.canAcceptInvitation && (
                                        <button className="v2-button v2-button--primary" type="button" disabled={invitationBusy || Boolean(acceptingId)} onClick={() => onAcceptInvitation(item)}>
                                            {acceptingId === item.applicationId ? 'Đang mở…' : 'Xem lời mời'}
                                        </button>
                                    )}
                                    {item.canDeclineInvitation && (
                                        <button className="v2-button" type="button" disabled={invitationBusy} onClick={() => onDeclineInvitation(item)}>
                                            Từ chối lời mời
                                        </button>
                                    )}
                                </div>
                            )}
                            {!invitations && item.status === 'PENDING' && !item.canAcceptInvitation && !item.canDeclineInvitation && (
                                <div className="v2-my-application-withdraw">
                                    <button
                                        className="v2-button"
                                        type="button"
                                        disabled={!item.canWithdraw || Boolean(withdrawingId)}
                                        onClick={() => onWithdraw(item.applicationId)}
                                    >
                                        {withdrawingId === item.applicationId ? 'Đang rút...' : 'Rút đơn'}
                                    </button>
                                </div>
                            )}
                        </div>
                    );
                })
            ) : (
                <p className="v2-muted">Bạn chưa có lời mời tham gia nào.</p>
            )}
        </div>
    );
}
