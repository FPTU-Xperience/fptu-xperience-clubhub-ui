import PersonProfileLink from '../PersonProfileLink';
import { useEffect, useState } from 'react';
import '../activity-detail/RawFunding.scss';

const actions = { RETAIN_OWNER: 'Giữ Chủ nhiệm hiện tại', PROMOTE_VICE: 'Phó chủ nhiệm kế nhiệm', PAUSE: 'CLB tạm dừng' };
export default function ClubRolloverHistory({ api, clubId }) {
    const [state, setState] = useState({}), [page, setPage] = useState(1), [retry, setRetry] = useState(0);
    useEffect(() => {
        let active = true; setState({});
        api.request(`/api/clubs/${clubId}/rollovers?page=${page}`).then(data => {
            if (!Array.isArray(data?.items)) throw new Error('Không đọc được lịch sử chuyển kỳ.');
            if (active) setState({ data });
        }).catch(error => { if (active) setState({ error }); });
        return () => { active = false; };
    }, [api, clubId, page, retry]);
    return <section className="v2-raw-funding-balance" aria-label="Lịch sử chuyển kỳ CLB">
        <h3>Lịch sử chuyển kỳ</h3>
        {state.error && <p role="alert">{state.error.message} <button type="button" onClick={() => setRetry(x => x + 1)}>Thử lại</button></p>}
        {!state.data && !state.error && <p role="status">Đang tải lịch sử chuyển kỳ…</p>}
        {state.data?.total === 0 && <p>CLB chưa áp dụng chuyển kỳ.</p>}
        {state.data?.items.map(row => <article key={row.id}><h4>{row.plan.fromSemesterId} → {row.plan.toSemesterId}</h4>
            <p>{actions[row.plan.leadershipAction]}{row.plan.successorName ? ` · ${row.plan.successorName}` : ''}</p>
            <p>{new Date(row.committedAtUtc).toLocaleString('vi-VN')} · {row.reason}</p>
            <details><summary>{row.plan.endedMemberCount} thành viên kết thúc tư cách do vắng hai kỳ liên tiếp</summary><ul>{row.plan.members.filter(x => x.willEnd).map(x => <li key={x.id}><PersonProfileLink userId={x.userId}>{x.displayName || `Thành viên #${x.userId}`}</PersonProfileLink></li>)}</ul></details>
        </article>)}
        {state.data && state.data.total > 20 && <nav aria-label="Trang chuyển kỳ"><button type="button" disabled={page === 1} onClick={() => setPage(x => x - 1)}>Trang trước</button> Trang {page} <button type="button" disabled={page * state.data.pageSize >= state.data.total} onClick={() => setPage(x => x + 1)}>Trang sau</button></nav>}
    </section>;
}
