import { useEffect, useMemo, useRef, useState } from 'react';
import ActivityCertificates, {
    FEATURED_CERTIFICATE_LIMIT,
    useCertificateDisplay,
} from '../../../components/v2/activity-detail/ActivityCertificates';
import { Camera, Eye, Image as ImageIcon, LockKeyhole, Pencil, ShieldCheck, Info, Undo2 } from 'lucide-react';
import PageState from '../../../components/v2/PageState';
import { ProfileOverviewStats, ProfileSidebar, ProfileTabs, useProfileTabs } from './ProfileSections';
import ProfileHeader from './ProfileHeader';
import PublicProfileView from './PublicProfileView';
import { ProfileRadar } from './ProfileExperienceCharts';
import ProfilePersonalInfo from './ProfilePersonalInfo';
import ProfileAvatarModal from './ProfileAvatarModal';
import { previewProfile, toSharedProfile, useProfileMemberships } from '../profile-data';
import EditProfileModal from './EditProfileModal';
import ProfileCoverModal from './ProfileCoverModal';
import ProfileSettings from './ProfileSettings';
import ProfileJourney from './ProfileJourney';
import './ProfilePage.scss';
import { profileTitleLabel, useProfileExperience } from '../../../services/profile-experience.js';
import { experienceIndexValues } from '../../../services/experience-index-values.js';
import { artworkEditorProfile } from '../../../services/profile-artwork.js';

