import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import MyApplicationsEmptyState from '../../../components/v2/my-clubs/MyApplicationsEmptyState';
import MyClubPagination, { useMyClubsPagination } from './MyClubPagination';

const labels = {
    Submitted: 'Chờ xét duyệt',
    NeedsRevision: 'Cần bổ sung',
    Approved: 'Đã duyệt',
    Rejected: 'Đã từ chối',
};
export default function MyClubFormationApplications({ api, userId, revision, onSettled, onRevise }) {
    const [state, setState] = useState({});
    const { items: visibleRows, ...pagination } = useMyClubsPagination(state.rows ?? [], Boolean(state.rows), userId);
    useEffect(() => {
        let active = true;
        setState({});
        Promise.resolve()
            .then(() => api.getMyClubApplications())
            .then((rows) => {
                if (
                    !Array.isArray(rows) ||
                    rows.some(
                        (row) =>
                            row.requesterUserId !== Number(userId) ||
                            !Number.isSafeInteger(row.id) ||
                            !labels[row.status] ||
                            typeof row.version !== 'string',
                    )
                )
                    throw new Error('Danh sách đơn thành lập không khớp tài khoản hiện tại.');
                if (active) setState({ rows });
            })
            .catch((error) => {
                if (active) setState({ error: error?.message || 'Không thể tải đơn thành lập CLB.' });
            })
            .finally(() => {
                if (active) onSettled(revision);
            });
        return () => {
            active = false;
        };
    }, [api, userId, revision, onSettled]);
    return (
        <div className="v2-my-formation-applications">
            {state.error ? (
                <p role="alert">{state.error}</p>
            ) : !state.rows ? (
                <p role="status">Đang tải đơn thành lập…</p>
            ) : !state.rows.length ? (
                <MyApplicationsEmptyState />
            ) : (
                visibleRows.map((row) => (
                    <article key={row.id}>
                        <h3>
                            {row.status === 'Approved' && row.code ? (
                                <Link className="v2-my-application-link" to={`/my-clubs/${encodeURIComponent(row.code)}`}>
                                    {row.name}
                                </Link>
                            ) : row.name}
                        </h3>
                        <p>
                            {labels[row.status]} · {row.campusCode} · Mã đơn #{row.id}
                        </p>
                        {row.reviewNote && <p>Phản hồi: {row.reviewNote}</p>}
                        {row.reviewConditions && <p>Điều kiện: {row.reviewConditions}</p>}
                        {row.status === 'NeedsRevision' && (
                            <button className="v2-button" type="button" onClick={() => onRevise(row)}>
                                Bổ sung và gửi lại
                            </button>
                        )}
                        {row.status === 'Approved' && (
                            <>
                                <p>Chủ nhiệm: {row.approvedManagerName || 'Xem trong CLB'}</p>
                                {row.code && (
                                    <Link className="v2-button" to={`/my-clubs/${encodeURIComponent(row.code)}`}>
                                        Vào Club Workspace
                                    </Link>
                                )}
                            </>
                        )}
                    </article>
                ))
            )}
            <MyClubPagination label="Phân trang đơn thành lập câu lạc bộ" {...pagination} />
        </div>
    );
}
