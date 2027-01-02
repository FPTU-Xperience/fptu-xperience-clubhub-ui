import DirectoryPagination from '../../../components/v2/directory-pagination/DirectoryPagination';
import { useListQuery } from '../use-list-query';
import { useMemo } from 'react';
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import PageState from '../../../components/v2/PageState';
import { SearchField } from '../../../components/v2/DiscoveryLayout';
import DirectoryFilterSelect from '../../../components/v2/directory-filter/DirectoryFilterSelect';
import ActiveDirectoryFilters from '../../../components/v2/directory-filter/ActiveDirectoryFilters';
import ActivityCard from '../../../components/v2/activity-card/ActivityCard';
import { DiscoveryTagFilter } from '../../../components/v2/DiscoveryTagFields';
import { ACTIVITY_TAG_CATEGORIES, discoveryTagLabel } from '../../../services/discovery-tags';
import DirectoryFilterPanel from '../../../components/v2/directory-filter/DirectoryFilterPanel';
import { refineActivityDirectory } from '../directory-options';
import { filterActivityFeed, useActivityFeed, useRecommendedActivities } from '../activity-data';
import './ActivitiesPage.scss';

const statusFilters = [
    ['ALL', 'Tất cả trạng thái'],
    ['UPCOMING', 'Sắp diễn ra'],
    ['LIVE', 'Đang diễn ra'],
];
const categoryFilters = [['ALL', 'Tất cả thể loại'], ...ACTIVITY_TAG_CATEGORIES];
const defaultFilters = { query: '', category: 'ALL', status: 'ALL', tag: '', scope: 'all', organizer: '', registration: 'all', from: '', to: '', sort: 'recommended' };
const scopeFilters = [['all', 'Tất cả hoạt động'], ['campus', 'Hoạt động cấp trường'], ['club', 'Hoạt động CLB'], ['internal', 'Nội bộ CLB']];

export default function ActivitiesPage({ api, sessionKey }) {
    const [params, setParams] = useSearchParams();
    const view = params.get('view');
    const recruitment = view === 'recruitment';
    const contests = view === 'contests';
    if (view === 'quests') {
        const quest = params.get('quest');
        return <Navigate replace to={{ pathname: '/quests', search: quest ? `?${new URLSearchParams({ quest })}` : '' }} />;
    }
    const changeView = (nextView) => {
        const next = new URLSearchParams(params);
        if (nextView) next.set('view', nextView);
        else next.delete('view');
        next.delete('page');
        setParams(next);
    };
    return (
        <div className="v2-public-content v2-activities-page">
            <header className="v2-page-heading">
                <h1 className="v2-page-heading-title">{recruitment ? 'Hoạt động đang tuyển nhân sự' : contests ? 'Tất cả cuộc thi' : 'Tất cả hoạt động'}</h1>
            </header>
            <nav className="v2-tabs" aria-label="Nội dung Hoạt động">
                <button type="button" className={!recruitment && !contests ? 'active' : ''} aria-pressed={!recruitment && !contests} onClick={() => changeView(null)}>Hoạt động</button>
                <button type="button" className={contests ? 'active' : ''} aria-pressed={contests} onClick={() => changeView('contests')}>Cuộc thi</button>
                <button type="button" className={recruitment ? 'active' : ''} aria-pressed={recruitment} onClick={() => changeView('recruitment')}>Tuyển nhân sự</button>
            </nav>
            <ActivityDirectory key={`${sessionKey}:${recruitment}`} api={api} sessionKey={sessionKey} recruitment={recruitment} contests={contests} />
        </div>
    );
}

