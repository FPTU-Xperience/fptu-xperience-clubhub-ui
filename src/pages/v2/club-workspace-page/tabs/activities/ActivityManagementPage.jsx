import { clubCapability } from '../../../../../services/club-capabilities';
import { PublicActivityProfile } from '../../../activities-page/ActivityDetailPage';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../../../../context/AuthContext';
import { Camera, Eye, Pencil } from 'lucide-react';
import { useActivityDetail } from '../../../activity-data';
import ActivityOperationsBar from './ActivityOperationsBar';
import PageState from '../../../../../components/v2/PageState';
import ActivityProfileLayout, {
    ActivityOverview,
} from '../../../../../components/v2/activity-detail/ActivityProfileLayout';
import ActivitySessionManagement from '../../../../../components/v2/activity-detail/ActivitySessionManagement';
import V2Modal from '../../../../../components/v2/common/modal/V2Modal';
import CoverImageModal from '../../../../../components/media/CoverImageModal';
import ActivityResourceEditor from './ActivityResourceEditor';
import { activityGalleryImages } from '../../../../../components/v2/activity-detail/ActivityResources';
import { saveActivityResource } from '../../../../../services/activity-resources';
import ActivityResourceManagement from '../../../../../components/v2/activity-detail/ActivityResourceManagement';
import ActivityRescheduleControl from './ActivityRescheduleControl';
import ClubActivityRecap from './ClubActivityRecap';
import CertificateDefinitions from '../../../../../components/v2/activity-detail/CertificateDefinitions';
import ClubRewardPlacements from '../../../../../components/v2/common/ClubRewardPlacements';
import CampusActivityOperations from '../../../../../components/v2/activity-detail/CampusActivityOperations';
import ActivityStaffingPanel from '../../../../../components/v2/activity-detail/ActivityStaffingPanel';
import useActivityStaffing from '../../../../../components/v2/activity-detail/useActivityStaffing';
import { hasRecruitmentPositions } from '../../../../../services/activity-staffing';
import ActivityContest, { useActivityContest } from '../../../../../components/v2/activity-detail/ActivityContest';
import { saveDescriptionFiles, useDescriptionDraft } from '../../../../../components/v2/common/description-attachments';
import RichDescriptionField from '../../../../../components/v2/common/RichDescriptionField';
import { DiscoveryTagEditor } from '../../../../../components/v2/DiscoveryTagFields';
import { EditorialEditor, useEditorialContent } from '../../../../../components/v2/common/EditorialContent';
import './ActivityEditing.scss';

const tabs = [
    ['overview', 'Tổng quan'],
    ['documents', 'Tài liệu'],
    ['media', 'Media'],
    ['assignments', 'Phân công'],
    ['recruitment', 'Tuyển nhân sự'],
    ['attendance', 'Điểm danh'],
    ['rewards', 'Phần thưởng'],
    ['contest', 'Cuộc thi'],
    ['recap', 'Recap'],
];
const localDateTime = (value) => {
    const date = new Date(value || '');
    return Number.isFinite(date.getTime())
        ? new Intl.DateTimeFormat('sv-SE', {
              timeZone: 'Asia/Ho_Chi_Minh',
              year: 'numeric',
              month: '2-digit',
              day: '2-digit',
              hour: '2-digit',
              minute: '2-digit',
          })
              .format(date)
              .replace(' ', 'T')
        : '';
};
const coreFields = (activity) => ({
    title: activity.title,
    description: activity.description,
    location: activity.location,
    startTime: localDateTime(activity.startTime),
    endTime: localDateTime(activity.endTime),
});

