import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import PageState from '../../../components/v2/PageState';
import ActivityCard from '../../../components/v2/activity-card/ActivityCard';
import { SearchField } from '../../../components/v2/DiscoveryLayout';
import DirectoryFilterPanel from '../../../components/v2/directory-filter/DirectoryFilterPanel';
import DirectoryFilterSelect from '../../../components/v2/directory-filter/DirectoryFilterSelect';
import AffairsQuestDetail from './AffairsQuestDetail';
import { ArrowUpRight, CalendarDays, RotateCw } from 'lucide-react';
import AffairsQuestCard from './AffairsQuestCard';
import { filterAffairsCatalog, loadAffairsCatalog } from './affairs-catalog';
import { loadStudentQuestRewards } from '../../../services/campus-rewards';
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
const defaultFilters = { semester: '', status: '', search: '' };

export default function AffairsCatalog({ api, sessionKey, section, adminUrl, campusCode }) {
    const navigate = useNavigate();
    const [params, setParams] = useSearchParams();
    const requestedQuest = section === 'quests' ? params.get('quest') : null;
    const [result, setResult] = useState({ loading: true }),
        [revision, refresh] = useState(0);
    const [filters, setFilters] = useState(defaultFilters);
    const [rewards, setRewards] = useState({});
    useEffect(() => {
        let active = true;
        setResult({ loading: true });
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
    useEffect(() => {
        if (section !== 'quests') return undefined;
        let active = true;
        setRewards({});
        loadStudentQuestRewards(api).then(
            (data) => { if (active) setRewards({ data }); },
            () => { if (active) setRewards({ failed: true }); },
        );
        return () => { active = false; };
    }, [api, sessionKey, section, campusCode, revision]);
    const rows = result.rows || [],
        visible = filterAffairsCatalog(rows, filters);
    const selected = rows.find((row) => String(row.id) === requestedQuest);
    const selectQuest = (id) => {
        const next = new URLSearchParams(params);
        if (id == null) next.delete('quest');
        else next.set('quest', String(id));
        setParams(next, { replace: id == null });
    };
    const semesters = [...new Set(rows.map((row) => row.semesterId || row.semesterCode).filter(Boolean))]
        .sort()
        .reverse();
    const statuses = [...new Set(rows.map((row) => row.publicationStatus || row.status).filter(Boolean))];
    const hasFilters = Boolean(filters.search || filters.semester || filters.status);
    const managementLink = (row) =>
        adminUrl && (
            <a
                className="affairs-manage-link"
                href={section === 'activities' ? `${adminUrl}&activity=${encodeURIComponent(row.id)}` : adminUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Quản lý ${row.title} tại Admin`}
            >
                Quản lý ở Admin <ArrowUpRight size={15} aria-hidden="true" />
            </a>
        );
    const change = (key, value) => {
        setFilters((current) => ({ ...current, [key]: value }));
        if (requestedQuest) selectQuest(null);
    };
    return (
        <section
            className="affairs-catalog"
            aria-label={section === 'activities' ? 'Danh sách hoạt động cấp trường' : 'Danh mục nhiệm vụ cấp trường'}
        >
            <DirectoryFilterPanel
                active={hasFilters}
                onReset={() => { setFilters(defaultFilters); if (requestedQuest) selectQuest(null); }}
                search={<SearchField value={filters.search} onChange={(value) => change('search', value)}
                    placeholder={section === 'activities' ? 'Tên hoạt động hoặc mã…' : 'Tên nhiệm vụ hoặc từ khóa…'} />}
            >
                <DirectoryFilterSelect label="Học kỳ" value={filters.semester}
                    options={[["", 'Tất cả học kỳ'], ...semesters.map((id) => [id, id])]}
                    onChange={(value) => change('semester', value)} />
                <DirectoryFilterSelect label="Trạng thái" value={filters.status}
                    options={[["", 'Tất cả trạng thái'], ...statuses.map((id) => [id, labels[id] || id])]}
                    onChange={(value) => change('status', value)} />
            </DirectoryFilterPanel>
            {result.loading ? (
                <PageState status="loading" />
            ) : result.error ? (
                <PageState status="error" description={result.error} onRetry={() => refresh((n) => n + 1)} />
            ) : (
                <>
                    <div className="affairs-catalog-results">
                        <p className="affairs-catalog-count" role="status">
                            <strong>{hasFilters ? `${visible.length} / ${rows.length}` : visible.length}</strong>{' '}
                            {section === 'activities' ? 'hoạt động' : 'nhiệm vụ'}
                        </p>
                        <button type="button" className="affairs-manage-link" aria-label="Tải lại danh sách" onClick={() => refresh((n) => n + 1)}>
                            <RotateCw size={15} aria-hidden="true" /> Tải lại
                        </button>
                    </div>
                    {!visible.length ? (
                        <>
                            <PageState status="empty" title={rows.length ? 'Không tìm thấy kết quả phù hợp' : 'Chưa có dữ liệu'}
                                description={rows.length ? 'Thử đổi từ khóa hoặc xóa bộ lọc.' : undefined} />
                            {section !== 'activities' && adminUrl && !rows.length && (
                                <a className="v2-button" href={adminUrl} target="_blank" rel="noopener noreferrer">
                                    Quản lý ở Admin <ArrowUpRight size={15} aria-hidden="true" />
                                </a>
                            )}
                        </>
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
                                            startTime: row.startTimeUtc || row.startTime,
                                            clubName: row.clubId ? row.clubName : 'Công tác sinh viên',
                                            status: row.publicationStatus === 'DRAFT' ? 'DRAFT' : row.status,
                                        }}
                                        onOpen={() => navigate(`/activities/${row.id}?from=ctsv`)}
                                        publicationLabel={row.semesterId || row.publicationStatus ? <>
                                            {row.semesterId && <span className="affairs-semester"><CalendarDays size={14} aria-hidden="true" /> {row.semesterId}</span>}
                                            {['PUBLISHED', 'CLOSED'].includes(row.publicationStatus) && (
                                                <span className="affairs-status-pill" data-state={row.publicationStatus}>{labels[row.publicationStatus]}</span>
                                            )}
                                        </> : undefined}
                                        secondaryAction={managementLink(row)}
                                    />
                                ) : (
                                    <AffairsQuestCard
                                        key={row.id}
                                        quest={row}
                                        rewards={rewards}
                                        statusLabel={labels[row.status] || row.status}
                                        onOpen={() => selectQuest(row.id)}
                                        managementLink={managementLink(row)}
                                    />
                                ),
                            )}
                        </div>
                    )}
                </>
            )}
            {requestedQuest && result.rows && !selected && (
                <p role="status">Nhiệm vụ được liên kết không còn khả dụng trong phạm vi đang xem.</p>
            )}
            {selected && (
                <AffairsQuestDetail
                    key={selected.id}
                    quest={selected}
                    api={api}
                    adminUrl={adminUrl}
                    onClose={() => selectQuest(null)}
                />
            )}
        </section>
    );
}
