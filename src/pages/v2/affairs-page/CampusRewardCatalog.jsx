import { loadCampusRewards } from '../../../services/campus-rewards';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Gift, ArrowUpRight, Check, Search } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import PageState from '../../../components/v2/PageState';
import V2Modal from '../../../components/v2/common/modal/V2Modal';
import { ServerGiftPreview } from '../club-workspace-page/tabs/GiftCatalogView';
import { getAdminSectionUrl, isAffairsViewer } from '../affairs-access';
import './CampusRewardCatalog.css';
const kinds = { COLOR: 'Bộ màu', SHAPE: 'Badge ảnh bìa', FRAME: 'Khung avatar', BUNDLE: 'Bộ quà' };
const conditions = {
    ACTIVITY_ATTENDANCE: 'Điểm danh đã xác minh',
    QUEST_COMPLETED: 'Hoàn thành nhiệm vụ',
    CONTEST_RANK: 'Đạt thứ hạng Contest',
};
const states = { DRAFT: 'Bản nháp', PUBLISHED: 'Đang áp dụng', RETIRED: 'Đã ngừng trao' };
const conditionText = (row) =>
    row.condition === 'CONTEST_RANK'
        ? `Đạt hạng ${row.fromRank}–${row.toRank} trong hoạt động #${row.activityId}. Tất cả sinh viên đồng hạng trong khoảng này đều được xét sau khi Contest chốt kết quả.`
        : row.condition === 'ACTIVITY_ATTENDANCE'
          ? `Điểm danh đã xác minh tại hoạt động #${row.activityId}. Đăng ký hoạt động chưa đủ điều kiện nhận quà.`
          : 'Hoàn thành nhiệm vụ được liên kết. Hệ thống kiểm tra bằng chứng và tiến độ đã xác minh trước khi trao quà.';
