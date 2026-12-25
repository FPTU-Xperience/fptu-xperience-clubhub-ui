import { useEffect, useState } from 'react';
import XpBreakdown from '../experience/XpBreakdown';
import './RawFunding.scss';

const points = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 4 });
const delta = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 4, signDisplay: 'exceptZero' });
const time = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' });
const balances = [
    { key: 'granted', label: 'Đã cấp' },
    { key: 'available', label: 'Khả dụng' },
    { key: 'reserved', label: 'Đang giữ cho hoạt động' },
    { key: 'spent', label: 'Đã ghi điểm' },
];
const ledgerKinds = {
    GRANT: 'Cấp quỹ',
    RESERVE: 'Giữ điểm cho hoạt động',
    AWARD: 'Ghi điểm',
    SETTLE: 'Quyết toán điểm',
    REFUND: 'Hoàn điểm về quỹ',
    REVERSAL: 'Thu hồi điểm đã ghi',
    BUDGET_INCREASE: 'Tăng mức phân bổ',
};
const reservationStatuses = { RESERVED: 'Đang giữ điểm', SETTLED: 'Đã quyết toán', REFUNDED: 'Đã hoàn điểm' };

export default function RawFundingBalance({ api, clubId, semesterId }) {
    const [state, setState] = useState(null);
    const [page, setPage] = useState(1);
    const [revision, setRevision] = useState(0);
    const requestKey = JSON.stringify([clubId, semesterId, page, revision]);
    useEffect(() => {
        if (!clubId || !semesterId) return;
        let active = true;
        const query = new URLSearchParams({ semesterId, page });
        api.request(`/api/v1/raw-funding/${encodeURIComponent(clubId)}?${query}`)
            .then((data) => {
                if (data?.unit !== 'RAW_POINTS' || !Array.isArray(data.entries) || !Array.isArray(data.reservations)
                    || !balances.every(({ key }) => Number.isFinite(data[key]))) {
                    throw new Error('Chưa tải được số liệu quỹ điểm. Hãy thử lại.');
                }
                if (active) setState({ requestKey, data });
            })
            .catch((issue) => {
                if (!active) return;
                setState({
                    requestKey,
                    error: issue.status === 403 ? 'Bạn chưa có quyền xem quỹ điểm của CLB.' : issue.message,
                });
            });
        return () => { active = false; };
    }, [api, clubId, semesterId, page, requestKey]);

    const current = state?.requestKey === requestKey ? state : null;
    const data = current?.data;
    const totalPages = data ? Math.max(1, Math.ceil(Math.max(data.total, data.reservationTotal) / data.pageSize)) : 1;

    return (
        <section className="v2-point-fund" aria-labelledby="point-fund-semester">
            <h2 id="point-fund-semester">{data?.semesterId || semesterId || 'Học kỳ'}</h2>
            {!semesterId ? <p className="v2-workspace-data-note">Chọn học kỳ để xem quỹ điểm.</p> : current?.error ? (
                <div className="v2-workspace-data-note" role="alert">
                    <p>{current.error}</p>
                    <button type="button" className="v2-button" onClick={() => setRevision((value) => value + 1)}>Thử lại</button>
                </div>
            ) : !data ? <p className="v2-workspace-data-note" role="status">Đang tải quỹ điểm…</p> : (
                data.poolScope === 'CAMPUS_SHARED' ? (
                    <p className="v2-workspace-data-note">
                        Quỹ tổng campus còn {points.format(data.available)} điểm thô. CTSV duyệt dự toán theo từng hoạt động
                        và quyết toán sau khi báo cáo được duyệt.
                    </p>
                ) :
                <>
                    <XpBreakdown label="Dung lượng quỹ XP"
                        indicators={[
                            { label: 'XP đã phân bổ', value: data.spent + data.reserved },
                            { label: 'Tổng XP được cấp', value: data.granted },
                        ]}
                        segments={[
                            { label: 'XP đã phát', value: data.spent, color: '#2563a6' },
                            { label: 'XP đã duyệt · Chờ phát', value: data.reserved, color: '#dd802a' },
                            { label: 'XP còn khả dụng', value: data.available, color: '#8ea5bb' },
                        ]}
                    />

                    <section className="v2-point-fund-section" aria-labelledby="point-fund-reservations">
                        <h3 id="point-fund-reservations">Phân bổ theo hoạt động</h3>
                        {data.reservations.length ? (
                            <div className="v2-point-fund-table-scroll" role="region" aria-labelledby="point-fund-reservations" tabIndex={0}>
                                <table aria-labelledby="point-fund-reservations">
                                    <thead><tr><th scope="col">Hoạt động</th><th scope="col">Trạng thái</th><th scope="col">Điểm phân bổ</th><th scope="col">Điểm đã ghi</th></tr></thead>
                                    <tbody>
                                        {data.reservations.map((row) => (
                                            <tr key={row.id}>
                                                <th scope="row">{row.activityId ? `Hoạt động #${row.activityId}` : `Hồ sơ #${row.sourceKey.split(':').at(-1)}`}</th>
                                                <td><span className="v2-point-fund-status" data-status={row.status}>{reservationStatuses[row.status] ?? row.status}</span></td>
                                                <td>{points.format(row.budget)}</td>
                                                <td>{points.format(row.spent)}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        ) : <p className="v2-point-fund-empty">{data.reservationTotal ? 'Trang này không có phân bổ.' : 'Chưa có hoạt động được phân bổ điểm trong học kỳ này.'}</p>}
                    </section>

                    <section className="v2-point-fund-section" aria-labelledby="point-fund-history">
                        <h3 id="point-fund-history">Lịch sử quỹ điểm</h3>
                        {data.entries.length ? (
                            <div className="v2-point-fund-table-scroll" role="region" aria-labelledby="point-fund-history" tabIndex={0}>
                                <table aria-labelledby="point-fund-history">
                                    <thead><tr><th scope="col">Bút toán</th>{balances.map(({ key, label }) => <th key={key} scope="col">{label}</th>)}</tr></thead>
                                    <tbody>
                                        {data.entries.map((entry) => (
                                            <tr key={entry.id}>
                                                <th scope="row">
                                                    <strong>{ledgerKinds[entry.kind] ?? entry.kind}</strong>
                                                    <time dateTime={entry.recordedAt}>{time.format(new Date(entry.recordedAt))}</time>
                                                    {entry.reason && entry.reason !== 'Gate 1 raw-point reservation' && <small>{entry.reason}</small>}
                                                </th>
                                                {balances.map(({ key }) => {
                                                    const change = entry[`${key}Delta`];
                                                    return <td key={key} data-change={Math.sign(change)}>{change ? delta.format(change) : '—'}</td>;
                                                })}
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        ) : <p className="v2-point-fund-empty">{data.total ? 'Trang này không có bút toán.' : 'Chưa có bút toán quỹ điểm trong học kỳ này.'}</p>}
                    </section>

                    {totalPages > 1 && (
                        <nav className="v2-point-fund-pagination" aria-label="Trang phân bổ và lịch sử quỹ">
                            <button className="v2-button" type="button" disabled={page === 1} onClick={() => setPage(page - 1)}>Trang trước</button>
                            <span>Trang {page} / {totalPages}</span>
                            <button className="v2-button" type="button" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>Trang sau</button>
                        </nav>
                    )}
                </>
            )}
        </section>
    );
}
