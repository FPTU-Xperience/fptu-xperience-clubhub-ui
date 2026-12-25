import DetailTabBar from '../../../../components/v2/common/DetailTabBar';
import { useEffect, useState } from 'react';
import { useAuth } from '../../../../context/AuthContext';
import { useWorkspaceSemester } from '../WorkspaceSemesterContext';
import { workspaceSemesterQuery } from '../workspace-semester-data';
import PageState from '../../../../components/v2/PageState';
import ActivityStaffingPanel from '../../../../components/v2/activity-detail/ActivityStaffingPanel';
import { staffingError } from '../../../../services/activity-staffing';
import { loadClubEventTasks } from '../../../../services/club-event-tasks';
import './QuestsTab.scss';

export default function QuestsTab({ workspace, manager = false, readOnly = false }) {
    const { api, user } = useAuth();
    const { semester } = useWorkspaceSemester();
    const [result, setResult] = useState({}),
        [retry, setRetry] = useState(0),
        [selection, setSelection] = useState(null),
        [mode, setMode] = useState('recruitment'),
        [filter, setFilter] = useState('all');
    const filters = new URLSearchParams(workspaceSemesterQuery(semester, 'activities')).toString();
    const identity = `${user?.id}:${workspace.clubId}:${semester?.id || semester?.code}:${filters}:${manager}:${readOnly}`;
    const state = result.identity === identity ? result : { loading: true };
    const selected = selection?.identity === identity ? selection.item : null;
    useEffect(() => {
        let active = true;
        setResult({ identity, loading: true });
        if (!semester || !filters) {
            setResult({ identity, missingSemester: true });
            return () => {
                active = false;
            };
        }
        loadClubEventTasks(
            api,
            workspace.clubId,
            user?.id,
            Object.fromEntries(new URLSearchParams(filters)),
            manager || readOnly,
        )
            .then((value) => {
                if (active) setResult({ identity, ...value });
            })
            .catch((issue) => {
                if (active) setResult({ identity, error: staffingError(issue) });
            });
        return () => {
            active = false;
        };
    }, [api, identity, retry]);
    useEffect(() => {
        setSelection(null);
        setFilter('all');
    }, [identity]);
    if (state.loading) return <PageState status="loading" />;
    if (state.missingSemester)
        return (
            <PageState
                status="empty"
                title="Chọn học kỳ để xem phân công và tuyển nhân sự"
                description="Chọn một học kỳ chính thức của CLB để tải dữ liệu."
            />
        );
    if (state.error)
        return <PageState status="error" description={state.error} onRetry={() => setRetry((value) => value + 1)} />;
    const items = state.items || [],
        visible = filter === 'all' ? items : items.filter((item) => item.kind === filter);
    return (
        <section className="v2-workspace-section v2-club-task-page">
            <header>
                <div>
                    <h1>Phân công và tuyển nhân sự</h1>
                    <p>Theo dõi nhiệm vụ được giao và các đợt tuyển nhân sự của CLB trong học kỳ đã chọn.</p>
                </div>
                <button type="button" className="v2-button" onClick={() => setRetry((value) => value + 1)}>
                    Tải lại dữ liệu
                </button>
            </header>
            {!!state.warnings?.length && (
                <div className="v2-club-task-warning" role="alert">
                    {state.warnings.map((message) => (
                        <p key={message}>{message}</p>
                    ))}
                    <p>Tải lại để xem đầy đủ phân công và đợt tuyển nhân sự.</p>
                </div>
            )}
            {selected ? (
                <div className="v2-club-task-detail">
                    <button type="button" className="v2-button" onClick={() => setSelection(null)}>
                        ← Quay lại danh sách
                    </button>
                    <h2>{selected.activityTitle}</h2>
                    <DetailTabBar className="v2-workspace-view-tabs v2-club-task-views" role="group" aria-label="Phân công và tuyển nhân sự của hoạt động">
                        {[
                            ['recruitment', 'Tuyển nhân sự và duyệt đơn'],
                            ['assignments', 'Phân công và minh chứng'],
                        ].map(([key, title]) => (
                            <button
                                type="button"
                                key={key}
                                aria-pressed={mode === key}
                                onClick={() => setMode(key)}
                            >
                                {title}
                            </button>
                        ))}
                    </DetailTabBar>
                    <ActivityStaffingPanel
                        key={`${identity}:${selected.activityId}`}
                        activityId={selected.activityId}
                        mode={mode}
                        manager={manager && !readOnly}
                        readOnly={readOnly}
                        onChanged={() => setRetry((value) => value + 1)}
                    />
                </div>
            ) : (
                <>
                    <div className="v2-club-task-filters" role="group" aria-label="Lọc phân công và đợt tuyển nhân sự">
                        {[
                            ['all', 'Tất cả'],
                            ['recruitment', 'Tuyển nhân sự'],
                            ['assignments', 'Phân công'],
                        ].map(([key, title]) => (
                            <button
                                type="button"
                                key={key}
                                className={`v2-button${filter === key ? ' v2-button--primary' : ''}`}
                                aria-pressed={filter === key}
                                onClick={() => setFilter(key)}
                            >
                                {title} (
                                {key === 'all' ? items.length : items.filter((item) => item.kind === key).length})
                            </button>
                        ))}
                    </div>
                    {!visible.length ? (
                        <PageState
                            status={state.warnings?.length ? 'error' : 'empty'}
                            title={
                                state.warnings?.length
                                    ? 'Chưa tải đủ dữ liệu phân công và tuyển nhân sự'
                                    : 'Không tìm thấy phân công hoặc đợt tuyển nhân sự phù hợp'
                            }
                            onRetry={state.warnings?.length ? () => setRetry((value) => value + 1) : undefined}
                        />
                    ) : (
                        <div className="v2-club-recruitment-list">
                            {visible.map((item) => (
                                <button
                                    type="button"
                                    key={item.key}
                                    onClick={() => {
                                        setMode(item.kind);
                                        setSelection({ identity, item });
                                    }}
                                >
                                    <span className="v2-club-task-kind">
                                        {item.kind === 'recruitment' ? 'Đợt tuyển nhân sự' : 'Phân công hoạt động'}
                                    </span>
                                    <strong>{item.title || item.activityTitle}</strong>
                                    {item.kind === 'recruitment' ? (
                                        <span>
                                            {item.activityTitle} ·{' '}
                                            {item.visibility === 'PRIVATE' ? 'Riêng tư trong CLB' : 'Công khai'} ·{' '}
                                            {{ OPEN: 'Đang nhận đơn', CLOSED: 'Đã ngừng nhận đơn', DRAFT: 'Bản nháp' }[
                                                item.status
                                            ] || item.status}
                                        </span>
                                    ) : (
                                        <span>
                                            {item.assignments.length} lượt phân công ·{' '}
                                            {item.assignments.map((row) => row.actionTitle).join(' · ')}
                                        </span>
                                    )}
                                </button>
                            ))}
                        </div>
                    )}
                </>
            )}
        </section>
    );
}
