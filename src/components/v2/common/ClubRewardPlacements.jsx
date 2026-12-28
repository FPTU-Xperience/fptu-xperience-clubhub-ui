import { useEffect, useId, useRef, useState } from 'react';
import { ArrowUpRight, Gift, Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import PageState from '../PageState';
import V2Modal from './modal/V2Modal';
import { creditGuid, rewardCatalog, rewardMutation } from '../../../services/club-credit';
import { ServerGiftPreview } from '../../../pages/v2/club-workspace-page/tabs/GiftCatalogView';
import '../../../pages/v2/affairs-page/CampusRewardCatalog.css';
import './ClubRewardPlacements.scss';

const dayFormatter = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium', timeZone: 'Asia/Ho_Chi_Minh' });

function RewardCard({ reward, children }) {
    return (
        <article className="campus-reward-card">
            <div className="campus-reward-art"><ServerGiftPreview reward={reward} /></div>
            <div className="campus-reward-card-body">
                <h3>{reward.label}</h3>
                {reward.description && <p>{reward.description}</p>}
                {children}
            </div>
        </article>
    );
}

function RewardPlacementDialog({ api, clubId, mode, usedIds, item, action, busy, error, onClose, onSave }) {
    const [page, setPage] = useState(1);
    const [result, setResult] = useState(null);
    const [revision, setRevision] = useState(0);
    const [selected, setSelected] = useState('');
    const [months, setMonths] = useState(item?.months ?? '');
    const rewardField = useId();
    const monthsField = useId();
    const tenure = mode === 'tenure';
    const choosing = action === 'add';
    useEffect(() => {
        if (!choosing) return undefined;
        const controller = new AbortController();
        setResult(null);
        api.request(`/api/clubs/${clubId}/rewards?page=${page}&pageSize=25`, { signal: controller.signal })
            .then((value) => rewardCatalog(value, clubId))
            .then((value) => {
                if (!controller.signal.aborted) setResult(value);
            }, () => {
                if (!controller.signal.aborted) setResult({ error: true });
            });
        return () => controller.abort();
    }, [api, clubId, choosing, page, revision]);

    const options = result?.items?.filter((reward) => !usedIds.has(reward.id)) || [];
    const selectedReward = choosing ? options.find((reward) => reward.id === selected) : item?.reward;
    const validMonths = Number.isInteger(Number(months)) && Number(months) >= 1 && Number(months) <= 120;
    const close = () => { if (!busy) onClose(); };
    const submit = (event) => {
        event.preventDefault();
        if (selectedReward && !busy && (!tenure || action === 'remove' || validMonths))
            onSave(action, selectedReward.id, Number(months));
    };
    const title = action === 'remove' ? (tenure ? 'Xóa mốc tặng quà' : 'Gỡ quà khỏi hoạt động')
        : action === 'edit' ? 'Sửa mốc tặng quà' : tenure ? 'Thêm quà thâm niên' : 'Thêm quà từ kho CLB';
    const changePage = (value) => {
        setSelected('');
        setPage(value);
    };
    return (
        <V2Modal title={title} onClose={close}>
            <form className="club-reward-placement-form" onSubmit={submit}>
                {action === 'remove' ? (
                    <p>{tenure
                        ? `Dừng tự động tặng “${selectedReward.label}” theo mốc này. Thành viên giữ quà đã nhận.`
                        : `Gỡ “${selectedReward.label}” khỏi tab Phần thưởng. Quà vẫn có trong kho CLB.`}</p>
                ) : (
                    <>
                        {choosing ? (
                            <div className="club-reward-placement-field">
                                <label htmlFor={rewardField}>Quà đã công bố trong kho CLB</label>
                                {!result && <p role="status">Đang tải kho quà…</p>}
                                {result?.error && <PageState status="error" title="Chưa tải được kho quà"
                                    onRetry={() => setRevision((value) => value + 1)} />}
                                {result?.items && (
                                    <select id={rewardField} value={selected} onChange={(event) => setSelected(event.target.value)}
                                        disabled={busy || !options.length} required>
                                        <option value="">{options.length ? 'Chọn quà' : 'Trang này không có quà để thêm'}</option>
                                        {options.map((reward) => <option key={reward.id} value={reward.id}>{reward.label}</option>)}
                                    </select>
                                )}
                                {result?.totalPages > 1 && (
                                    <div className="club-reward-placement-pages" aria-label="Trang kho quà">
                                        <button className="v2-button v2-button--secondary" type="button" disabled={page === 1 || busy}
                                            onClick={() => changePage(page - 1)}>Trang trước</button>
                                        <span>{page} / {result.totalPages}</span>
                                        <button className="v2-button v2-button--secondary" type="button" disabled={page === result.totalPages || busy}
                                            onClick={() => changePage(page + 1)}>Trang sau</button>
                                    </div>
                                )}
                            </div>
                        ) : <p><strong>{selectedReward.label}</strong></p>}
                        {tenure && (
                            <div className="club-reward-placement-field">
                                <label htmlFor={monthsField}>Số tháng kể từ ngày được duyệt vào CLB</label>
                                <input id={monthsField} type="number" min="1" max="120" step="1" inputMode="numeric"
                                    value={months} disabled={busy} onChange={(event) => setMonths(event.target.value)} required />
                            </div>
                        )}
                    </>
                )}
                {error && <p role="alert">{error}</p>}
                <div className="club-reward-placement-actions">
                    <button className="v2-button v2-button--secondary" type="button" disabled={busy} onClick={close}>Hủy</button>
                    <button className="v2-button v2-button--primary" type="submit"
                        disabled={busy || !selectedReward || (tenure && action !== 'remove' && !validMonths)}>
                        {busy ? 'Đang lưu…' : action === 'remove' ? (tenure ? 'Xóa mốc' : 'Gỡ quà') : action === 'edit' ? 'Lưu mốc' : 'Thêm quà'}
                    </button>
                </div>
            </form>
        </V2Modal>
    );
}

export default function ClubRewardPlacements({ api, clubId, activityId, clubCode, featuredGift, allowManage = false }) {
    const [result, setResult] = useState(null);
    const [revision, setRevision] = useState(0);
    const [dialog, setDialog] = useState(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const attempt = useRef(null);
    const submitting = useRef(false);
    const tenure = activityId == null;
    const mode = tenure ? 'tenure' : 'activity';
    const suffix = tenure ? '/tenure' : `/activities/${encodeURIComponent(activityId)}`;
    const path = `/api/clubs/${encodeURIComponent(clubId)}/rewards${suffix}`;
    const featuredId = tenure && creditGuid(featuredGift) ? featuredGift : null;
    const loadPath = featuredId ? `${path}?gift=${encodeURIComponent(featuredId)}` : path;
    useEffect(() => {
        const controller = new AbortController();
        setResult(null);
        api.request(loadPath, { signal: controller.signal })
            .then((value) => { if (!controller.signal.aborted) setResult(value); },
                () => { if (!controller.signal.aborted) setResult({ error: true }); });
        return () => controller.abort();
    }, [api, loadPath, revision]);

    const entries = tenure ? result?.items || [] : (result?.items || []).map((reward) => ({ reward }));
    const usedIds = new Set(entries.map(({ reward }) => reward.id));
    const featuredEntry = featuredId && entries.find(({ reward }) => reward.id === featuredId);
    const orderedEntries = featuredEntry ? [featuredEntry, ...entries.filter((item) => item !== featuredEntry)] : entries;
    const canManage = allowManage && result?.canManage === true;
    const reload = () => setRevision((value) => value + 1);
    const open = (action, item) => {
        attempt.current = null;
        setError('');
        setNotice('');
        setDialog({ action, item });
    };
    const save = async (action, rewardId, months) => {
        if (submitting.current || !canManage) return;
        const remove = action === 'remove';
        const method = remove ? 'DELETE' : 'PUT';
        const payload = tenure && !remove ? { months } : undefined;
        const fingerprint = JSON.stringify([action, rewardId, payload]);
        if (attempt.current?.fingerprint !== fingerprint)
            attempt.current = { fingerprint, key: crypto.randomUUID() };
        submitting.current = true;
        setBusy(true);
        setError('');
        try {
            await rewardMutation(api, clubId, `${suffix}/${rewardId}`, payload, attempt.current.key, method);
            setDialog(null);
            setNotice(remove ? (tenure ? 'Đã xóa mốc tặng quà.' : 'Đã gỡ quà khỏi hoạt động.')
                : tenure ? 'Đã lưu mốc tặng quà.' : 'Đã thêm quà vào hoạt động.');
            reload();
        } catch {
            setError('Chưa lưu được thay đổi. Kiểm tra quà còn được công bố rồi thử lại.');
        } finally {
            submitting.current = false;
            setBusy(false);
        }
    };

    return (
        <section className="club-reward-placements campus-reward-catalog" aria-label={tenure ? 'Quà thâm niên' : 'Quà do CLB giới thiệu'}>
            {featuredId && !featuredEntry && result && !result.error && (
                <div className="club-reward-featured">
                    <h2>Thông tin quà trong kho CLB</h2>
                    {result.featured ? <RewardCard reward={result.featured} /> : <p>Quà này hiện chưa được công bố.</p>}
                </div>
            )}
            <div className="club-reward-placement-heading">
                <h2><Gift size={20} aria-hidden="true" />{tenure ? 'Quà thâm niên' : 'Quà do CLB giới thiệu'}</h2>
                {canManage && (
                    <button className="v2-button v2-button--secondary" type="button" onClick={() => open('add')}>
                        <Plus size={17} aria-hidden="true" />{tenure ? 'Thêm mốc' : 'Thêm quà'}
                    </button>
                )}
            </div>
            {tenure ? <p>Thành viên tự động nhận quà vào kho cá nhân khi đủ thời gian gắn bó với CLB.</p>
                : canManage && <p>Chọn quà đã công bố trong kho CLB để giới thiệu trên trang hoạt động.</p>}
            {tenure && result?.joinedAt && <p>Bạn là thành viên từ {dayFormatter.format(new Date(result.joinedAt))}.</p>}
            {notice && <p role="status">{notice}</p>}
            {!result && <p role="status">Đang tải phần thưởng…</p>}
            {result?.error && <PageState status="error" title="Chưa tải được danh sách quà" onRetry={reload} />}
            {result && !result.error && !entries.length && (
                <p>{tenure ? 'CLB chưa có mốc tặng quà cho thành viên.' : 'CLB chưa gắn quà nào vào hoạt động này.'}</p>
            )}
            <div className="campus-reward-cards">
                {orderedEntries.map((item) => {
                    const { reward, months, eligibleAt, receivedAt, eligible } = item;
                    return (
                        <RewardCard key={reward.id} reward={reward}>
                            {tenure ? (
                                <>
                                    <div className="campus-reward-rule"><strong>Mốc {months} tháng</strong></div>
                                    {receivedAt ? <p className="club-reward-received">Đã có trong kho cá nhân</p>
                                        : eligible ? <p>Đã đủ mốc. Hệ thống đang chuyển quà vào kho của bạn.</p>
                                        : eligibleAt && <p>Nhận quà từ {dayFormatter.format(new Date(eligibleAt))}.</p>}
                                </>
                            ) : clubCode && (
                                <Link to={`/clubs/${encodeURIComponent(clubCode)}?gift=${encodeURIComponent(reward.id)}#club-rewards`}>
                                    Xem quà gốc <ArrowUpRight size={15} aria-hidden="true" />
                                </Link>
                            )}
                            {canManage && (
                                <div className="club-reward-placement-actions">
                                    {tenure && <button className="v2-button v2-button--secondary" type="button" onClick={() => open('edit', item)}>Sửa mốc</button>}
                                    <button className="v2-button v2-button--secondary" type="button" onClick={() => open('remove', item)}>
                                        {tenure ? 'Xóa mốc' : 'Gỡ quà'}
                                    </button>
                                </div>
                            )}
                        </RewardCard>
                    );
                })}
            </div>
            {canManage && dialog && <RewardPlacementDialog api={api} clubId={clubId} mode={mode} usedIds={usedIds}
                item={dialog.item} action={dialog.action} busy={busy} error={error} onClose={() => setDialog(null)} onSave={save} />}
        </section>
    );
}
