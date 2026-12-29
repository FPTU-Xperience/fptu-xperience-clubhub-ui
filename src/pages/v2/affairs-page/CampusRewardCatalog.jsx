import { loadCampusRewards } from '../../../services/campus-rewards';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Award, Gift, ArrowUpRight, Check, CalendarDays } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import PageState from '../../../components/v2/PageState';
import { SearchField } from '../../../components/v2/DiscoveryLayout';
import V2Modal from '../../../components/v2/common/modal/V2Modal';
import DirectoryFilterPanel from '../../../components/v2/directory-filter/DirectoryFilterPanel';
import DirectoryFilterSelect from '../../../components/v2/directory-filter/DirectoryFilterSelect';
import { ServerGiftPreview } from '../club-workspace-page/tabs/GiftCatalogView';
import { isAffairsViewer } from '../affairs-access';
import { campusLabel } from '../profile-options';
import { loadAffairsCatalog } from './affairs-catalog';
import './CampusRewardCatalog.css';
const kinds = { COLOR: 'Bộ màu', SHAPE: 'Hình trang trí ảnh bìa', FRAME: 'Khung ảnh đại diện', BUNDLE: 'Bộ quà' };
const conditions = {
    TAGGED_ATTENDANCE: 'Điểm danh hoạt động theo tag',
    ACTIVITY_ATTENDANCE: 'Điểm danh đã xác minh',
    QUEST_COMPLETED: 'Hoàn thành nhiệm vụ',
    CONTEST_RANK: 'Đạt thứ hạng trong cuộc thi',
};
const states = { DRAFT: 'Bản nháp', PUBLISHED: 'Đang áp dụng', RETIRED: 'Đã ngừng trao' };
const defaultFilters = { search: '', semester: '', kind: '', condition: '', status: '' };
const questPath = (id) => `/ctsv/quests?quest=${encodeURIComponent(id)}`;

function conditionText(row, questTitle) {
    switch (row.condition) {
        case 'CONTEST_RANK':
            return `Đạt hạng ${row.fromRank}–${row.toRank} trong hoạt động #${row.activityId}. Kết quả xét quà dựa trên bảng xếp hạng đã chốt và bao gồm cả sinh viên đồng hạng.`;
        case 'ACTIVITY_ATTENDANCE':
            return `Có điểm danh đã xác minh tại hoạt động #${row.activityId}.`;
        case 'TAGGED_ATTENDANCE':
            return `Có điểm danh đã xác minh tại một hoạt động mang tag #${row.activityTag} trong học kỳ ${row.semesterId}.`;
        case 'QUEST_COMPLETED':
            return questTitle
                ? `Hoàn thành nhiệm vụ “${questTitle}” và có tiến độ đã xác minh.`
                : 'Hoàn thành nhiệm vụ được liên kết và có tiến độ đã xác minh.';
        default:
            return 'Điều kiện nhận quà đang được cập nhật.';
    }
}

function RewardStatus({ reward }) {
    return <span className="affairs-status-pill" data-state={reward.owned ? 'PUBLISHED' : reward.status}>
        {reward.owned && <Check size={13} aria-hidden="true" />}
        {reward.owned ? 'Đã nhận' : states[reward.status] || 'Chưa rõ trạng thái'}
    </span>;
}

function rewardSupply(remaining) {
    if (remaining == null) return 'Không giới hạn';
    return remaining <= 0 ? 'Đã hết suất' : `Còn ${remaining} suất`;
}