export default function ActivityManagementPage({ api, sessionKey, activityId, workspace, manager, base }) {
    const { user, clubAccess } = useAuth();
    const scope = clubAccess?.find(item => String(item.clubId) === String(workspace.clubId));
    const canContent = manager || clubCapability(scope, 'event.content.write');
    const canStaff = manager || clubCapability(scope, 'event.staff.assign');
    const specialist = canContent || canStaff;
    const contest = useActivityContest(api, specialist ? activityId : null, sessionKey);
    const isContest = contest.data?.enabled === true;
    const location = useLocation();
    const [params, setParams] = useSearchParams();
    const openedRecap = params.get('tab') === 'recap';
    const [requestedTab, setRequestedTab] = useState('overview');
    const setTab = (next) => {
        setRequestedTab(next === 'recap' ? 'overview' : next);
        if (openedRecap === (next === 'recap')) return;
        const updated = new URLSearchParams(params);
        if (next === 'recap') updated.set('tab', 'recap');
        else updated.delete('tab');
        setParams(updated, { preventScrollReset: true });
    };
    const result = useActivityDetail(api, sessionKey, activityId, !specialist, specialist ? 0 : requestedTab);
    const activity = result.data;
    const canViewRecap = activity?.status === 'COMPLETED' && (manager || scope?.isApprovedMember === true);
    const editorial = useEditorialContent(api, 'activity', specialist && String(activity?.clubId) === String(workspace.clubId) ? activity?.id : null, sessionKey);
    const [editingContent, setEditingContent] = useState(false);
    const staffing = useActivityStaffing(api, specialist && activity?.clubId ? activity.id : null, sessionKey, activity?.version);
    const showRecruitment = canStaff || hasRecruitmentPositions(staffing.data);
    const tab = openedRecap && canViewRecap ? 'recap'
        : specialist && requestedTab === 'recruitment' && !showRecruitment ? 'assignments'
        : specialist && requestedTab === 'contest' && !isContest ? 'overview' : requestedTab;
    const [coreDraft, setCoreDraft] = useState(null);
    const descriptionDraft = useDescriptionDraft(`clubhub-description:${sessionKey}:activity:${activityId}`);
    const [editorDraft, setEditorDraft] = useState(null);
    const editing = editorDraft !== null;
    const [coverOpen, setCoverOpen] = useState(false);
    const [coverFile, setCoverFile] = useState(null);
    const [coverUrl, setCoverUrl] = useState('');
    const [drafts, setDrafts] = useState([]);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const objectUrls = useRef(new Set());
    const alive = useRef(true);
    const coreRequest = useRef(null);
    const savingCore = useRef(false);
    useEffect(() => {
        alive.current = true;
        return () => {
            alive.current = false;
            objectUrls.current.forEach((url) => URL.revokeObjectURL(url));
        };
    }, []);
    useEffect(() => {
        if (!coverFile) {
            setCoverUrl('');
            return undefined;
        }
        const url = URL.createObjectURL(coverFile);
        setCoverUrl(url);
        return () => URL.revokeObjectURL(url);
    }, [coverFile]);
    const addDrafts = (rows) => {
        const prepared = rows.map((row) => {
            const previewUrl = row.file ? URL.createObjectURL(row.file) : '';
            if (previewUrl) objectUrls.current.add(previewUrl);
            return {
                ...row,
                id: crypto.randomUUID(),
                draft: true,
                previewUrl,
                url: row.url || '',
                mimeType: row.mimeType || '',
            };
        });
        setDrafts((current) => [...current, ...prepared]);
    };
    const removeDraft = (id) =>
        setDrafts((current) =>
            current.filter((row) => {
                if (row.id !== id) return true;
                if (row.previewUrl) {
                    URL.revokeObjectURL(row.previewUrl);
                    objectUrls.current.delete(row.previewUrl);
                }
                return false;
            }),
        );
    const previewCore = (event) => {
        event.preventDefault();
        if (!editorDraft || busy) return;
        if (![editorDraft.title, editorDraft.description, editorDraft.location].every((value) => value.trim())) {
            setError('Vui lòng nhập tên, địa điểm và mô tả hoạt động.');
            return;
        }
        if (editorDraft.description.length > 1000) {
            setError('Rút gọn mô tả hoạt động còn tối đa 1.000 ký tự.');
            return;
        }
        if (!(new Date(`${editorDraft.endTime}:00+07:00`) > new Date(`${editorDraft.startTime}:00+07:00`))) {
            setError('Thời gian kết thúc phải sau thời gian bắt đầu.');
            return;
        }
        setCoreDraft({ ...editorDraft });
        setEditorDraft(null);
        setTab('overview');
        setError('');
        setNotice('');
    };
    const saveCore = async (event) => {
        event.preventDefault();
        if (busy || savingCore.current || !coreDraft || !descriptionDraft.ready || activity.sourceApplicationId) return;
        const values = coreDraft;
        if (![values.title, values.description, values.location].every((value) => value.trim())) {
            setError('Vui lòng nhập tên, địa điểm và mô tả hoạt động.');
            return;
        }
        const start = new Date(`${values.startTime}:00+07:00`);
        const end = new Date(`${values.endTime}:00+07:00`);
        if (!(end > start)) {
            setError('Thời gian kết thúc phải sau thời gian bắt đầu.');
            return;
        }
        const payload = {
            expectedVersion: activity.version,
            title: values.title.trim(),
            description: values.description.trim(),
            startTimeUtc: start.toISOString(),
            endTimeUtc: end.toISOString(),
            location: values.location.trim(),
        };
        const fingerprint = JSON.stringify([activity.id, payload]);
        if (coreRequest.current?.fingerprint !== fingerprint) {
            coreRequest.current = { fingerprint, key: crypto.randomUUID() };
        }
        savingCore.current = true;
        setBusy(true);
        setError('');
        setNotice('');
        try {
            const savedFiles = await saveDescriptionFiles(api, 'activity', activity.id, payload.description, descriptionDraft.pending);
            if (savedFiles && alive.current) editorial.update(savedFiles);
            await api.updateActivity(activity.id, payload, coreRequest.current.key);
            await descriptionDraft.finish();
            coreRequest.current = null;
            if (alive.current) {
                setCoreDraft(null);
                setNotice('Đã lưu thông tin hoạt động.');
                result.retry();
            }
        } catch (issue) {
            if (alive.current) setError(issue.message || 'Không thể lưu hoạt động.');
        } finally {
            savingCore.current = false;
            if (alive.current) setBusy(false);
        }
    };
    const saveCover = async (event, selectedFile = coverFile) => {
        event.preventDefault();
        if (!selectedFile || busy) return;
        setCoverFile(selectedFile);
        setBusy(true);
        setError('');
        setNotice('');
        try {
            const url = await api.uploadPublicImage(selectedFile, 'activity-cover', activity.id);
            const updated = await api.updateActivityCoverImage(activity.id, url, activity.version);
            if (alive.current) {
                setCoverOpen(false);
                setCoverFile(null);
                setNotice('Đã lưu ảnh bìa.');
                result.retry();
                return updated.coverImageUrl;
            }
        } catch (issue) {
            if (alive.current)
                setError(
                    issue.status === 404
                        ? 'Máy chủ chưa hỗ trợ lưu ảnh bìa hoạt động. Ảnh mới chưa được lưu.'
                        : issue.message || 'Không thể lưu ảnh bìa.',
                );
            throw issue;
        } finally {
            if (alive.current) setBusy(false);
        }
    };
    const saveResources = async (rows) => {
        if (
            busy ||
            !activity.resourceCapabilities.canManage ||
            rows.some(
                (row) =>
                    !activity.resourceCapabilities.supportedKinds.includes(row.kind) ||
                    (row.file && !activity.resourceCapabilities.canUpload),
            )
        )
            return;
        setBusy(true);
        setError('');
        setNotice('');
        let saved = 0;
        try {
            for (const row of rows) {
                await saveActivityResource(api, activity.id, row);
                if (!alive.current) return;
                removeDraft(row.id);
                saved++;
            }
            setNotice(`Đã lưu ${saved} tài nguyên.`);
        } catch (issue) {
            if (alive.current)
                setError(
                    `${saved ? `Đã lưu ${saved} tài nguyên. ` : ''}${issue.message || 'Không thể lưu tài nguyên còn lại.'}`,
                );
        } finally {
            if (alive.current) {
                setBusy(false);
                if (saved) result.retry();
            }
        }
    };
    if (activity && String(activity.clubId) !== String(workspace.clubId))
        return <PageState status="forbidden" title="Bạn không có quyền quản lý hoạt động này" />;
    if (result.status !== 'populated' && !(activity && !specialist && result.status === 'loading'))
        return (
            <PageState
                status={result.status}
                onRetry={result.retry}
                title={result.status === 'not-found' ? 'Không tìm thấy hoạt động' : undefined}
                description={result.status === 'not-found' ? 'Hoạt động này không tồn tại hoặc không còn khả dụng.' : undefined}
            />
        );
    const recap = canViewRecap && <ClubActivityRecap key={activity.id} api={api} activityId={activity.id} manager={manager} />;
    const listParams = new URLSearchParams(location.search);
    listParams.delete('tab');
    const listUrl = base + '/activities' + (listParams.size ? '?' + listParams : '');
    if (!specialist) return (
        <div className="v2-activity-management-page" data-help-activity-tab={tab}>
            <Link className="v2-text-link" to={listUrl}>← Danh sách hoạt động</Link>
            <PublicActivityProfile key={`${sessionKey}:${activity.id}`} activeTab={tab} onTabChange={setTab}
                refreshing={result.status === 'loading'} workspaceRead workspaceRecap={recap}
                activity={activity} clubCode={workspace.clubCode} sessionKey={sessionKey} api={api} onChanged={result.retry} />
        </div>
    );
    const displayed = {
        ...activity,
        ...(coreDraft || {}),
        clubName: workspace.name,
        coverImageUrl: coverUrl || activity.coverImageUrl,
        startTime: coreDraft ? (coreDraft.startTime ? `${coreDraft.startTime}:00+07:00` : '') : activity.startTime,
        endTime: coreDraft ? (coreDraft.endTime ? `${coreDraft.endTime}:00+07:00` : '') : activity.endTime,
    };
    const changeCore = (key, value) => {
        setEditorDraft((current) => ({ ...current, [key]: value }));
        setError('');
    };

    const canSaveResources =
        activity.resourceCapabilities.canManage &&
        (!drafts.some((row) => row.file && (tab === 'documents' ? row.kind === 'DOCUMENT' : row.kind !== 'DOCUMENT')) ||
            activity.resourceCapabilities.canUpload);
    const tagEditor = canContent && activity.version && (
        <DiscoveryTagEditor
            key={`${activity.id}:${activity.version}`}
            selection={activity.tagSelection}
            activity
            disabled={busy || Boolean(coreDraft || editorDraft || coverFile)}
            onSave={async (tagSelection) => {
                setBusy(true);
                setError('');
                setNotice('');
                try {
                    await api.updateActivityDiscoveryTags(activity.id, tagSelection, activity.version);
                    if (alive.current) {
                        setNotice('Đã lưu tag hoạt động.');
                        result.retry();
                    }
                } finally {
                    if (alive.current) setBusy(false);
                }
            }}
        />
    );

    return (
        <div className="v2-activity-management-page" data-help-activity-tab={tab}>
            <Link className="v2-text-link" to={listUrl}>
                ← Danh sách hoạt động
            </Link>
            {notice && (
                <p className="v2-activity-profile-notice" role="status">
                    {notice}
                </p>
            )}
            {error && !editing && !coverOpen && (
                <p className="v2-activity-profile-error" role="alert">
                    {error}
                </p>
            )}
            {coverFile && !coverOpen && (
                <p className="v2-activity-profile-notice">
                    Ảnh bìa đang được xem trước và chưa lưu.{' '}
                    <button className="v2-button" type="button" onClick={() => setCoverOpen(true)}>
                        Tiếp tục chỉnh ảnh
                    </button>
                </p>
            )}
            <div className="v2-activity-edit-layout">
                <div className="v2-activity-live-preview">
                    <ActivityProfileLayout
                        activity={displayed}
                        api={api}
                        images={activityGalleryImages([...activity.resources, ...drafts], editorial, activity.description)}
                        contest={contest.data}
                        preview={Boolean(coverUrl || coreDraft)}
                        tabs={tabs.filter(([key]) =>
                            (key !== 'attendance' || manager && contest.data?.requiresAttendance !== false) && (key !== 'recap' || canViewRecap) &&
                            (key !== 'recruitment' || showRecruitment) && (key !== 'rewards' || manager) &&
                            (key !== 'contest' || isContest)
                        )}
                        tab={tab}
                        onTabChange={(next) => {
                            if (next === 'assignments' || next === 'recruitment') staffing.retry();
                            setTab(next);
                        }}
                        actions={
                            <>
                                {activity.isPublished === true && (
                                    <Link
                                        className="v2-button"
                                        to={`/activities/${activity.id}`}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                    >
                                        <Eye size={15} />
                                        Xem trang công khai
                                    </Link>
                                )}
                                <button
                                    className="v2-button v2-button--primary"
                                    type="button"
                                    onClick={() => {
                                        setError('');
                                        setNotice('');
                                        setEditorDraft({ ...(coreDraft || coreFields(activity)) });
                                        setTab('overview');
                                    }}
                                    disabled={!canContent || busy || Boolean(activity.sourceApplicationId)}
                                >
                                    <Pencil size={15} />
                                    Chỉnh sửa
                                </button>
                            </>
                        }
                        beforeTabs={
                            <>
                                <ActivityOperationsBar
                                    api={api}
                                    activity={activity}
                                    manager={manager}
                                    access={clubAccess.find((item) => String(item.clubId) === String(activity.clubId))}
                                    busy={busy}
                                    visibilityDisabled={Boolean(coreDraft || editorDraft)}
                                    hasUnsavedContent={Boolean(coreDraft || editorDraft || coverFile || drafts.length)}
                                    onChanged={result.retry}
                                />
                                {manager && activity.sourceApplicationId && (
                                    <ActivityRescheduleControl key={activity.id} api={api} activity={activity} />
                                )}
                            </>
                        }
                        coverAction={
                            <button
                                className="v2-button"
                                type="button"
                                onClick={() => {
                                    setError('');
                                    setCoverOpen(true);
                                }}
                                disabled={busy || !canContent}
                            >
                                <Camera size={15} />
                                Đổi ảnh bìa
                            </button>
                        }
                    >
                        {tab === 'overview' && <ActivityOverview activity={displayed} editorial={coreDraft
                            ? { ...editorial, descriptionFiles: [...descriptionDraft.pending, ...editorial.descriptionFiles] } : editorial}
                            tagEditor={tagEditor}
                            onEdit={editorial.data?.canEdit ? () => setEditingContent(true) : undefined} />}
                        {tab === 'contest' && <ActivityContest key={activity.id} api={api} activityId={activity.id}
                            clubId={activity.clubId} contest={contest} settings={canContent} />}
                        {tab === 'rewards' && manager && (
                            <div className="club-reward-activity-stack">
                                {Number(activity.clubId) > 0 && <div className="v2-activity-profile-panel">
                                    <ClubRewardPlacements key={`${sessionKey}:${activity.id}`} api={api} clubId={activity.clubId}
                                        clubCode={workspace.clubCode} activityId={activity.id} allowManage />
                                </div>}
                                <CertificateDefinitions key={activity.id} api={api} activityId={activity.id} />
                            </div>
                        )}
                        {tab === 'recap' && recap}
                        {['documents', 'media'].includes(tab) && (
                            <>
                                <ActivityResourceEditor
                                    key={tab}
                                    kind={tab === 'documents' ? 'DOCUMENT' : 'MEDIA'}
                                    resources={activity.resources}
                                    editorial={editorial}
                                    description={activity.description}
                                    drafts={drafts}
                                    onAdd={addDrafts}
                                    onRemove={removeDraft}
                                    onSave={saveResources}
                                    canSave={canSaveResources}
                                    capabilities={activity.resourceCapabilities}
                                    busy={busy}
                                />
                                {activity.resourceCapabilities.canManage && (
                                    <ActivityResourceManagement
                                        key={activity.id}
                                        api={api}
                                        activityId={activity.id}
                                        resources={activity.resources}
                                        onChanged={result.retry}
                                    />
                                )}
                            </>
                        )}
                        {manager && activity.usesCampusOperations && tab === 'assignments' && (
                            <CampusActivityOperations key={`campus-duties-${activity.id}`}
                                api={api} activityId={activity.id} mode="assignments" onActivityChanged={result.retry} />
                        )}
                        {(tab === 'recruitment' || (tab === 'assignments' && (!manager || !activity.usesCampusOperations || staffing.data))) && (
                            <ActivityStaffingPanel
                                key={`${sessionKey}:${activity.id}:${tab}`}
                                activityId={activity.id}
                                mode={tab}
                                manager={manager}
                                manageStaffing={canStaff}
                                staffing={staffing}
                                contactPoint={activity.contactPoint}
                                onChanged={result.retry}
                            />
                        )}
                        {manager && tab === 'attendance' && contest.data?.requiresAttendance !== false && (
                            <>
                                {activity.usesCampusOperations && <CampusActivityOperations key={`campus-${activity.id}-${activity.version}`}
                                    api={api} activityId={activity.id} />}
                                <div className="v2-activity-profile-panel">
                                    <ActivitySessionManagement key={`${sessionKey}:${activity.id}`} activity={activity} onChanged={result.retry} />
                                </div>
                            </>
                        )}
                    </ActivityProfileLayout>
                    {editingContent && editorial.data?.canEdit && <EditorialEditor editorial={editorial}
                        fallback={activity.description} onClose={() => setEditingContent(false)} />}
                    {coreDraft && (
                        <div className="v2-activity-preview-pending" aria-busy={busy}>
                            <div role="status">
                                <strong>Bản xem trước chưa lưu</strong>
                                <p>Kiểm tra nội dung bên trên trước khi lưu thay đổi.</p>
                            </div>
                            <div className="v2-activity-preview-pending-actions">
                                <button
                                    className="v2-button"
                                    type="button"
                                    disabled={busy}
                                    onClick={() => {
                                        setCoreDraft(null);
                                        setError('');
                                        setNotice('');
                                    }}
                                >
                                    Hủy
                                </button>
                                <button
                                    className="v2-button v2-button--primary"
                                    type="button"
                                    disabled={busy}
                                    onClick={saveCore}
                                >
                                    {busy ? 'Đang lưu…' : 'Lưu thay đổi'}
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            </div>
            {editing && (
                <V2Modal
                    title="Chỉnh sửa hoạt động"
                    wide
                    onClose={() => {
                        if (!busy) {
                            setEditorDraft(null);
                            setError('');
                        }
                    }}
                >
                    <form className="v2-activity-edit-form" onSubmit={previewCore}>
                        <fieldset disabled={busy}>
                            <div className="v2-activity-edit-field">
                                <label htmlFor="activity-edit-title">Tên hoạt động</label>
                                <input
                                    id="activity-edit-title"
                                    name="title"
                                    value={editorDraft.title}
                                    onChange={(event) => changeCore('title', event.target.value)}
                                    required
                                    maxLength={120}
                                />
                            </div>
                            <div className="v2-activity-edit-pair">
                                <div className="v2-activity-edit-field">
                                    <label htmlFor="activity-edit-startTime">Bắt đầu (giờ Việt Nam)</label>
                                    <input
                                        id="activity-edit-startTime"
                                        name="startTime"
                                        type="datetime-local"
                                        value={editorDraft.startTime}
                                        onChange={(event) => changeCore('startTime', event.target.value)}
                                        required
                                    />
                                </div>
                                <div className="v2-activity-edit-field">
                                    <label htmlFor="activity-edit-endTime">Kết thúc (giờ Việt Nam)</label>
                                    <input
                                        id="activity-edit-endTime"
                                        name="endTime"
                                        type="datetime-local"
                                        value={editorDraft.endTime}
                                        onChange={(event) => changeCore('endTime', event.target.value)}
                                        required
                                    />
                                </div>
                            </div>
                            <div className="v2-activity-edit-field">
                                <label htmlFor="activity-edit-location">Địa điểm</label>
                                <input
                                    id="activity-edit-location"
                                    name="location"
                                    value={editorDraft.location}
                                    onChange={(event) => changeCore('location', event.target.value)}
                                    required
                                    maxLength={255}
                                />
                            </div>
                            <div className="v2-activity-edit-field">
                                <RichDescriptionField id="activity-edit-description" label="Mô tả"
                                    value={editorDraft.description} maxLength={1000} required disabled={busy} draft={descriptionDraft} editorial={editorial}
                                    onChange={(value) => changeCore('description', value)} />
                            </div>
                            {error && (
                                <p className="v2-activity-profile-error" role="alert">
                                    {error}
                                </p>
                            )}
                            <footer>
                                <button
                                    className="v2-button"
                                    type="button"
                                    onClick={() => {
                                        setEditorDraft(null);
                                        setError('');
                                        setNotice('');
                                    }}
                                    disabled={busy}
                                >
                                    Hủy
                                </button>
                                <button className="v2-button v2-button--primary" disabled={busy}>
                                    Xem trước
                                </button>
                            </footer>
                        </fieldset>
                    </form>
                </V2Modal>
            )}
            {coverOpen && (
                <CoverImageModal
                    kind="activity"
                    identity={activity.id}
                    storageKey={
                        user?.id != null ? `clubhub:v2:graphic-banner:${user.id}:activity:${activity.id}` : null
                    }
                    title="Ảnh bìa hoạt động"
                    value={activity.coverImageUrl}
                    file={coverFile}
                    onChange={setCoverFile}
                    saving={busy}
                    error={error}
                    onClose={() => {
                        if (!busy) {
                            setCoverOpen(false);
                            setCoverFile(null);
                        }
                    }}
                    onSave={saveCover}
                />
            )}
        </div>
    );
}