export default function CampusRewardCatalog({ standalone = false }) {
    const { api, user } = useAuth();
    const [searchParams, setSearchParams] = useSearchParams();
    const activityFilter = Number(searchParams.get('activity')) || null;
    const manage = isAffairsViewer(user);
    const [result, setResult] = useState({ loading: true }),
        [revision, refresh] = useState(0),
        [selected, select] = useState(null);
    const [filters, setFilters] = useState({ search: '', semester: '', kind: '', condition: '', status: '' });
    const adminUrl = getAdminSectionUrl('/ctsv/activities?view=rewards', {
        override: import.meta.env.VITE_ADMIN_APP_URL,
        development: false,
    });
    useEffect(() => {
        let active = true;
        setResult({ loading: true });
        select(null);
        loadCampusRewards(api, manage, user?.campusCode)
            .then((rows) => {
                if (active) setResult({ rows });
            })
            .catch((error) => {
                if (active) setResult({ error: error.message });
            });
        return () => {
            active = false;
        };
    }, [api, user?.id, user?.campusCode, manage, revision]);
    const rows = result.rows || [];
    const semesters = [...new Set(rows.map((x) => x.semesterId))].sort().reverse();
    const visible = rows.filter(
        (row) =>
            (!activityFilter || row.activityId === activityFilter) &&
            (!filters.search ||
                `${row.label} ${row.description}`
                    .toLocaleLowerCase('vi')
                    .includes(filters.search.toLocaleLowerCase('vi'))) &&
            (!filters.semester || row.semesterId === filters.semester) &&
            (!filters.kind || row.kind === filters.kind) &&
            (!filters.condition || row.condition === filters.condition) &&
            (!filters.status || row.status === filters.status),
    );
    const change = (key, value) => {
        setFilters((x) => ({ ...x, [key]: value }));
        select(null);
    };
    const content = (
        <section className="campus-reward-catalog" aria-label="Danh mục phần thưởng cấp trường">
            {activityFilter && (
                <div className="campus-reward-scope">
                    <span>Phần thưởng của hoạt động #{activityFilter}</span>
                    <button className="v2-button" onClick={() => setSearchParams({})}>
                        Xem tất cả phần thưởng
                    </button>
                </div>
            )}
            <div className="campus-reward-filters">
                <label>
                    Tìm quà
                    <span className="campus-reward-search">
                        <Search size={17} />
                        <input
                            type="search"
                            value={filters.search}
                            placeholder="Tên hoặc mô tả phần thưởng"
                            onChange={(e) => change('search', e.target.value)}
                        />
                    </span>
                </label>
                <label>
                    Học kỳ
                    <select value={filters.semester} onChange={(e) => change('semester', e.target.value)}>
                        <option value="">Tất cả học kỳ</option>
                        {semesters.map((x) => (
                            <option key={x}>{x}</option>
                        ))}
                    </select>
                </label>
                <label>
                    Loại quà
                    <select value={filters.kind} onChange={(e) => change('kind', e.target.value)}>
                        <option value="">Tất cả loại quà</option>
                        {Object.entries(kinds).map(([v, l]) => (
                            <option key={v} value={v}>
                                {l}
                            </option>
                        ))}
                    </select>
                </label>
                <label>
                    Điều kiện
                    <select value={filters.condition} onChange={(e) => change('condition', e.target.value)}>
                        <option value="">Tất cả điều kiện</option>
                        {Object.entries(conditions).map(([v, l]) => (
                            <option key={v} value={v}>
                                {l}
                            </option>
                        ))}
                    </select>
                </label>
                {manage && (
                    <label>
                        Trạng thái
                        <select value={filters.status} onChange={(e) => change('status', e.target.value)}>
                            <option value="">Tất cả trạng thái</option>
                            {Object.entries(states).map(([v, l]) => (
                                <option key={v} value={v}>
                                    {l}
                                </option>
                            ))}
                        </select>
                    </label>
                )}
            </div>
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
                    <Gift size={34} />
                    <h2>{rows.length ? 'Không có quà khớp bộ lọc' : 'Chưa có phần thưởng cấp trường'}</h2>
                    <p>
                        {rows.length
                            ? 'Thử thay đổi hoặc xóa các bộ lọc.'
                            : 'Quà sẽ hiển thị tại đây khi nhà trường thiết lập điều kiện và công bố.'}
                    </p>
                    {rows.length > 0 && (
                        <button
                            className="v2-button"
                            onClick={() =>
                                setFilters({ search: '', semester: '', kind: '', condition: '', status: '' })
                            }
                        >
                            Xóa bộ lọc
                        </button>
                    )}
                    {manage && adminUrl && (
                        <a className="v2-button primary" href={adminUrl} target="_blank" rel="noopener noreferrer">
                            Quản lý ở Admin <ArrowUpRight size={16} />
                        </a>
                    )}
                </div>
            ) : (
                <>
                    <p className="campus-reward-count">{visible.length} phần thưởng</p>
                    <div className="campus-reward-cards">
                        {visible.map((row) => (
                            <article className="campus-reward-card" key={row.id}>
                                <button
                                    className="campus-reward-art"
                                    aria-label={`Xem chi tiết ${row.label}`}
                                    onClick={() => select(row)}
                                >
                                    <ServerGiftPreview reward={row} />
                                </button>
                                <div className="campus-reward-card-body">
                                    <div className="campus-reward-meta">
                                        <span>{kinds[row.kind]}</span>
                                        <span>
                                            {row.owned ? (
                                                <>
                                                    <Check size={13} /> Đã nhận
                                                </>
                                            ) : (
                                                states[row.status]
                                            )}
                                        </span>
                                    </div>
                                    <h2>
                                        <button onClick={() => select(row)}>{row.label}</button>
                                    </h2>
                                    <p className="campus-reward-description">{row.description}</p>
                                    <div className="campus-reward-rule">
                                        <strong>{conditions[row.condition]}</strong>
                                        <span>
                                            {row.condition === 'CONTEST_RANK'
                                                ? `Hạng ${row.fromRank}–${row.toRank}`
                                                : row.semesterId}
                                        </span>
                                    </div>
                                    <div className="campus-reward-card-footer">
                                        <span>
                                            {row.remaining === null
                                                ? 'Quà trao theo điều kiện'
                                                : row.remaining === 0
                                                  ? 'Đã hết số lượng'
                                                  : `Còn ${row.remaining} phần quà`}
                                        </span>
                                        <button onClick={() => select(row)}>
                                            Xem chi tiết <ArrowUpRight size={15} />
                                        </button>
                                    </div>
                                </div>
                            </article>
                        ))}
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
                                <Link className="v2-button" to="/quests">
                                    Xem nhiệm vụ
                                </Link>
                            )}
                            {manage && adminUrl && (
                                <a
                                    className="v2-button primary"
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
                                <span>{selected.owned ? 'Đã có trong kho vật phẩm' : states[selected.status]}</span>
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
                                    <dd>{selected.campusCode}</dd>
                                </div>
                                <div>
                                    <dt>Đã trao</dt>
                                    <dd>{selected.granted}</dd>
                                </div>
                                <div>
                                    <dt>Còn lại</dt>
                                    <dd>{selected.remaining ?? 'Không giới hạn'}</dd>
                                </div>
                            </dl>
                            <section>
                                <h3>Điều kiện nhận quà</h3>
                                <p>{conditionText(selected)}</p>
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
                                Quà được tự động thêm vào kho vật phẩm sau khi hệ thống xác minh điều kiện. Mỗi sinh
                                viên nhận một lần cho mỗi phần thưởng, trong số lượng còn lại.
                            </p>
                        </div>
                    </div>
                </V2Modal>
            )}
        </section>
    );
    return standalone ? (
        <div className="v2-public-content v2-activities-page">
            <header className="v2-page-heading">
                <h1 className="v2-page-heading-title">Phần thưởng cấp trường</h1>
            </header>
            {content}
        </div>
    ) : (
        content
    );
}