export default function CampusRewardCatalog({ adminUrl }) {
    const { api, user } = useAuth();
    const [searchParams, setSearchParams] = useSearchParams();
    const activityFilter = Number(searchParams.get('activity')) || null;
    const manage = isAffairsViewer(user);
    const [result, setResult] = useState({ loading: true }),
        [revision, refresh] = useState(0),
        [selected, select] = useState(null);
    const [filters, setFilters] = useState(defaultFilters);
    useEffect(() => {
        let active = true;
        setResult({ loading: true });
        select(null);
        loadCampusRewards(api, manage, user?.campusCode)
            .then(async (rows) => {
                if (!active) return;
                setResult({ rows });
                if (!rows.some((row) => row.condition === 'QUEST_COMPLETED' && row.questId)) return;

                let quests = [];
                try {
                    quests = await loadAffairsCatalog(api, 'quests', user?.campusCode);
                } catch {
                    // A failed quest lookup does not prevent browsing rewards.
                }
                const questsById = new Map(quests.filter((quest) => quest.id && quest.title)
                    .map((quest) => [String(quest.id).toLowerCase(), quest]));
                if (active) setResult({ rows, questsById });
            }, (error) => {
                if (active) setResult({ error: error.message });
            });
        return () => {
            active = false;
        };
    }, [api, user?.id, user?.campusCode, manage, revision]);
    const rows = result.rows || [];
    const linkedQuest = (reward) => result.questsById?.get(String(reward.questId).toLowerCase());
    const selectedQuest = selected && linkedQuest(selected);
    const semesters = [...new Set(rows.map((x) => x.semesterId))].sort().reverse();
    const term = filters.search.trim().toLocaleLowerCase('vi');
    const hasFilters = Object.values(filters).some(Boolean);
    const visible = rows.filter(
        (row) =>
            (!activityFilter || row.activityId === activityFilter) &&
            (!term || `${row.label} ${row.description || ''}`.toLocaleLowerCase('vi').includes(term)) &&
            (!filters.semester || row.semesterId === filters.semester) &&
            (!filters.kind || row.kind === filters.kind) &&
            (!filters.condition || row.condition === filters.condition) &&
            (!filters.status || row.status === filters.status),
    );
    const change = (key, value) => {
        setFilters((x) => ({ ...x, [key]: value }));
        select(null);
    };
    return (
        <section className="campus-reward-catalog" aria-label="Danh mục phần thưởng cấp trường">
            {activityFilter && (
                <div className="campus-reward-scope">
                    <span><CalendarDays size={16} aria-hidden="true" /> Phần thưởng của hoạt động #{activityFilter}</span>
                    <button type="button" className="v2-button" onClick={() => setSearchParams({ view: 'rewards' })}>
                        Xem tất cả phần thưởng
                    </button>
                </div>
            )}
            <DirectoryFilterPanel
                active={hasFilters}
                onReset={() => setFilters(defaultFilters)}
                search={<SearchField value={filters.search} onChange={(value) => change('search', value)}
                    placeholder="Tên hoặc mô tả phần thưởng…" />}
                advancedActive={Boolean(filters.kind || filters.condition)}
                advancedLabel="Lọc theo loại quà và điều kiện"
                advanced={<>
                    <DirectoryFilterSelect label="Loại quà" value={filters.kind}
                        options={[["", 'Tất cả loại quà'], ...Object.entries(kinds)]} onChange={(value) => change('kind', value)} />
                    <DirectoryFilterSelect label="Điều kiện trao" value={filters.condition}
                        options={[["", 'Tất cả điều kiện'], ...Object.entries(conditions)]} onChange={(value) => change('condition', value)} />
                </>}
            >
                <DirectoryFilterSelect label="Học kỳ" value={filters.semester}
                    options={[["", 'Tất cả học kỳ'], ...semesters.map((id) => [id, id])]}
                    onChange={(value) => change('semester', value)} />
                {manage && (
                    <DirectoryFilterSelect label="Trạng thái" value={filters.status}
                        options={[["", 'Tất cả trạng thái'], ...Object.entries(states)]} onChange={(value) => change('status', value)} />
                )}
            </DirectoryFilterPanel>
            {result.loading ? (
                <PageState status="loading" />
            ) : result.error ? (
                <PageState
                    status="error"
                    title="Chưa tải được phần thưởng"
                    description={result.error}
                    onRetry={() => refresh((x) => x + 1)}
                />
            ) : !visible.length ? (
                <div className="campus-reward-empty">
                    <Gift size={34} aria-hidden="true" />
                    <h2>{rows.length ? 'Không có quà khớp bộ lọc' : 'Chưa có phần thưởng cấp trường'}</h2>
                    <p>
                        {rows.length
                            ? 'Thử thay đổi hoặc xóa các bộ lọc.'
                            : 'Quà sẽ hiển thị tại đây khi nhà trường thiết lập điều kiện và công bố.'}
                    </p>
                </div>
            ) : (
                <>
                    <p className="affairs-catalog-count" role="status">
                        <strong>{hasFilters || activityFilter ? `${visible.length} / ${rows.length}` : visible.length}</strong> phần thưởng
                    </p>
                    <div className="campus-reward-cards">
                        {visible.map((row) => {
                            const quest = linkedQuest(row);
                            return (
                                <article className="campus-reward-card" key={row.id}>
                                    <div className="campus-reward-card-body">
                                        <div className="campus-reward-meta">
                                            <span>{kinds[row.kind]}</span>
                                            <RewardStatus reward={row} />
                                        </div>
                                        <h2>{row.label}</h2>
                                        <div className="campus-reward-art"><ServerGiftPreview reward={row} /></div>
                                        {row.description && <p className="campus-reward-description">{row.description}</p>}
                                        <div className="campus-reward-rule">
                                            <strong><Award size={16} aria-hidden="true" /> {conditions[row.condition] || 'Điều kiện đang cập nhật'}</strong>
                                            {row.condition === 'QUEST_COMPLETED' && (
                                                quest ? <Link className="campus-reward-quest-link" to={questPath(quest.id)}>{quest.title}</Link> :
                                                    <span>{!row.questId ? 'Chưa liên kết nhiệm vụ'
                                                        : result.questsById ? 'Chưa tải được tên nhiệm vụ' : 'Đang tải tên nhiệm vụ…'}</span>
                                            )}
                                            <span>
                                                {row.condition === 'TAGGED_ATTENDANCE' ? `#${row.activityTag}`
                                                    : row.condition === 'CONTEST_RANK' ? `Hạng ${row.fromRank}–${row.toRank}` : null}
                                                {row.semesterId && <span className="affairs-semester"><CalendarDays size={14} aria-hidden="true" /> {row.semesterId}</span>}
                                            </span>
                                        </div>
                                        <div className="campus-reward-card-footer">
                                            <span className="campus-reward-availability">
                                                <strong>{rewardSupply(row.remaining)}</strong>
                                                {manage && row.granted != null && <small>Đã trao {row.granted}</small>}
                                            </span>
                                            <button type="button" aria-label={`Xem chi tiết ${row.label}`} onClick={() => select(row)}>
                                                Chi tiết <ArrowUpRight size={15} aria-hidden="true" />
                                            </button>
                                        </div>
                                    </div>
                                </article>
                            );
                        })}
                    </div>
                </>
            )}
            {selected && (
                <V2Modal
                    title={selected.label}
                    wide
                    className="campus-reward-detail"
                    onClose={() => select(null)}
                    footer={
                        <>
                            {selected.activityId && (
                                <Link
                                    className="v2-button"
                                    to={`/activities/${selected.activityId}${manage ? '?from=ctsv' : ''}`}
                                >
                                    Xem hoạt động
                                </Link>
                            )}
                            {selected.questId && (
                                <Link className="v2-button" to={questPath(selectedQuest?.id ?? selected.questId)}>
                                    Xem nhiệm vụ
                                </Link>
                            )}
                            {manage && adminUrl && (
                                <a
                                    className="v2-button affairs-admin-button"
                                    href={adminUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                >
                                    Quản lý ở Admin <ArrowUpRight size={16} />
                                </a>
                            )}
                        </>
                    }
                >
                    <div className="campus-reward-detail-layout">
                        <div className="campus-reward-detail-art">
                            <ServerGiftPreview reward={selected} />
                            <div className="campus-reward-detail-badges">
                                <span>{kinds[selected.kind]}</span>
                                <RewardStatus reward={selected} />
                            </div>
                        </div>
                        <div className="campus-reward-detail-copy">
                            <p>
                                {selected.description ||
                                    'Vật phẩm trang trí hồ sơ được nhà trường trao khi bạn đạt điều kiện.'}
                            </p>
                            <dl>
                                <div>
                                    <dt>Học kỳ</dt>
                                    <dd>{selected.semesterId}</dd>
                                </div>
                                <div>
                                    <dt>Cơ sở</dt>
                                    <dd>{campusLabel(selected.campusCode)}</dd>
                                </div>
                                <div>
                                    <dt>Đã trao</dt>
                                    <dd>{selected.granted}</dd>
                                </div>
                                <div>
                                    <dt>Số lượt trao</dt>
                                    <dd>{rewardSupply(selected.remaining)}</dd>
                                </div>
                            </dl>
                            <section>
                                <h3>Điều kiện nhận quà</h3>
                                <p>{conditionText(selected, selectedQuest?.title)}</p>
                            </section>
                            <section>
                                <h3>Vật phẩm được trao</h3>
                                <ul>
                                    {selected.grants.map((x) => (
                                        <li key={x.cosmeticId}>
                                            {x.label} · {kinds[x.kind]}
                                        </li>
                                    ))}
                                </ul>
                            </section>
                            <p className="campus-reward-auto-note">
                                Quà được tự động thêm vào kho vật phẩm sau khi hệ thống xác minh điều kiện. Mỗi sinh viên nhận tối đa một lần.
                                {selected.remaining != null && ' Quà được trao khi còn suất.'}
                            </p>
                        </div>
                    </div>
                </V2Modal>
            )}
        </section>
    );
}
