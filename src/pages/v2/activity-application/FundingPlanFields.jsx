import { useEffect, useState } from 'react';
import '../../../components/v2/activity-detail/RawFunding.scss';
import { effortTierOptions } from '../../../services/experience-tiers';
import { formatXp } from './activity-application-data';

const pillars = [['Academic', 'Học tập'], ['Research', 'Nghiên cứu'], ['Global', 'Quốc tế'], ['CultureSports', 'Thể thao & văn hóa'], ['Community', 'Cộng đồng'], ['Entrepreneurship', 'Khởi nghiệp']];

export default function FundingPlanFields({ api, draft, change, setDraft, estimate }) {
    const [state, setState] = useState({});
    const [balance, setBalance] = useState({});
    const [retry, setRetry] = useState(0);
    useEffect(() => {
        let active = true;
        setState({});
        if (draft.fundingEnabled && draft.period) api.request(`/api/v1/semesters/${encodeURIComponent(draft.period.trim())}/approved-experience-policies`)
            .then(data => {
                if (!Array.isArray(data?.items)) throw new Error('Chưa tải được chính sách tính điểm của học kỳ.');
                if (active) {
                    setState({ data });
                    if (data.items.length === 1 && draft.automaticFunding)
                        setDraft(current => current.period === draft.period && !current.policyVersion
                            ? { ...current, policyVersion: data.items[0].policyVersion }
                            : current);
                }
            }).catch(error => { if (active) setState({ error }); });
        return () => { active = false; };
    }, [api, draft.period, draft.fundingEnabled, draft.automaticFunding, setDraft, retry]);
    useEffect(() => {
        let active = true;
        setBalance({});
        if (draft.fundingEnabled && draft.clubId && draft.period) {
            api.request(`/api/v1/raw-funding/${encodeURIComponent(draft.clubId)}?${new URLSearchParams({ semesterId: draft.period, page: 1 })}`)
                .then(data => {
                    if (data?.unit !== 'RAW_POINTS' || !Number.isFinite(data.available))
                        throw new Error('Không nhận được số dư quỹ hợp lệ.');
                    if (active) setBalance({ available: data.available, shared: data.poolScope === 'CAMPUS_SHARED' });
                })
                .catch(error => { if (active) setBalance({ error }); });
        }
        return () => { active = false; };
    }, [api, draft.clubId, draft.period, draft.fundingEnabled, retry]);
    if (!draft.fundingEnabled) return <p>Bạn đang tạo hoạt động không xin cấp điểm. Hãy điền kế hoạch và phân công nhân sự trước khi gửi CTSV.</p>;
    const selectedPolicy = state.data?.items.find(item => item.policyVersion === draft.policyVersion);
    const tierOptions = effortTierOptions.map(([id, label]) => <option key={id} value={id}>{label}</option>);
    return <fieldset className="v2-raw-funding-fields">
        <legend>Điểm trải nghiệm</legend>
        <p>CTSV giữ điểm từ quỹ chung của cơ sở khi duyệt kế hoạch. Điểm được ghi nhận sau khi CTSV duyệt tổng kết và kết quả đóng góp.</p>
        {state.error && <p role="alert">{state.error.message} <button type="button" onClick={() => setRetry(x => x + 1)}>Tải lại chính sách</button></p>}
        {!state.data && !state.error && <p role="status">Đang tải chính sách được duyệt…</p>}
        {state.data?.items.length === 0 && <p>Học kỳ này chưa có chính sách tính điểm đang áp dụng. Hãy liên hệ CTSV trước khi gửi đơn.</p>}
        {draft.automaticFunding && state.data?.items.length === 1 && selectedPolicy ? (
            <p>Chính sách học kỳ: đã áp dụng tự động (duyệt {new Date(selectedPolicy.approvedAt).toLocaleDateString('vi-VN')}).</p>
        ) : <label>Chính sách tính điểm <select name="policyVersion" value={draft.policyVersion ?? ''} onChange={e => change('policyVersion', e.target.value)}>
            <option value="">Chọn chính sách</option>{state.data?.items.map(x => <option key={x.policyVersion} value={x.policyVersion}>Phê duyệt {new Date(x.approvedAt).toLocaleString('vi-VN')}</option>)}
            {draft.policyVersion && state.data && !selectedPolicy && <option value={draft.policyVersion}>Phiên bản đã lưu</option>}
        </select></label>}
        <label>Mức đóng góp <select name="fundingTier" value={draft.fundingAttributes?.tier ?? ''} onChange={e => change('fundingAttributes', { ...draft.fundingAttributes, tier: e.target.value })}>
            <option value="">Chọn mức đóng góp</option>{tierOptions}
        </select></label>
        {draft.automaticFunding ? <p>Trụ cột XP: <strong>{pillars.find(([key]) => key === draft.activityType)?.[1] ?? 'Chọn ở bước thông tin'}</strong> (theo loại hoạt động).</p> :
        <label>Trụ cột chính <select name="fundingPillar" value={draft.fundingAttributes?.pillarWeights?.[0]?.pillar ?? ''} onChange={e => change('fundingAttributes', { ...draft.fundingAttributes, pillarWeights: e.target.value ? [{ pillar: e.target.value, weight: 1 }] : [] })}>
            <option value="">Chọn trụ cột</option>{pillars.map(([value, label]) => <option key={value} value={value}>{label} · 100%</option>)}
        </select></label>}
        {draft.automaticFunding ? <dl>
            <div><dt>Quỹ đề xuất</dt><dd>{draft.rawBudget !== '' && Number.isFinite(estimate.rawXp) ? `${formatXp(draft.rawBudget)} điểm thô` : 'Chưa xác định'}</dd></div>
            <div><dt>{balance.shared ? 'Quỹ tổng campus khả dụng' : 'Quỹ khả dụng'}</dt><dd>{Number.isFinite(balance.available) ? `${formatXp(balance.available)} điểm thô` : 'Chưa tải được'}</dd></div>
            {Number.isFinite(balance.available) && draft.rawBudget !== '' && <div><dt>Còn lại nếu được duyệt</dt><dd>{formatXp(balance.available - draft.rawBudget)} điểm thô</dd></div>}
        </dl> : <label>Dự toán điểm thô <input name="rawBudget" type="number" min="0.0001" step="0.0001" max="1000000000" value={draft.rawBudget ?? ''} onChange={e => change('rawBudget', e.target.value)} /></label>}
        {balance.error && <p role="status">Chưa kiểm tra được số dư quỹ. <button type="button" onClick={() => setRetry(x => x + 1)}>Thử lại</button></p>}
        {Number.isFinite(balance.available) && Number(draft.rawBudget) > balance.available && <p role="alert">Số điểm xin cấp vượt số điểm khả dụng trong quỹ chung. Hãy điều chỉnh dự toán hoặc trao đổi với CTSV trước khi gửi.</p>}
    </fieldset>;
}