function ActivityDirectory({ api, sessionKey, recruitment, contests }) {
    const [list, setList] = useListQuery({ ...defaultFilters, page: 1 });
    const { query, status, page, scope } = list;
    const legacyCategory = ACTIVITY_TAG_CATEGORIES.find(([code]) => list.tag === `activity-category:${code}`)?.[0];
    const category = list.category === 'ALL' && legacyCategory ? legacyCategory : list.category;
    const tag = legacyCategory ? '' : list.tag;
    const result = useActivityFeed(api, sessionKey, undefined, true, { recruitmentOnly: recruitment });
    const recommendations = useRecommendedActivities(api, sessionKey);
    const navigate = useNavigate();
    const { search } = useLocation();
    const items = useMemo(
        () => refineActivityDirectory(
            filterActivityFeed(result.data || [], query, status, tag, category),
            { ...list, isContest: recruitment ? undefined : contests },
            recommendations.data.map(({ activity }) => activity.id),
        ),
        [result.data, recommendations.data, query, status, tag, category, scope, list.organizer, list.registration, list.from, list.to, list.sort, recruitment, contests],
    );
    const organizers = useMemo(() => [...new Map((result.data || []).filter((row) => row.clubId)
        .map((row) => [row.clubId, row.clubName])).entries()].sort((a, b) => a[1].localeCompare(b[1], 'vi')), [result.data]);
    const invalidRange = Boolean(list.from && list.to && list.from > list.to);
    const totalPages = Math.max(1, Math.ceil(items.length / 12));
    const currentPage = Math.min(page, totalPages);
    const pageItems = items.slice((currentPage - 1) * 12, currentPage * 12);
    const openActivity = (activity) => {
        const query = new URLSearchParams(search);
        if (recruitment) query.set('tab', 'recruitment');
        if (contests) query.set('tab', 'contest');
        navigate(`/activities/${activity.id}${query.size ? `?${query}` : ''}`);
    };
    const activeFilters = [
        query && { key: 'query', label: `Tìm kiếm: ${query}`, onRemove: () => setList('query', '') },
        category !== 'ALL' && { key: 'category', label: categoryFilters.find(([value]) => value === category)?.[1] ?? category,
            onRemove: () => setList({ category: 'ALL', tag }) },
        status !== 'ALL' && { key: 'status', label: statusFilters.find(([value]) => value === status)?.[1] ?? status,
            onRemove: () => setList('status', 'ALL') },
        scope !== 'all' && { key: 'scope', label: scopeFilters.find(([value]) => value === scope)?.[1], onRemove: () => setList({ scope: 'all', organizer: '' }) },
        list.organizer && { key: 'organizer', label: organizers.find(([id]) => id === list.organizer)?.[1] || 'CLB đã chọn', onRemove: () => setList('organizer', '') },
        list.registration !== 'all' && { key: 'registration', label: list.registration === 'open' ? 'Có thể đăng ký' : 'Đã đăng ký', onRemove: () => setList('registration', 'all') },
        list.from && { key: 'from', label: `Từ ngày: ${list.from}`, onRemove: () => setList('from', '') },
        list.to && { key: 'to', label: `Đến ngày: ${list.to}`, onRemove: () => setList('to', '') },
        tag && { key: 'tag', label: discoveryTagLabel(result.data || [], tag), onRemove: () => setList('tag', '') },
    ].filter(Boolean);
    return (
        <>
            <DirectoryFilterPanel active={activeFilters.length > 0 || list.sort !== defaultFilters.sort} onReset={() => setList(defaultFilters)}
                search={<SearchField value={query} onChange={(value) => setList('query', value)}
                    placeholder={contests ? 'Tên cuộc thi, địa điểm hoặc CLB…' : 'Tên hoạt động, địa điểm hoặc CLB…'} />}
                advancedActive={Boolean(tag || list.organizer || list.registration !== 'all' || list.from || list.to || list.sort !== 'recommended')}
                advanced={<>
                <DiscoveryTagFilter items={result.data || []} value={tag}
                    onChange={(value) => setList({ category, tag: value })} />
                {scope !== 'campus' && <DirectoryFilterSelect label="CLB tổ chức" value={list.organizer}
                    options={[["", "Tất cả CLB"], ...organizers]} onChange={(value) => setList({ organizer: value, scope: value && scope === 'all' ? 'club' : scope })} />}
                <DirectoryFilterSelect label="Đăng ký tham gia" value={list.registration}
                    options={[["all", "Tất cả hoạt động"], ["open", "Có thể đăng ký"], ["joined", "Đã đăng ký"]]}
                    onChange={(value) => setList('registration', value)} />
                <label className="v2-directory-filter-select"><span>Từ ngày (giờ Việt Nam)</span>
                    <input type="date" value={list.from} max={list.to || undefined} onChange={(event) => setList('from', event.target.value)} /></label>
                <label className="v2-directory-filter-select"><span>Đến ngày (giờ Việt Nam)</span>
                    <input type="date" value={list.to} min={list.from || undefined} onChange={(event) => setList('to', event.target.value)} /></label>
                <DirectoryFilterSelect label="Sắp xếp" value={list.sort}
                    options={[["recommended", "Đề xuất cho bạn"], ["soonest", "Diễn ra gần nhất"], ["latest", "Diễn ra xa nhất"]]}
                    onChange={(value) => setList('sort', value)} />
                </>}>
                <DirectoryFilterSelect label="Thể loại hoạt động" value={category} options={categoryFilters}
                    onChange={(value) => setList({ category: value, tag })} />
                <DirectoryFilterSelect label="Trạng thái hoạt động" value={status} options={statusFilters}
                    onChange={(value) => setList('status', value)} />
                <DirectoryFilterSelect label="Phạm vi hoạt động" value={scope} options={scopeFilters}
                    onChange={(value) => setList({ scope: value, organizer: '' })} />
            </DirectoryFilterPanel>
            {invalidRange && <p className="v2-directory-warning" role="alert">Ngày kết thúc cần bằng hoặc sau ngày bắt đầu.</p>}
            <ActiveDirectoryFilters filters={activeFilters} onReset={() => setList(defaultFilters)} />
            {result.status === 'populated' ? (
                <>
                    <p className="v2-event-result-count" role="status">
                        {items.length} {contests ? 'cuộc thi' : 'hoạt động'}{activeFilters.length ? ' phù hợp' : recruitment ? ' đang tuyển' : ' để khám phá'}
                    </p>
                    {items.length ? (
                        <>
                            <div className="v2-event-grid">
                                {pageItems.map((item) => (
                                    <div key={item.id}>
                                        <ActivityCard
                                            activity={item}
                                            interactionApi={api}
                                            onOpen={openActivity}
                                            openLabel={recruitment ? 'Xem vị trí cần tuyển' : undefined}
                                        />
                                    </div>
                                ))}
                            </div>
                            <DirectoryPagination currentPage={currentPage} totalPages={totalPages} onPageChange={(value) => setList('page', value)} />
                        </>
                    ) : (
                        <PageState status="empty" title={contests ? 'Không tìm thấy cuộc thi' : 'Không tìm thấy hoạt động'} />
                    )}
                </>
            ) : (
                <PageState status={result.status} onRetry={result.retry}
                    title={result.status === 'empty' ? (contests ? 'Chưa có cuộc thi' : recruitment ? 'Chưa có hoạt động đang tuyển nhân sự' : undefined) : undefined}
                    description={recruitment && result.status === 'empty' ? 'Các hoạt động còn vị trí phù hợp sẽ xuất hiện tại đây.' : undefined} />
            )}
        </>
    );
}
