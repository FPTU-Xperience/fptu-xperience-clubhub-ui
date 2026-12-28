import PersonProfileLink from '../../../../../components/v2/PersonProfileLink';
import DetailTabBar from '../../../../../components/v2/common/DetailTabBar';
import { useListQuery } from '../../../use-list-query';
import { useWorkspaceSemester } from '../../WorkspaceSemesterContext';
import ClubDisbandRequest from '../../ClubDisbandRequest';
import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../../../../../context/AuthContext';
import V2Modal from '../../../../../components/v2/common/modal/V2Modal';
import CountBadge from '../../../../../components/v2/common/CountBadge';
import { formatAttendanceStatus } from '../../../../../locales/vi';
import WorkspaceTabLayout from '../WorkspaceTabLayout';
import InviteMemberModal from './InviteMemberModal';
import { mapMemberProfileDetail, projectOwnMemberProfile, useProfile } from '../../../profile-data';
import ClubRolesInfo from './ClubRolesInfo';
import ClubGovernance from './governance/ClubGovernance';
import ClubRolloverHistory from '../../../../../components/v2/my-clubs/ClubRolloverHistory';
import { CLUB_MEMBER_ROLES, clubMemberRoleLabel as roleLabel } from './club-member-roles';
import './MemberManagement.scss';

const dateLabel = (value) => (value ? new Date(value).toLocaleDateString('vi-VN') : '—');
const statusLabel = { Approved: 'Đã duyệt', Pending: 'Chờ duyệt', Rejected: 'Đã từ chối' };
const rows = (value) => (Array.isArray(value) ? value : value?.items || []);

