import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import PageState from '../../../components/v2/PageState';
import ActivityCard from '../../../components/v2/activity-card/ActivityCard';
import V2Modal from '../../../components/v2/common/modal/V2Modal';
import { ArrowUpRight, Search, RotateCw } from 'lucide-react';
import AffairsQuestCard from './AffairsQuestCard';
import { filterAffairsCatalog, loadAffairsCatalog } from './affairs-catalog';
import './AffairsCatalog.css';

const labels = {
    DRAFT: 'Bản nháp',
    PUBLISHED: 'Đã công bố',
    CLOSED: 'Đã đóng đăng ký',
    COMPLETED: 'Đã hoàn tất',
    CANCELLED: 'Đã hủy',
    draft: 'Bản nháp',
    published: 'Đã công bố',
    paused: 'Tạm dừng',
    completed: 'Đã hoàn tất',
    Scheduled: 'Đã lên lịch',
    Completed: 'Đã hoàn tất',
    Cancelled: 'Đã hủy',
    Postponed: 'Tạm hoãn',
};
const date = (value) =>
    value ? new Date(value).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) : 'Chưa đặt lịch';

export default function AffairsCatalog({ api, sessionKey, section, adminUrl, campusCode }) {
    const [result, setResult] = useState({ loading: true }),
        [revision, refresh] = useState(0);
    const [filters, setFilters] = useState({ semester: '', status: '', search: '' });
    const [selected, select] = useState(null);
    useEffect(() => {
        let active = true;
        setResult({ loading: true });
        select(null);
        loadAffairsCatalog(api, section, campusCode)
            .then((rows) => {
                if (active) setResult({ rows });
            })
            .catch((error) => {
                if (active) setResult({ error: error.message });
            });
        return () => {
            active = false;
        };
    }, [api, sessionKey, section, campusCode, revision]);
    const rows = result.rows || [],
        visible = filterAffairsCatalog(rows, filters);
    const semesters = [...new Set(rows.map((row) => row.semesterId || row.semesterCode).filter(Boolean))]
        .sort()
        .reverse();
    const statuses = [...new Set(rows.map((row) => row.publicationStatus || row.status))];
    const managementLink = (row) =>
        adminUrl && (
            <a
                className="affairs-manage-link"
                href={section === 'activities' ? `${adminUrl}&activity=${encodeURIComponent(row.id)}` : adminUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Quản lý ${row.title} tại Admin`}
            >
                Quản lý <ArrowUpRight size={15} aria-hidden="true" />
            </a>
        );
    const change = (key, value) => {
        setFilters((current) => ({ ...current, [key]: value }));
        select(null);
    };
    return (
        <section
            className="affairs-catalog"
            aria-label={section === 'activities' ? 'Danh sách hoạt động cấp trường' : 'Danh mục nhiệm vụ cấp trường'}
        >
            <div className="affairs-catalog-toolbar">
                <label>
                    <span>Tìm kiếm</span>
                    <span className="affairs-search-field">
                        <Search size={17} aria-hidden="true" />
                        <input
                            type="search"
                            value={filters.search}
                            onChange={(e) => change('search', e.target.value)}
                            placeholder={
                                section === 'activities' ? 'Tên hoạt động hoặc mã…' : 'Tên nhiệm vụ hoặc từ khóa…'
                            }
                        />
                    </span>
                </label>
                <label>
                    Học kỳ
                    <select value={filters.semester} onChange={(e) => change('semester', e.target.value)}>
                        <option value="">Tất cả học kỳ</option>
                        {semesters.map((id) => (
                            <option key={id}>{id}</option>
                        ))}
                    </select>
                </label>
                <label>
                    Trạng thái
                    <select value={filters.status} onChange={(e) => change('status', e.target.value)}>
                        <option value="">Tất cả trạng thái</option>
                        {statuses.map((id) => (
                            <option key={id} value={id}>
                                {labels[id] || id}
                            </option>
                        ))}
                    </select>
                </label>
                <button className="v2-button" aria-label="Tải lại danh sách" onClick={() => refresh((n) => n + 1)}>
                    <RotateCw size={16} aria-hidden="true" /> Tải lại
                </button>
            </div>
            {result.loading ? (
                <PageState status="loading" />
            ) : result.error ? (
                <PageState status="error" description={result.error} onRetry={() => refresh((n) => n + 1)} />
            ) : (
                <>
                    <p className="affairs-catalog-count" role="status">
                        {visible.length} / {rows.length} {section === 'activities' ? 'hoạt động' : 'nhiệm vụ'} · Bao gồm
                        bản nháp và đã công bố
                    </p>
                    {!visible.length ? (
                        <PageState
                            status="empty"
                            title="Chưa có dữ liệu phù hợp"
                            description="Thử đổi học kỳ hoặc trạng thái. Hoạt động đã tạo cần thuộc đúng cơ sở của tài khoản."
                        />
                    ) : (
                        <div
                            className={
                                section === 'activities'
                                    ? 'v2-event-grid affairs-activities-grid'
                                    : 'affairs-quests-grid'
                            }
                        >
                            {visible.map((row) =>
                                section === 'activities' ? (
                                    <ActivityCard
                                        key={row.id}
                                        activity={{
                                            ...row,
                                            startTime: row.startTimeUtc,
                                            clubName: row.clubId ? row.clubName : 'Công tác sinh viên',
                                            status: row.publicationStatus === 'DRAFT' ? 'DRAFT' : row.status,
                                        }}
                                        onOpen={() => select(row)}
                                        publicationLabel={[
                                            row.semesterId,
                                            ['PUBLISHED', 'CLOSED'].includes(row.publicationStatus) &&
                                                labels[row.publicationStatus],
                                        ]
                                            .filter(Boolean)
                                            .join(' · ')}
                                        secondaryAction={managementLink(row)}
                                    />
                                ) : (
                                    <AffairsQuestCard
                                        key={row.id}
                                        quest={row}
                                        statusLabel={labels[row.status] || row.status}
                                        onOpen={() => select(row)}
                                        managementLink={managementLink(row)}
                                    />
                                ),
                            )}
                        </div>
                    )}
                </>
            )}
            {selected && (
                <V2Modal
                    title={selected.title}
                    onClose={() => select(null)}
                    className="affairs-detail-modal"
                    footer={managementLink(selected)}
                >
                    <div className="affairs-catalog-detail">
                        <p>{selected.description}</p>
                        {section === 'activities' ? (
                            <>
                                <p>
                                    {date(selected.startTimeUtc)} — {date(selected.endTimeUtc)}
                                </p>
                                <p>{selected.location}</p>
                                <p>
                                    Trạng thái hoạt động: {labels[selected.status] || selected.status} · Công bố:{' '}
                                    {labels[selected.publicationStatus] || selected.publicationStatus}
                                </p>
                                {selected.publicationStatus !== 'DRAFT' && (
                                    <Link to={`/activities/${selected.id}`}>Xem trang dành cho sinh viên</Link>
                                )}
                            </>
                        ) : (
                            <>
                                <p>
                                    Hạn: {selected.deadline || 'Không giới hạn'} · {selected.campusCode}
                                </p>
                                {selected.criteria ? (
                                    <p>
                                        Tiêu chí: {selected.criteria.targetPillar} · ít nhất{' '}
                                        {selected.criteria.minimumVerifiedContributions} đóng góp và{' '}
                                        {selected.criteria.minimumAllocatedPoints} điểm phân bổ đã xác minh.
                                    </p>
                                ) : (
                                    <p>Chưa cấu hình tiêu chí xác minh; cần hoàn tất tại Admin trước khi công bố.</p>
                                )}
                                <p>
                                    XP được ghi nhận từ hoạt động nguồn; nhiệm vụ không cộng thêm XP hay tự trao quà vật
                                    phẩm.
                                </p>
                            </>
                        )}
                    </div>
                </V2Modal>
            )}
        </section>
    );
}