export default function ProfilePage({ user, sessionKey, api, profileImages, profileResult: result }) {
    const certificateDisplay = useCertificateDisplay(api, sessionKey);
    const featuredStorageKey = `clubhub:v2:featured-certificates:${sessionKey}`;
    const initialFeatured = useMemo(() => {
        if (!sessionKey) return [];
        try {
            const value = JSON.parse(localStorage.getItem(featuredStorageKey));
            return Array.isArray(value)
                ? [...new Set(value.filter((id) => typeof id === 'string'))].slice(0, FEATURED_CERTIFICATE_LIMIT)
                : [];
        } catch {
            return [];
        }
    }, [featuredStorageKey, sessionKey]);
    const [featured, setFeatured] = useState(null);
    const featuredIds = featured?.key === featuredStorageKey ? featured.ids : initialFeatured;
    const toggleFeatured = (id) => {
        const next = featuredIds.includes(id) ? featuredIds.filter((current) => current !== id) : [...featuredIds, id];
        if (!sessionKey || next.length > FEATURED_CERTIFICATE_LIMIT) return;
        localStorage.setItem(featuredStorageKey, JSON.stringify(next));
        setFeatured({ key: featuredStorageKey, ids: next });
    };
    const { images, error: imageError, saveImage } = profileImages;
    const [shared, setShared] = useState(false);
    const { tabs, tab, selectTab } = useProfileTabs();
    const [editing, setEditing] = useState(false);
    const [imageModal, setImageModal] = useState('');
    const [coverBadge, setCoverBadge] = useState(null);
    const openCoverBadge = ({ id, title, badgePng }) => {
        setCoverBadge({ id, title, badgePng });
        setImageModal('cover');
    };
    const [profileDraft, setProfileDraft] = useState(null);
    const [saving, setSaving] = useState(false);
    const [saveError, setSaveError] = useState('');
    const [notice, setNotice] = useState('');
    const saveLock = useRef(false);
    const sessionRef = useRef(sessionKey);
    sessionRef.current = sessionKey;
    useEffect(() => {
        setProfileDraft(null);
        setEditing(false);
        setImageModal('');
        setCoverBadge(null);
        setSaveError('');
        setNotice('');
    }, [sessionKey]);
    const memberships = useProfileMemberships(api, sessionKey);
    const experience = useProfileExperience(api, user?.id, sessionKey);
    const indices = experienceIndexValues(experience.radar?.value, user?.id);
    const staged = result.data && profileDraft ? previewProfile(result.data, profileDraft) : result.data;
    const data = staged;
    const showCertificates = Boolean(data && !shared && tab === 'certificates');
    useEffect(() => {
        if (showCertificates) document.getElementById('profile-certificates')?.scrollIntoView({ block: 'start' });
    }, [showCertificates]);
    const saveChanges = async () => {
        if (saveLock.current || !profileDraft) return;
        const session = sessionKey;
        saveLock.current = true;
        setSaving(true);
        setSaveError('');
        try {
            await result.save(profileDraft);
            if (sessionRef.current !== session) return;
            setProfileDraft(null);
            setNotice('Đã lưu hồ sơ trên tài khoản.');
        } catch (issue) {
            if (sessionRef.current === session) setSaveError(issue.message || 'Không thể lưu hồ sơ.');
        } finally {
            saveLock.current = false;
            setSaving(false);
        }
    };
    const saveSelectedImage = async ({
        file,
        preset,
        shape,
        shapeTransform,
        shapeHsl,
        shapeUsePalette,
        backgroundColor,
        backgroundPaint,
        coverText,
        frame,
        avatarMode,
        avatarDesign,
        frameUsePalette,
        artworkDraft,
    }) => {
        if (imageModal === 'avatar') {
            if (file) {
                await saveImage(
                    'avatar',
                    file,
                    {
                        avatarFrame: frame,
                        avatarMode,
                        avatarDesign,
                        avatarFrameUsePalette: frameUsePalette,
                    },
                    artworkDraft,
                );
                return;
            }
            await result.save({ avatarFrame: frame, avatarMode, avatarDesign, avatarFrameUsePalette: frameUsePalette });
        } else if (imageModal === 'cover') {
            if (file) {
                await saveImage(
                    'cover',
                    file,
                    {
                        coverPreset: preset,
                        coverShape: shape,
                        coverShapeTransform: shapeTransform,
                        coverShapeHsl: shapeHsl,
                        coverShapeUsePalette: shapeUsePalette,
                        coverBackgroundColor: backgroundColor,
                        coverBackgroundPaint: backgroundPaint,
                        coverText,
                    },
                    artworkDraft,
                );
                return;
            }
            await result.save({
                coverPreset: preset,
                coverShape: shape,
                coverShapeTransform: shapeTransform,
                coverShapeHsl: shapeHsl,
                coverShapeUsePalette: shapeUsePalette,
                coverBackgroundColor: backgroundColor,
                coverBackgroundPaint: backgroundPaint,
                coverText,
            });
        }
    };

    if (result.status !== 'populated') {
        return (
            <div className="v2-public-content v2-profile-page">
                <PageState
                    status={result.status}
                    onRetry={result.retry}
                    title={result.status === 'empty' ? 'Hồ sơ đang chờ bạn' : undefined}
                >
                    {null}
                </PageState>
            </div>
        );
    }

    const draftControls = (
        <>
            {profileDraft && (
                <footer className="v2-profile-save-bar">
                    <p role="status">Đang xem trước thay đổi, chưa lưu.</p>
                    <button
                        type="button"
                        className="v2-button"
                        disabled={saving}
                        onClick={() => {
                            setProfileDraft(null);
                            setSaveError('');
                        }}
                    >
                        Hủy
                    </button>
                    <button
                        type="button"
                        className="v2-button v2-button--primary"
                        disabled={saving}
                        onClick={saveChanges}
                    >
                        {saving ? 'Đang lưu…' : 'Lưu thay đổi'}
                    </button>
                </footer>
            )}
            {saveError && (
                <p className="v2-profile-form-error" role="alert">
                    {saveError}
                </p>
            )}
            {notice && <p role="status">{notice}</p>}
        </>
    );

    const radar = experience.radar?.value;
    const title = profileTitleLabel(radar?.profileTitle);
    const semester = radar?.semesterId || radar?.semesterCode;
    const overview = {
        eriNote: indices ? 'Độ giàu trải nghiệm · thang 0–130' : experience.radarError || 'Đang tải chỉ số trải nghiệm',
        clubCount: memberships.status === 'ready' ? memberships.data.length : undefined,
        clubNote: 'Danh sách đã duyệt từ hệ thống',
        activityCount: memberships.activityCount,
        activityNote:
            memberships.activityCount != null
                ? 'Hoạt động có điểm danh đã xác minh'
                : memberships.status === 'loading'
                  ? 'Đang tải số hoạt động'
                  : 'Chưa có số hoạt động đã xác minh',
        radarNote: radar
            ? `Radar chính thức · học kỳ ${semester}`
            : experience.radarError || 'Đang tải radar chính thức…',
    };

    if (shared) {
        const publicProfile = toSharedProfile(data);
        return (
            <PublicProfileView
                key={sessionKey}
                profile={publicProfile.profile}
                academic={publicProfile.academic}
                images={images}
                appearance={certificateDisplay.data}
                accountName={user.name || user.fullName}
                memberships={memberships}
                overview={overview}
                editing={editing || saving || Boolean(profileDraft)}
                preview
                footer={draftControls}
                actions={
                    <button className="v2-button" type="button" onClick={() => setShared(false)}>
                        <Undo2 size={16} /> Về hồ sơ cá nhân
                    </button>
                }
                status={
                    imageError && (
                        <p className="v2-profile-form-error" role="alert">
                            {imageError}
                        </p>
                    )
                }
            />
        );
    }

    return (
        <div
            className="v2-public-content v2-personal-page v2-profile-page"
            data-guide-editing={editing || saving || Boolean(profileDraft)}
        >
            <ProfileHeader
                profile={data.profile}
                academic={data.academic}
                images={images}
                appearance={certificateDisplay.data}
                showAcademicPlaceholder
                coverAction={
                    <button
                        className="v2-profile-cover-edit"
                        type="button"
                        disabled={saving || !!profileDraft}
                        onClick={() => setImageModal('cover')}
                    >
                        <ImageIcon size={16} /> Đổi ảnh bìa
                    </button>
                }
                avatarAction={
                    <button
                        type="button"
                        className="v2-profile-avatar-edit"
                        aria-label="Đổi ảnh đại diện"
                        disabled={saving || !!profileDraft}
                        onClick={() => setImageModal('avatar')}
                    >
                        <Camera size={17} />
                    </button>
                }
                actions={
                    <>
                        <button className="v2-button" type="button" onClick={() => setShared(true)}>
                            <Eye size={16} /> Xem dưới view công khai
                        </button>
                        <button
                            className="v2-button v2-button--primary"
                            type="button"
                            disabled={saving}
                            onClick={() => {
                                setEditing(true);
                                setNotice('');
                            }}
                        >
                            <Pencil size={16} /> Chỉnh sửa
                        </button>
                    </>
                }
            />
            {imageError && (
                <p className="v2-profile-form-error" role="alert">
                    {imageError}
                </p>
            )}
            {!data.profile.artwork?.cover && (data.profile.coverPreset !== 'default' || data.profile.coverShape !== 'petals' || data.profile.coverText?.title !== 'Make your time') && (
                <p role="status">Thiết kế ảnh bìa cũ còn trên thiết bị này. Mở “Đổi ảnh bìa” và lưu để đồng bộ thiết kế lên tài khoản.</p>
            )}
            <div className="v2-profile-columns v2-profile-columns--single">
                <div className="v2-profile-main">
                    <ProfileTabs tabs={tabs} tab={tab} selectTab={selectTab} />
                    {tab === 'overview' ? (
                        <>
                            <ProfilePersonalInfo profile={data.profile} accountName={user.name || user.fullName} />
                            <ProfileOverviewStats
                                {...overview}
                                eri={indices?.eri.toLocaleString('vi-VN', { maximumFractionDigits: 2 })}
                                title={title || undefined}
                                titleNote={
                                    title
                                        ? semester
                                            ? `Học kỳ ${semester}`
                                            : 'Danh hiệu từ hệ thống'
                                        : experience.loading
                                          ? 'Đang tải danh hiệu'
                                          : 'Chưa có danh hiệu'
                                }
                            />
                            <section className="v2-profile-panel v2-profile-experience">
                                <div>
                                    <h2>Hành trình của bạn không chỉ được đo bằng điểm số.</h2>
                                    <p>{overview.radarNote}</p>
                                </div>
                                {experience.radar && (
                                    <ProfileRadar
                                        axes={experience.radar.axes}
                                        realWorldScore={experience.radar.realWorldScore}
                                    />
                                )}
                            </section>
                            <ActivityCertificates
                                key={sessionKey}
                                api={api}
                                display={certificateDisplay}
                                viewAllTo="?tab=certificates"
                                featuredIds={featuredIds}
                            />
                            <ProfileSidebar
                                key={sessionKey}
                                profile={data.profile}
                                accountName={user.name || user.fullName}
                                memberships={memberships}
                                membershipsOnly
                            />
                        </>
                    ) : tab === 'certificates' ? (
                        <div id="profile-certificates">
                            <ActivityCertificates
                                key={sessionKey}
                                api={api}
                                display={certificateDisplay}
                                showAll
                                featuredIds={featuredIds}
                                onToggleFeatured={toggleFeatured}
                                onCoverBadge={openCoverBadge}
                                coverBadgeDisabled={saving || Boolean(profileDraft)}
                            />
                        </div>
                    ) : tab === 'settings' ? (
                        <ProfileSettings key={sessionKey} api={api} />
                    ) : (
                        <ProfileJourney
                            key={sessionKey}
                            api={api}
                            userId={user.id}
                            coverBadgeDisabled={saving || Boolean(profileDraft)}
                            onCoverBadge={openCoverBadge}
                        />
                    )}
                </div>
            </div>
            {draftControls}
            {editing && (
                <EditProfileModal
                    snapshot={staged}
                    onClose={() => setEditing(false)}
                    onPreview={(patch) => {
                        setProfileDraft(patch);
                        setEditing(false);
                        setSaveError('');
                    }}
                />
            )}
            {imageModal === 'cover' && (
                <ProfileCoverModal
                    user={user}
                    profile={artworkEditorProfile(data.profile, 'cover')}
                    version={data.version}
                    savedImage={
                        data.profile.artwork?.cover?.editor?.client === 'web'
                            ? data.profile.artwork.cover.sourceUrl
                            : images.cover
                    }
                    activityBadge={coverBadge}
                    certificateDisplay={certificateDisplay}
                    onClose={() => {
                        setImageModal('');
                        setCoverBadge(null);
                    }}
                    onSave={saveSelectedImage}
                />
            )}
            {imageModal === 'avatar' && (
                <ProfileAvatarModal
                    user={user}
                    images={{
                        ...images,
                        avatar:
                            data.profile.artwork?.avatar?.editor?.client === 'web'
                                ? data.profile.artwork.avatar.sourceUrl
                                : images.avatar,
                    }}
                    profile={artworkEditorProfile(data.profile, 'avatar')}
                    version={data.version}
                    onClose={() => setImageModal('')}
                    onSave={saveSelectedImage}
                />
            )}
        </div>
    );
}