export default function MemberManagement({ clubId, dashboard, readOnly = false, recruitmentOnly = false, canSetRecruitment = false, canRequestDisband = false }) {
    const [list, setList] = useListQuery({ tab: 'members', search: '', role: 'All', page: 1 });
    const { search, role, page } = list;
    const tab = readOnly && list.tab === 'applications'
        ? 'members'
        : recruitmentOnly && list.tab === 'members' ? 'applications' : list.tab;
    const setTab = (value) => setList('tab', value);
    const setSearch = (value) => setList('search', value);
    const setRole = (value) => setList('role', value);
    const setPage = (value) => setList('page', value);
    const { api, user } = useAuth();
    const { semester } = useWorkspaceSemester();
    useEffect(() => {
        setDialog(null);
        setInviteOpen(false);
        setError('');
    }, [semester?.id]);
    const ownProfile = useProfile(user, String(user?.id || ''), api);
    const [version, setVersion] = useState(0);
    const [members, setMembers] = useState(null);
    const [applications, setApplications] = useState(null);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState('');
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const [confirmedRecruiting, setConfirmedRecruiting] = useState(null);
    const [recruitmentToast, setRecruitmentToast] = useState(null);
    const [busy, setBusy] = useState(false);
    const [dialog, setDialog] = useState(null);
    const [inviteOpen, setInviteOpen] = useState(false);
    const [note, setNote] = useState('');
    const alive = useRef(true);
    const lock = useRef(false);
    const recruitmentLock = useRef(false);
    const detailVersion = useRef(0);
    useEffect(() => {
        alive.current = true;
        return () => {
            alive.current = false;
            detailVersion.current++;
        };
    }, []);
    useEffect(() => {
        if (!recruitmentToast || recruitmentToast.status === 'pending') return;
        const timer = setTimeout(() => setRecruitmentToast(null), 4000);
        return () => clearTimeout(timer);
    }, [recruitmentToast]);
    useEffect(() => {
        let active = true;
        setLoading(true);
        setLoadError('');
        const timer = setTimeout(
            async () => {
                const results = await Promise.allSettled([
                    recruitmentOnly
                        ? Promise.resolve(null)
                        : api.getClubMembers(clubId, {
                              search,
                              role,
                              status: 'Approved',
                              page,
                              pageSize: 10,
                              sortBy: 'name',
                              sortDirection: 'asc',
                          }),
                    readOnly ? Promise.resolve(null) : api.getClubMemberships(clubId),
                ]);
                if (!active) return;
                setMembers(results[0].status === 'fulfilled' ? results[0].value : null);
                setApplications(results[1].status === 'fulfilled' ? rows(results[1].value) : null);
                setLoadError(
                    results
                        .filter((result) => result.status === 'rejected')
                        .map((result) => result.reason?.message || 'Không thể tải dữ liệu thành viên.')
                        .join(' '),
                );
                setLoading(false);
            },
            search ? 250 : 0,
        );
        return () => {
            active = false;
            clearTimeout(timer);
        };
    }, [api, clubId, search, role, page, version, recruitmentOnly, readOnly]);

    const refresh = () => {
        setPage(1);
        setVersion((value) => value + 1);
        dashboard.retry();
    };
    const closeDialog = () => {
        if (lock.current) return;
        detailVersion.current++;
        setDialog(null);
        setError('');
    };
    const openDialog = (kind, member, extra = {}) => {
        if (readOnly || lock.current) return;
        setError('');
        setNotice('');
        setNote('');
        setDialog({ kind, member, ...extra });
    };
    const openDetail = async (member, historyPage = 1) => {
        if (lock.current) return;
        const request = ++detailVersion.current;
        setError('');
        setDialog({ kind: 'detail', member, loading: true });
        try {
            const detail = await api.getClubMember(clubId, member.id, { historyPage, historyPageSize: 10 });
            if (alive.current && request === detailVersion.current)
                setDialog({
                    kind: 'detail',
                    member: projectOwnMemberProfile(mapMemberProfileDetail(detail), user, ownProfile.data),
                    detail,
                });
        } catch (issue) {
            if (alive.current && request === detailVersion.current) {
                setDialog(null);
                setError(issue?.message || 'Không thể tải hồ sơ thành viên.');
            }
        }
    };
    const mutate = async (operation, message, onSuccess = refresh) => {
        if (readOnly || lock.current) return;
        lock.current = true;
        setBusy(true);
        setError('');
        setNotice('');
        try {
            await operation();
            if (!alive.current) return;
            setDialog(null);
            setNotice(message);
            onSuccess();
        } catch (issue) {
            if (alive.current) setError(issue?.message || 'Không thể lưu thay đổi. Vui lòng thử lại.');
        } finally {
            lock.current = false;
            if (alive.current) setBusy(false);
        }
    };
    const submit = (event) => {
        event.preventDefault();
        if (readOnly) return;
        const member = dialog.member;
        if (dialog.kind === 'delete') {
            mutate(() => api.deleteClubMember(clubId, member.id), 'Đã xóa thành viên khỏi CLB.');
        } else if (dialog.kind === 'approve' || dialog.kind === 'reject') {
            mutate(
                () =>
                    dialog.kind === 'approve'
                        ? api.approveClubMembership(member.id, note.trim())
                        : api.rejectClubMembership(member.id, note.trim()),
                dialog.kind === 'approve' ? 'Đã duyệt đơn tham gia.' : 'Đã từ chối đơn tham gia.',
            );
        }
    };
    const isRecruiting = confirmedRecruiting ?? dashboard.data?.isRecruiting;
    const updatingRecruitment = recruitmentToast?.status === 'pending';
    const displayedRecruiting = updatingRecruitment ? recruitmentToast.target : isRecruiting;
    const toggleRecruitment = async () => {
        if (!canSetRecruitment || readOnly || recruitmentLock.current || lock.current || typeof isRecruiting !== 'boolean') return;
        const target = !isRecruiting;
        recruitmentLock.current = true;
        setRecruitmentToast({ status: 'pending', target, message: 'Đang thay đổi trạng thái tuyển thành viên…' });
        try {
            const saved = await api.setClubRecruiting(clubId, target);
            if (!alive.current) return;
            if (String(saved?.id) !== String(clubId) || saved.isRecruiting !== target)
                throw new Error('Máy chủ chưa xác nhận trạng thái tuyển thành viên.');
            setConfirmedRecruiting(saved.isRecruiting);
            setRecruitmentToast({ status: 'success', message: target ? 'Đã bật tuyển thành viên.' : 'Đã tắt tuyển thành viên.' });
        } catch (issue) {
            if (alive.current) setRecruitmentToast({ status: 'error', message: issue?.message || 'Không thể thay đổi trạng thái tuyển thành viên.' });
        } finally {
            recruitmentLock.current = false;
        }
    };
    const pending = applications?.filter((member) => String(member.status).toUpperCase() === 'PENDING');
    const memberRows = rows(members).map((member) => projectOwnMemberProfile(member, user, ownProfile.data));
    const titles = {
        detail: 'Chi tiết thành viên',
        delete: 'Xóa thành viên',
        approve: 'Duyệt đơn tham gia',
        reject: 'Từ chối đơn tham gia',
    };

    return (
        <WorkspaceTabLayout
            title="Thành viên CLB"
            description={
                readOnly
                    ? 'Xem thành viên và hồ sơ tham gia CLB. Chế độ chỉ xem.'
                    : 'Quản lý thành viên và xử lý đơn tham gia ngay trong không gian CLB.'
            }
            action={
                <div className="v2-member-header-actions">
                    <ClubRolesInfo disabled={busy} />
                    {!readOnly && (
                        <button
                            type="button"
                            className="v2-button v2-button--primary"
                            disabled={busy}
                            onClick={() => setInviteOpen(true)}
                        >
                            + Thêm thành viên
                        </button>
                    )}
                </div>
            }
        >
            {() => (
                <div className="v2-member-management">
                    {canSetRecruitment && !readOnly && (
                        <div className="v2-member-recruitment">
                            <strong>Tuyển thành viên</strong>
                            {typeof isRecruiting === 'boolean' ? (
                                <button type="button" role="switch" aria-label="Tuyển thành viên"
                                    aria-checked={displayedRecruiting} aria-busy={updatingRecruitment}
                                    aria-disabled={busy || updatingRecruitment} className="v2-recruitment-toggle" onClick={toggleRecruitment}>
                                    <span className="v2-recruitment-toggle-track" aria-hidden="true" />
                                    <span aria-hidden="true">{displayedRecruiting ? 'Đang tuyển' : 'Đã tắt'}</span>
                                </button>
                            ) : dashboard.status === 'loading' ? <span role="status">Đang tải trạng thái…</span> : (
                                <span>Không tải được trạng thái. <button type="button" className="v2-button" onClick={dashboard.retry}>Thử lại</button></span>
                            )}
                        </div>
                    )}
                    <div className="v2-recruitment-toast" role="status" aria-atomic="true">
                        {recruitmentToast && <span data-status={recruitmentToast.status}>{recruitmentToast.message}</span>}
                    </div>
                    {!readOnly && inviteOpen && (
                        <InviteMemberModal
                            api={api}
                            clubId={clubId}
                            onClose={() => setInviteOpen(false)}
                            onInvited={(student) => {
                                setInviteOpen(false);
                                setNotice(`Đã gửi lời mời cho ${student.fullName}. Chờ sinh viên chấp nhận.`);
                                refresh();
                            }}
                        />
                    )}
                    <DetailTabBar className="v2-workspace-view-tabs v2-member-switch" role="group" aria-label="Quản lý cộng đồng">
                        {!recruitmentOnly && (
                            <button
                                type="button"
                                aria-pressed={tab === 'members'}
                                onClick={() => setTab('members')}
                            >
                                Quản lý thành viên
                            </button>
                        )}
                        {
                            <button
                                type="button"
                                aria-pressed={tab === 'governance'}
                                onClick={() => setTab('governance')}
                            >
                                Ban quản lý
                            </button>
                        }
                        {!readOnly && <button
                            type="button"
                            aria-pressed={tab === 'applications'}
                            onClick={() => setTab('applications')}
                        >
                            Quản lý đơn <CountBadge count={pending?.length} label="đơn chờ duyệt" />
                        </button>}
                    </DetailTabBar>
                    {tab === 'governance' && (
                        <>
                            <ClubGovernance
                                key={`${user?.id}:${clubId}:${semester?.id}`}
                                clubId={clubId}
                                readOnly={readOnly}
                                onChanged={refresh}
                            />
                            <ClubRolloverHistory key={`rollover-${user?.id}-${clubId}`} api={api} clubId={clubId} />
                            {canRequestDisband && <ClubDisbandRequest api={api} clubId={clubId} />}
                        </>
                    )}
                    {notice && (
                        <p className="v2-member-notice" role="status">
                            {notice}
                        </p>
                    )}
                    {error && !dialog && (
                        <p className="v2-member-error" role="alert">
                            {error}
                        </p>
                    )}
                    {loadError && (
                        <p className="v2-member-error" role="alert">
                            {loadError}{' '}
                            <button
                                type="button"
                                className="v2-button"
                                disabled={busy}
                                onClick={() => setVersion((value) => value + 1)}
                            >
                                Thử lại
                            </button>
                        </p>
                    )}
                    {tab === 'members' && (
                        <>
                            <div className="v2-member-filters">
                                <input
                                    aria-label="Tìm thành viên"
                                    placeholder="Tìm tên, email hoặc số điện thoại…"
                                    value={search}
                                    disabled={busy}
                                    onChange={(event) => {
                                        setSearch(event.target.value);
                                        setPage(1);
                                    }}
                                />
                                <select
                                    aria-label="Lọc vai trò"
                                    value={role}
                                    disabled={busy}
                                    onChange={(event) => {
                                        setRole(event.target.value);
                                        setPage(1);
                                    }}
                                >
                                    <option value="All">Tất cả vai trò</option>
                                    {CLUB_MEMBER_ROLES.filter((item) => item.id !== 'CLUB_OWNER').map((item) => (
                                        <option key={item.id} value={item.id} disabled={!item.supported}>
                                            {item.label}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            {loading ? (
                                <p role="status">Đang tải thành viên…</p>
                            ) : (
                                members && (
                                    <>
                                        <div className="v2-member-table-wrap">
                                            <table className="v2-member-table">
                                                <thead>
                                                    <tr>
                                                        <th>Thành viên</th>
                                                        <th>Vai trò</th>
                                                        <th>Ngày tham gia</th>
                                                        <th>Tham gia hoạt động</th>
                                                        <th>Thao tác</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {memberRows.map((member) => (
                                                        <tr key={member.id}>
                                                            <td>
                                                                <strong>
                                                                    <PersonProfileLink userId={member.userId} clubId={clubId} memberId={member.id}>
                                                                        {member.fullName}
                                                                    </PersonProfileLink>
                                                                </strong>
                                                                <small>{member.email}</small>
                                                                <small>{member.phoneNumber}</small>
                                                            </td>
                                                            <td>
                                                                <span className="v2-member-role-label">
                                                                    {roleLabel(member.role)}
                                                                </span>
                                                            </td>
                                                            <td>{dateLabel(member.joinedAtUtc)}</td>
                                                            <td>
                                                                {member.participation?.attendedActivities ?? 0}/
                                                                {member.participation?.eligibleActivities ?? 0}
                                                            </td>
                                                            <td>
                                                                <div className="v2-member-actions">
                                                                    <button
                                                                        type="button"
                                                                        className="v2-button"
                                                                        disabled={busy}
                                                                        onClick={() => openDetail(member)}
                                                                    >
                                                                        Chi tiết
                                                                    </button>
                                                                    {!readOnly && member.role !== 'CLUB_OWNER' && (
                                                                        <button
                                                                            type="button"
                                                                            className="v2-button"
                                                                            disabled={busy}
                                                                            onClick={() => openDialog('delete', member)}
                                                                        >
                                                                            Xóa
                                                                        </button>
                                                                    )}
                                                                </div>
                                                            </td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                        {!memberRows.length && <p>Không tìm thấy thành viên.</p>}
                                        <div className="v2-member-pagination">
                                            <span>
                                                {members.totalItems ?? memberRows.length} thành viên · Trang {page}/
                                                {Math.max(1, members.totalPages || 1)}
                                            </span>
                                            <button
                                                type="button"
                                                className="v2-button"
                                                disabled={busy || page <= 1}
                                                onClick={() => setPage((value) => value - 1)}
                                            >
                                                Trước
                                            </button>
                                            <button
                                                type="button"
                                                className="v2-button"
                                                disabled={busy || page >= (members.totalPages || 1)}
                                                onClick={() => setPage((value) => value + 1)}
                                            >
                                                Sau
                                            </button>
                                        </div>
                                    </>
                                )
                            )}
                        </>
                    )}
                    {tab === 'applications' &&
                        (loading ? (
                            <p role="status">Đang tải đơn tham gia…</p>
                        ) : (
                            applications && (
                                <section>
                                    <h2>Đơn tham gia chờ duyệt ({pending.length})</h2>
                                    {!pending.length && <p>Không có đơn đang chờ duyệt.</p>}
                                    {pending.map((member) => (
                                        <article className="v2-member-application" key={member.id}>
                                            <div>
                                                <strong>
                                                    <PersonProfileLink userId={member.userId} clubId={clubId} memberId={member.id}>
                                                        {member.fullName}
                                                    </PersonProfileLink>
                                                </strong>
                                                <small>
                                                    {member.email} · {dateLabel(member.requestedAtUtc)}
                                                </small>
                                                <p>{member.reason || member.requestMessage || 'Chưa có lời nhắn.'}</p>
                                            </div>
                                            <div className="v2-member-actions">
                                                <button
                                                    type="button"
                                                    className="v2-button"
                                                    disabled={busy}
                                                    onClick={() => openDetail(member)}
                                                >
                                                    Xem đơn
                                                </button>
                                                {!readOnly && (
                                                    <>
                                                        <button
                                                            type="button"
                                                            className="v2-button v2-button--primary"
                                                            disabled={
                                                                busy ||
                                                                !member.acceptedClubRules ||
                                                                !member.committedToParticipate
                                                            }
                                                            onClick={() => openDialog('approve', member)}
                                                        >
                                                            Duyệt
                                                        </button>
                                                        <button
                                                            type="button"
                                                            className="v2-button"
                                                            disabled={busy}
                                                            onClick={() => openDialog('reject', member)}
                                                        >
                                                            Từ chối
                                                        </button>
                                                    </>
                                                )}
                                            </div>
                                            {(!member.acceptedClubRules || !member.committedToParticipate) && (
                                                <p>Chờ người đăng ký xác nhận nội quy và cam kết tham gia.</p>
                                            )}
                                        </article>
                                    ))}
                                </section>
                            )
                        ))}
                    {dialog && (!readOnly || dialog.kind === 'detail') && (
                        <div className="v2-member-dialog">
                            <V2Modal title={titles[dialog.kind]} onClose={closeDialog} wide={dialog.kind === 'detail'}>
                                {dialog.kind === 'detail' ? (
                                    dialog.loading ? (
                                        <p role="status">Đang tải hồ sơ…</p>
                                    ) : (
                                        <>
                                            <h3>{dialog.member.fullName}</h3>
                                            <p>
                                                {dialog.member.profileSource === 'user-profile'
                                                    ? 'Thông tin hiện tại từ hồ sơ tài khoản. Câu trả lời đăng ký được giữ riêng bên dưới.'
                                                    : dialog.member.profileSource === 'local-self'
                                                    ? 'Hồ sơ cá nhân của bạn dùng cùng dữ liệu tạm với trang profile trên thiết bị này.'
                                                    : 'Thông tin được lưu tại thời điểm đăng ký CLB; chưa đồng bộ với hồ sơ cá nhân hiện tại.'}
                                            </p>
                                            {[
                                                {
                                                    title:
                                                        ['user-profile', 'local-self'].includes(dialog.member.profileSource)
                                                            ? 'Hồ sơ cá nhân'
                                                            : 'Thông tin tại thời điểm đăng ký',
                                                    fields: [
                                                        ['Email', dialog.member.email],
                                                        ['Điện thoại', dialog.member.phoneNumber],
                                                        ['Địa chỉ', dialog.member.address],
                                                        ['Sở thích', dialog.member.hobbies],
                                                        ['Kỹ năng', dialog.member.skills],
                                                        ...(['user-profile', 'local-self'].includes(dialog.member.profileSource)
                                                            ? [['Giới thiệu', dialog.member.profileAbout]]
                                                            : []),
                                                    ],
                                                },
                                                {
                                                    title: 'Thông tin thành viên CLB',
                                                    fields: [
                                                        ['Vai trò', roleLabel(dialog.member.role)],
                                                        [
                                                            'Trạng thái',
                                                            statusLabel[dialog.member.status] || dialog.member.status,
                                                        ],
                                                    ],
                                                },
                                                {
                                                    title: 'Nội dung đơn tham gia',
                                                    fields: [
                                                        [
                                                            'Lý do tham gia',
                                                            dialog.member.reason || dialog.member.requestMessage,
                                                        ],
                                                        ['Kỳ vọng', dialog.member.expectations],
                                                        ['Đóng góp', dialog.member.contributions],
                                                    ],
                                                },
                                            ].map((section) => (
                                                <section key={section.title}>
                                                    <h3>{section.title}</h3>
                                                    <dl className="v2-member-detail">
                                                        {section.fields.map(([label, value]) => (
                                                            <div key={label}>
                                                                <dt>{label}</dt>
                                                                <dd>{value || '—'}</dd>
                                                            </div>
                                                        ))}
                                                    </dl>
                                                </section>
                                            ))}
                                            {dialog.detail.applicationSnapshot && <details>
                                                <summary>Câu trả lời tại thời điểm đăng ký</summary>
                                                <dl className="v2-member-detail">{Object.entries({ fullName: 'Tên đăng ký', reason: 'Lý do tham gia', goals: 'Mục tiêu', expectations: 'Kỳ vọng', contributions: 'Đóng góp dự kiến' }).map(([field, label]) => <div key={field}><dt>{label}</dt><dd>{dialog.detail.applicationSnapshot[field] || '—'}</dd></div>)}</dl>
                                            </details>}
                                            <h3>Lịch sử hoạt động</h3>
                                            {dialog.detail.activityHistory?.length ? (
                                                <ul className="v2-member-history">
                                                    {dialog.detail.activityHistory.map((activity) => (
                                                        <li key={activity.activityId}>
                                                            <div>
                                                                <strong>{activity.title}</strong>
                                                                <small>{dateLabel(activity.startTimeUtc)}</small>
                                                            </div>
                                                            <span>
                                                                {formatAttendanceStatus(activity.attendanceStatus)}
                                                            </span>
                                                        </li>
                                                    ))}
                                                </ul>
                                            ) : (
                                                <p>Chưa có lịch sử hoạt động.</p>
                                            )}
                                            {dialog.detail.historyTotalPages > 1 && (
                                                <div className="v2-member-actions">
                                                    <button
                                                        type="button"
                                                        className="v2-button"
                                                        disabled={dialog.detail.historyPage <= 1}
                                                        onClick={() =>
                                                            openDetail(dialog.member, dialog.detail.historyPage - 1)
                                                        }
                                                    >
                                                        Trước
                                                    </button>
                                                    <span>
                                                        Trang {dialog.detail.historyPage}/
                                                        {dialog.detail.historyTotalPages}
                                                    </span>
                                                    <button
                                                        type="button"
                                                        className="v2-button"
                                                        disabled={
                                                            dialog.detail.historyPage >= dialog.detail.historyTotalPages
                                                        }
                                                        onClick={() =>
                                                            openDetail(dialog.member, dialog.detail.historyPage + 1)
                                                        }
                                                    >
                                                        Sau
                                                    </button>
                                                </div>
                                            )}
                                            <footer className="v2-member-actions">
                                                <button type="button" className="v2-button" onClick={closeDialog}>
                                                    Đóng
                                                </button>
                                            </footer>
                                        </>
                                    )
                                ) : (
                                    <form className="v2-member-form" onSubmit={submit} aria-busy={busy}>
                                        <p>{dialog.member.fullName}</p>
                                        {dialog.kind === 'approve' || dialog.kind === 'reject' ? (
                                            <label>
                                                Ghi chú duyệt đơn
                                                <textarea
                                                    value={note}
                                                    maxLength={1000}
                                                    rows={4}
                                                    disabled={busy}
                                                    onChange={(event) => setNote(event.target.value)}
                                                />
                                            </label>
                                        ) : (
                                            <p>Xóa thành viên khỏi CLB? Lịch sử điểm danh được giữ lại.</p>
                                        )}
                                        {error && (
                                            <p className="v2-member-error" role="alert">
                                                {error}
                                            </p>
                                        )}
                                        <footer className="v2-member-actions">
                                            <button
                                                type="button"
                                                className="v2-button"
                                                disabled={busy}
                                                onClick={closeDialog}
                                            >
                                                Hủy
                                            </button>
                                            <button
                                                type="submit"
                                                className="v2-button v2-button--primary"
                                                disabled={busy}
                                            >
                                                {busy ? 'Đang xử lý…' : 'Xác nhận'}
                                            </button>
                                        </footer>
                                    </form>
                                )}
                            </V2Modal>
                        </div>
                    )}
                </div>
            )}
        </WorkspaceTabLayout>
    );
}
