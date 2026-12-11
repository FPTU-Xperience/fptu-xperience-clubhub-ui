import { clubCapability } from '../../../../services/club-capabilities';
import { useWorkspaceSemester } from '../WorkspaceSemesterContext';
import { useEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import { useAuth } from '../../../../context/AuthContext';
import ClubPagePreview from './club-page/ClubPagePreview';
import ClubPageInfoModal from './club-page/ClubPageInfoModal';
import ClubPageImageModal from './club-page/ClubPageImageModal';
import './ClubPageTab.scss';
import { useEntityMedia } from '../../../../components/media/EntityMediaContext';
import { subscribePublicMediaSaved } from '../../../../services/public-media-sync';
import { clubSchedulePayload } from './club-page/club-schedule-data';
import { useEditorialContent } from '../../../../components/v2/common/EditorialContent';
import { saveDescriptionFiles, useDescriptionDraft } from '../../../../components/v2/common/description-attachments';
import { DiscoveryTagEditor } from '../../../../components/v2/DiscoveryTagFields';

function useImagePreview(file, savedUrl) {
    const [preview, setPreview] = useState(null);
    useEffect(() => {
        if (!file) {
            setPreview(null);
            return undefined;
        }
        const url = URL.createObjectURL(file);
        setPreview({ file, url });
        return () => URL.revokeObjectURL(url);
    }, [file]);
    return preview?.file === file ? preview?.url || savedUrl : savedUrl;
}

export default function ClubPageTab({ manager = false, workspace }) {
    const clubId = workspace?.clubId;
    const { api, user, clubAccess } = useAuth();
    const sessionKey = user?.id || user?.email || 'anonymous';
    const editorial = useEditorialContent(api, 'club', clubId, sessionKey);
    const descriptionDraft = useDescriptionDraft(`clubhub-description:${sessionKey}:club:${clubId}`);
    const { semester } = useWorkspaceSemester();
    const [clubRecord, setClub] = useState(null);
    const club = useEntityMedia('club', clubRecord);
    const [profileDraft, setProfileDraft] = useState(null);
    const [imageFile, setImageFile] = useState(null);
    const [editor, setEditor] = useState(null);
    const [saving, setSaving] = useState(false);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const [modalError, setModalError] = useState('');
    const [attempt, setAttempt] = useState(0);
    const requestVersion = useRef(0);
    const logo = useImagePreview(editor === 'logo' ? imageFile : null, club?.logoUrl);
    const cover = useImagePreview(editor === 'cover' ? imageFile : null, club?.coverImageUrl);
    const scope = clubAccess?.find(item => String(item.clubId) === String(workspace?.clubId));
    const canText = manager || clubCapability(scope, 'club.profile.write');
    const canMedia = manager || clubCapability(scope, 'club.media.write');
    const imageEditor = editor === 'logo' || editor === 'cover';
    const previewClub = club ? {
        ...club,
        ...profileDraft,
        schedule: Object.hasOwn(profileDraft ?? {}, 'scheduleLabel') ? null : club.schedule,
    } : null;

    useEffect(() => {
        const version = ++requestVersion.current;
        setClub(null);
        setProfileDraft(null);
        setEditor(null);
        setImageFile(null);
        setError('');
        setNotice('');
        setModalError('');
        setLoading(true);
        setSaving(false);
        if (!clubId) {
            setLoading(false);
            return undefined;
        }
        api.getClub(clubId)
            .then((data) => {
                if (version === requestVersion.current) setClub(data);
            })
            .catch((issue) => {
                if (version === requestVersion.current) setError(issue?.message || 'Không thể tải thông tin CLB.');
            })
            .finally(() => {
                if (version === requestVersion.current) setLoading(false);
            });
        return () => {
            requestVersion.current++;
        };
    }, [api, clubId, attempt, semester?.id]);

    useEffect(
        () =>
            subscribePublicMediaSaved('club', (signal) => {
                if (signal.id !== String(clubId)) return;
                const version = requestVersion.current;
                api.getClub(clubId)
                    .then((data) => {
                        if (version === requestVersion.current) setClub(data);
                    })
                    .catch(() => {
                        /* Retain the acknowledged media and current editor on refresh failure. */
                    });
            }),
        [api, clubId],
    );

    const openEditor = (section) => {
        if (!(section === 'logo' || section === 'cover' ? canMedia : canText) || saving) return;
        setImageFile(null);
        setModalError('');
        setNotice('');
        setEditor(section);
    };
    const closeEditor = () => {
        if (saving) return;
        setEditor(null);
        setImageFile(null);
        setModalError('');
    };
    const saveImage = async (event, selectedFile = imageFile) => {
        event.preventDefault();
        if (!canMedia || saving || !selectedFile || !imageEditor) return;
        const version = requestVersion.current;
        const field = editor === 'logo' ? 'logoUrl' : 'coverImageUrl';
        const label = editor === 'logo' ? 'logo' : 'ảnh bìa';
        setImageFile(selectedFile);
        setSaving(true);
        setModalError('');
        try {
            const url = await api.uploadPublicImage(
                selectedFile,
                editor === 'logo' ? 'club-logo' : 'club-cover',
                clubId,
            );
            if (version !== requestVersion.current) return;
            const images = { [field]: url, expectedVersion: club.version };
            const updated = await api.updateClubPublicImages(clubId, images);
            if (version !== requestVersion.current) return;
            setClub((current) => ({ ...current, ...images, ...(updated || {}) }));
            setImageFile(null);
            setEditor(null);
            setNotice(`Đã cập nhật ${label} CLB.`);
            return updated[field];
        } catch (issue) {
            if (version !== requestVersion.current) return;
            setModalError(
                issue?.status === 404
                    ? 'Máy chủ chưa hỗ trợ lưu ảnh CLB. Ảnh đã chọn được giữ để bạn thử lại.'
                    : issue?.message || 'Không thể lưu ảnh. Vui lòng thử lại.',
            );
            throw issue;
        } finally {
            if (version === requestVersion.current) setSaving(false);
        }
    };
    const previewInfo = (fields) => {
        if (!canText || saving || !club) return;
        setProfileDraft(fields);
        setEditor(null);
        setError('');
        setNotice('');
        setModalError('');
    };
    const cancelPreview = () => {
        if (saving) return;
        setProfileDraft(null);
        setError('');
        setNotice('');
    };
    const saveInfo = async () => {
        if (!canText || saving || !club || !profileDraft || !descriptionDraft.ready) return;
        const fields = profileDraft;
        const version = requestVersion.current;
        setSaving(true);
        setError('');
        setNotice('');
        try {
            const payload = { ...fields, expectedVersion: club.version };
            if (Object.hasOwn(fields, 'advisorNeeded')) payload.advisorNeeded = fields.advisorNeeded === 'true';
            if (Object.hasOwn(fields, 'scheduleLabel')) {
                payload.schedule = clubSchedulePayload(fields.scheduleLabel, semester);
                delete payload.scheduleLabel;
            }
            if (Object.hasOwn(fields, 'description')) {
                const savedFiles = await saveDescriptionFiles(api, 'club', clubId, fields.description, descriptionDraft.pending);
                if (version !== requestVersion.current) return;
                if (savedFiles) editorial.update(savedFiles);
            }
            const updated = await api.updateClubPublicProfile(clubId, payload);
            if (version !== requestVersion.current) return;
            setClub((current) => ({ ...current, ...fields, ...(updated || {}) }));
            setProfileDraft(null);
            if (Object.hasOwn(fields, 'description')) await descriptionDraft.finish();
            setNotice('Đã cập nhật thông tin trang CLB.');
        } catch (issue) {
            if (version !== requestVersion.current) return;
            setError(
                issue?.status === 404 || issue?.status === 405
                    ? 'Máy chủ chưa hỗ trợ lưu thông tin trang CLB cho ban điều hành. Nội dung đã nhập được giữ để bạn thử lại.'
                    : issue?.status === 403
                      ? 'Bạn không có quyền cập nhật thông tin của CLB này.'
                      : issue?.message || 'Không thể lưu thông tin CLB. Vui lòng thử lại.',
            );
        } finally {
            if (version === requestVersion.current) setSaving(false);
        }
    };

    const tagEditor = canText && club?.version && (
        <DiscoveryTagEditor
            key={`${clubId}:${club.version}`}
            selection={club.tagSelection}
            disabled={saving || Boolean(editor || profileDraft)}
            onSave={async (tagSelection) => {
                const version = requestVersion.current;
                setSaving(true);
                setNotice('');
                try {
                    const updated = await api.updateClubPublicProfile(clubId, {
                        tagSelection,
                        expectedVersion: club.version,
                    });
                    if (version !== requestVersion.current) return;
                    setClub((current) => ({ ...current, ...updated }));
                    setNotice('Đã lưu tag CLB.');
                } finally {
                    if (version === requestVersion.current) setSaving(false);
                }
            }}
        />
    );

    return (
        <section className="v2-workspace-section v2-club-page-editor">
            <header>
                <div>
                    <span className="v2-eyebrow">KHÔNG GIAN CLB</span>
                    <h1>Trang CLB</h1>
                    <p>Xem trước trang giới thiệu và chỉnh sửa thông tin CLB ngay tại đây.</p>
                </div>
            </header>
            {loading && (
                <div className="club-page-message" role="status">
                    Đang tải trang CLB…
                </div>
            )}
            {error && (
                <div className="club-page-message is-error" role="alert">
                    {error}
                    {!club && !loading && (
                        <button type="button" onClick={() => setAttempt((value) => value + 1)}>
                            Thử lại
                        </button>
                    )}
                </div>
            )}
            {notice && (
                <div className="club-page-message is-success" role="status">
                    <Check size={18} aria-hidden="true" />
                    {notice}
                </div>
            )}
            {club && (
                <ClubPagePreview
                    api={api}
                    sessionKey={sessionKey}
                    editorial={editorial}
                    tagEditor={tagEditor}
                    pendingDescriptionFiles={profileDraft ? descriptionDraft.pending : undefined}
                    club={{ ...previewClub, name: previewClub.name || workspace?.name }}
                    logo={logo}
                    cover={cover}
                    manager={canText}
                    rewardPermissions={{ canManage: manager || clubCapability(scope, 'event.content.write'), certificates: manager }}
                    canMedia={canMedia}
                    disabled={saving}
                    onEdit={openEditor}
                />
            )}
            {canText && profileDraft && (
                <div className="club-page-pending" aria-busy={saving}>
                    <div role="status">
                        <strong>Bản xem trước chưa lưu</strong>
                        <p>Kiểm tra nội dung bên trên trước khi lưu thay đổi.</p>
                    </div>
                    <div className="club-page-pending-actions">
                        <button type="button" className="v2-button" onClick={cancelPreview} disabled={saving}>
                            Hủy
                        </button>
                        <button
                            type="button"
                            className="v2-button v2-button--primary"
                            onClick={saveInfo}
                            disabled={saving}
                        >
                            {saving ? 'Đang lưu…' : 'Lưu thay đổi'}
                        </button>
                    </div>
                </div>
            )}
            {canMedia && club && imageEditor && (
                <ClubPageImageModal
                    kind={editor}
                    clubName={club.name || workspace?.name || workspace?.clubName}
                    clubIdentity={club.id ?? club.name}
                    graphicStorageKey={user?.id != null ? `clubhub:v2:graphic-banner:${user.id}:club:${clubId}` : null}
                    value={editor === 'logo' ? club.logoUrl : club.coverImageUrl}
                    file={imageFile}
                    onChange={(file) => {
                        setImageFile(file);
                        setModalError('');
                    }}
                    saving={saving}
                    error={modalError}
                    onClose={closeEditor}
                    onSave={saveImage}
                />
            )}
            {canText && club && editor && !imageEditor && (
                <ClubPageInfoModal
                    api={api}
                    club={previewClub}
                    saving={saving}
                    error={modalError}
                    onClose={closeEditor}
                    onPreview={previewInfo}
                    descriptionDraft={descriptionDraft}
                    editorial={editorial}
                />
            )}
        </section>
    );
}
