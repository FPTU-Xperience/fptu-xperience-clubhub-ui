import { useEffect, useMemo, useRef, useState } from 'react';
import ActivityCertificates, { FEATURED_CERTIFICATE_LIMIT, useCertificateDisplay } from '../../../components/v2/activity-detail/ActivityCertificates';
import {
    Award,
    BookOpen,
    Camera,
    Eye,
    BookOpenText,
    FolderOpen,
    GraduationCap,
    Image as ImageIcon,
    LayoutGrid,
    LockKeyhole,
    MapPin,
    Pencil,
    ShieldCheck,
    Settings,
    Sparkles,
    Info,
    Undo2,
} from 'lucide-react';
import PageState from '../../../components/v2/PageState';
import DetailTabBar from '../../../components/v2/common/DetailTabBar';
import ProfileAvatar from './ProfileAvatar';
import ProfileAvatarModal from './ProfileAvatarModal';
import { previewProfile, toSharedProfile, useProfileMemberships } from '../profile-data';
import { campusLabel } from '../profile-options';
import EditProfileModal from './EditProfileModal';
import ProfileCoverModal from './ProfileCoverModal';
import ProfileCoverArt from './ProfileCoverArt';
import ProfileClubLogo from './ProfileClubLogo';
import ProfileSettings from './ProfileSettings';
import ProfileJourney from './ProfileJourney';
import './ProfilePage.scss';
import { useSearchParams } from 'react-router-dom';
import { useProfileExperience } from '../../../services/profile-experience.js';
import { experienceIndexValues } from '../../../services/experience-index-values.js';

const pillarLabels = ['Học tập', 'Nghiên cứu', 'Quốc tế', 'Thể thao & văn hóa', 'Cộng đồng', 'Khởi nghiệp'];
const profileTabs = [
    { id: 'overview', label: 'Tổng quan', icon: LayoutGrid },
    { id: 'journey', label: 'Hành trình', icon: BookOpenText },
    { id: 'certificates', label: 'Chứng chỉ', icon: Award },
    { id: 'settings', label: 'Cài đặt', icon: Settings },
];

function Radar({ pillars }) {
    const values = pillars?.current || Array(6).fill(0);
    const previous = pillars?.previous || Array(6).fill(0);
    const point = (index, radius) => [
        160 + Math.sin((index * Math.PI) / 3) * radius,
        137 - Math.cos((index * Math.PI) / 3) * radius,
    ];
    const polygon = (items) => items.map((value, index) => point(index, value).join(',')).join(' ');
    const description = pillarLabels.map((label, index) => `${label}: ${values[index] || 0}/100`).join(', ');
    return (
        <div className="v2-profile-radar">
            <svg viewBox="0 0 320 285" role="img" aria-label={`Radar sáu trụ cột trải nghiệm. ${description}`}>
                {[25, 50, 75, 100].map((radius) => (
                    <polygon key={radius} points={polygon(Array(6).fill(radius))} fill="none" stroke="currentColor" />
                ))}
                {pillarLabels.map((label, index) => {
                    const [x, y] = point(index, 100);
                    const [textX, textY] = point(index, 123);
                    return (
                        <g key={label}>
                            <line x1="160" y1="137" x2={x} y2={y} />
                            <text x={textX} y={textY} textAnchor="middle" dominantBaseline="middle">
                                {label}
                            </text>
                        </g>
                    );
                })}
                {previous.length === 6 && <polygon points={polygon(previous)} className="v2-profile-radar-previous" />}
                <polygon points={polygon(values)} className="v2-profile-radar-current" />
                {values.map((value, index) => {
                    const [x, y] = point(index, value);
                    return <circle key={pillarLabels[index]} cx={x} cy={y} r="3" className="v2-profile-radar-dot" />;
                })}
            </svg>
            <div className="v2-profile-radar-legend" aria-hidden="true">
                <span>
                    <i />
                    Kỳ này
                </span>
                {previous.length === 6 && (
                    <span>
                        <i />
                        Kỳ trước
                    </span>
                )}
            </div>
        </div>
    );
}

function Stat({ icon: Icon, label, value, note, hidden }) {
    return (
        <section className="v2-profile-stat">
            <Icon size={21} aria-hidden="true" />
            <span>{label}</span>
            <strong>{hidden ? '—' : value}</strong>
            <small>{note}</small>
        </section>
    );
}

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
        const next = featuredIds.includes(id)
            ? featuredIds.filter((current) => current !== id)
            : [...featuredIds, id];
        if (!sessionKey || next.length > FEATURED_CERTIFICATE_LIMIT) return;
        localStorage.setItem(featuredStorageKey, JSON.stringify(next));
        setFeatured({ key: featuredStorageKey, ids: next });
    };
    const { images, error: imageError, saveImage } = profileImages;
    const [shared, setShared] = useState(false);
    const [searchParams, setSearchParams] = useSearchParams();
    const rawTab = searchParams.get('tab');
    const certificatesRequested = searchParams.get('section') === 'certificates';
    const requestedTab = rawTab === 'evidence' ? 'journey' : rawTab ?? (certificatesRequested ? 'certificates' : null);
    const tab = profileTabs.find(({ id }) => id === requestedTab)?.id ?? 'overview';
    const selectTab = (nextTab) => {
        const next = new URLSearchParams(searchParams);
        if (certificatesRequested) next.delete('section');
        if (nextTab === 'overview') next.delete('tab');
        else next.set('tab', nextTab);
        setSearchParams(next, { replace: true });
    };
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
    const data = staged ? (shared ? toSharedProfile(staged) : staged) : null;
    const showCertificates = Boolean(data && !shared && tab === 'certificates');
    useEffect(() => {
        if (showCertificates)
            document.getElementById('profile-certificates')?.scrollIntoView({ block: 'start' });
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
            setNotice('Đã lưu hồ sơ trên thiết bị này.');
        } catch (issue) {
            if (sessionRef.current === session) setSaveError(issue.message || 'Không thể lưu hồ sơ.');
        } finally {
            saveLock.current = false;
            setSaving(false);
        }
    };
    const participations = memberships.data;
    const coverPreset =
        data?.profile.coverPreset === 'custom' && !images.cover ? 'default' : data?.profile.coverPreset || 'default';
    const customCover = coverPreset === 'custom' && images.cover;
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
    }) => {
        if (imageModal === 'avatar') {
            if (file) {
                await saveImage('avatar', file, {
                    avatarFrame: frame,
                    avatarMode,
                    avatarDesign,
                    avatarFrameUsePalette: frameUsePalette,
                });
                return;
            }
            await result.save({ avatarFrame: frame, avatarMode, avatarDesign, avatarFrameUsePalette: frameUsePalette });
        } else if (imageModal === 'cover') {
            if (file) {
                await saveImage('cover', file, {
                    coverPreset: preset,
                    coverShape: shape,
                    coverShapeTransform: shapeTransform,
                    coverShapeHsl: shapeHsl,
                    coverShapeUsePalette: shapeUsePalette,
                    coverBackgroundColor: backgroundColor,
                    coverBackgroundPaint: backgroundPaint,
                    coverText,
                });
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

    return (
        <div className="v2-public-content v2-personal-page v2-profile-page" data-guide-editing={editing || saving || Boolean(profileDraft)}>
            <section className="v2-profile-cover">
                <ProfileCoverArt
                    backgroundPaint={data.profile.coverBackgroundPaint || ''}
                    color={coverPreset === 'custom' ? data.profile.coverBackgroundColor || 'default' : coverPreset}
                    shape={data.profile.coverShape || 'petals'}
                    imageUrl={customCover || ''}
                    shapeTransform={data.profile.coverShapeTransform}
                    shapeHsl={data.profile.coverShapeHsl}
                    shapeUsePalette={data.profile.coverShapeUsePalette}
                    coverText={data.profile.coverText}
                />
                {certificateDisplay.data?.badgePng && <img
                    src={`data:image/png;base64,${certificateDisplay.data.badgePng}`}
                    alt="Badge hoạt động"
                    style={{ position: 'absolute', left: `${certificateDisplay.data.badgeX}%`, top: `${certificateDisplay.data.badgeY}%`,
                        width: `${certificateDisplay.data.badgeSize}%`, transform: 'translate(-50%, -50%)', pointerEvents: 'none' }}
                />}
                {!shared && (
                    <button
                        className="v2-profile-cover-edit"
                        type="button"
                        disabled={saving || !!profileDraft}
                        onClick={() => setImageModal('cover')}
                    >
                        <ImageIcon size={16} /> Đổi ảnh bìa
                    </button>
                )}
            </section>
            <section className="v2-profile-identity">
                <div className="v2-profile-avatar-wrap">
                    <ProfileAvatar profile={data.profile} imageUrl={images.avatar} large />
                    {certificateDisplay.data?.framePng && <img
                        src={`data:image/png;base64,${certificateDisplay.data.framePng}`}
                        alt="Khung avatar hoạt động"
                        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain', pointerEvents: 'none' }}
                    />}
                    {!shared && (
                        <button
                            type="button"
                            className="v2-profile-avatar-edit"
                            aria-label="Đổi ảnh đại diện"
                            disabled={saving || !!profileDraft}
                            onClick={() => setImageModal('avatar')}
                        >
                            <Camera size={17} />
                        </button>
                    )}
                </div>
                <div className="v2-profile-grow">
                    <div>
                        <h1>{data.profile.displayName}</h1>
                    </div>
                    <p>{data.profile.headline}</p>
                    <small>
                        <MapPin size={15} />
                        <span>
                            {[campusLabel(data.academic.campus), data.academic.major, data.academic.year]
                                .filter(Boolean)
                                .join(' · ') || 'Chưa cập nhật thông tin học vụ'}
                        </span>
                    </small>
                </div>
                <div className="v2-profile-actions">
                    <button className="v2-button" type="button" onClick={() => setShared((value) => !value)}>
                        {shared ? <Undo2 size={16} /> : <Eye size={16} />}
                        {shared ? 'Về hồ sơ cá nhân' : 'Xem dưới view công khai'}
                    </button>
                    {!shared && (
                        <button
                            className="v2-button v2-button--primary"
                            type="button"
                            disabled={saving}
                            onClick={() => {
                                setEditing(true);
                                setNotice('');
                            }}
                        >
                            <Pencil size={16} />
                            Chỉnh sửa
                        </button>
                    )}
                </div>
            </section>
            {imageError && (
                <p className="v2-profile-form-error" role="alert">
                    {imageError}
                </p>
            )}
            {shared && (
                <section className="v2-profile-privacy-banner" role="status">
                    <Eye size={18} />
                    Đang xem trước thông tin chia sẻ. Mã sinh viên, điểm chi tiết và lịch sử riêng tư được ẩn.
                </section>
            )}
            <div className="v2-profile-columns">
                <aside>
                    <section className="v2-profile-panel v2-profile-sidebar-panel">
                        <h2><GraduationCap size={17} aria-hidden="true" /> Tên tài khoản từ hệ thống</h2>
                        <p className="v2-profile-real-name">{user.name || user.fullName || 'Chưa cập nhật'}</p>
                    </section>
                    <section className="v2-profile-panel v2-profile-sidebar-panel">
                        <h2>Giới thiệu</h2>
                        <p>{data.profile.about || 'Chưa thêm giới thiệu.'}</p>
                    </section>
                    <section className="v2-profile-panel v2-profile-sidebar-panel">
                        <h2><Sparkles size={17} aria-hidden="true" /> Sở thích</h2>
                        {data.profile.interests.length ? (
                            <ul className="v2-profile-tags">
                                {data.profile.interests.map((interest) => <li key={interest}>{interest}</li>)}
                            </ul>
                        ) : <p>Chưa cập nhật sở thích.</p>}
                    </section>
                    <section className="v2-profile-panel">
                        <h2>Kỹ năng & thế mạnh</h2>
                        <ul className="v2-profile-tags">
                            {data.profile.skills.map((skill) => (
                                <li key={skill}>{skill}</li>
                            ))}
                        </ul>
                        <p className="v2-profile-note">Thông tin do sinh viên tự cập nhật.</p>
                    </section>
                    <section className="v2-profile-panel">
                        <h2>Câu lạc bộ đồng hành</h2>
                        {memberships.status === 'loading' && <p>Đang tải câu lạc bộ…</p>}
                        {memberships.status === 'error' && <p role="alert">Không thể tải câu lạc bộ lúc này.</p>}
                        {memberships.status === 'ready' && !participations.length && (
                            <p>Chưa tham gia câu lạc bộ nào.</p>
                        )}
                        {participations.map((club) => (
                            <div className="v2-profile-club" key={club.clubId}>
                                <ProfileClubLogo club={club} />
                                <div>
                                    <strong>{club.clubName}</strong>
                                    <small>{club.role}</small>
                                </div>
                            </div>
                        ))}
                    </section>
                </aside>
                <div className="v2-profile-main">
                    <DetailTabBar className="v2-profile-tab-list" role="tablist" aria-label="Nội dung hồ sơ">
                        {profileTabs.map(({ id, label, icon: Icon }) => (
                            <button
                                key={id}
                                type="button"
                                role="tab"
                                aria-selected={tab === id}
                                onClick={() => selectTab(id)}
                            >
                                <Icon size={17} aria-hidden="true" />
                                {label}
                            </button>
                        ))}
                    </DetailTabBar>
                    {tab === 'overview' ? (
                        <>
                            {!shared && (
                                <ActivityCertificates key={sessionKey} api={api} display={certificateDisplay}
                                    viewAllTo="?tab=certificates" featuredIds={featuredIds} />
                            )}
                            <div className="v2-profile-stats">
                                <Stat
                                    icon={Sparkles}
                                    label="Chỉ số trải nghiệm (ERI)"
                                    value={indices?.eri.toLocaleString('vi-VN', { maximumFractionDigits: 2 }) ?? '—'}
                                    hidden={shared}
                                    note={indices ? 'Độ giàu trải nghiệm · thang 0–130' : experience.radarError || 'Đang tải chỉ số trải nghiệm'}
                                />
                                <Stat
                                    icon={Award}
                                    label="Xperience Point thô"
                                    value={experience.summary?.rawExperiencePoints?.toLocaleString('vi-VN') ?? '—'}
                                    hidden={shared}
                                    note={
                                        experience.summary
                                            ? `Học kỳ ${experience.summary.semesterId} · không phải số dư đổi quà`
                                            : experience.error || 'Đang tải báo cáo học kỳ'
                                    }
                                />
                                <Stat
                                    icon={BookOpen}
                                    label="Lượt điểm danh xác minh"
                                    value={
                                        experience.summary?.availability?.attendance
                                            ? (experience.summary.verifiedAttendanceCount ?? '—')
                                            : '—'
                                    }
                                    note={
                                        experience.summary?.availability?.attendance
                                            ? 'Đã xác minh'
                                            : 'Nguồn điểm danh chưa khả dụng'
                                    }
                                />
                                <Stat
                                    icon={FolderOpen}
                                    label="Câu lạc bộ tham gia"
                                    value={memberships.status === 'ready' ? participations.length : '—'}
                                    note="Danh sách đã duyệt từ hệ thống"
                                />
                            </div>
                            <section className="v2-profile-panel v2-profile-experience">
                                <div>
                                    <h2>Hành trình của bạn không chỉ được đo bằng điểm số.</h2>
                                    <p>
                                        {experience.radar
                                            ? `Radar chính thức · học kỳ ${experience.radar.value.semesterId || experience.radar.value.semesterCode}`
                                            : experience.radarError || 'Đang tải radar chính thức…'}
                                    </p>
                                    {!shared && indices && (
                                        <>
                                            <dl className="v2-profile-index-breakdown">
                                                <dt>Độ sâu</dt><dd>{indices.d.toLocaleString('vi-VN', { maximumFractionDigits: 2 })}/100</dd>
                                                <dt>Độ đều</dt><dd>{indices.j.toLocaleString('vi-VN', { style: 'percent', maximumFractionDigits: 2 })}</dd>
                                                <dt>Hệ số thực tế (+1)</dt><dd>×{indices.m.toLocaleString('vi-VN', { maximumFractionDigits: 3 })}</dd>
                                            </dl>
                                            <p className="v2-profile-note">ERI = Độ sâu × (0,5 + 0,5 × Độ đều) × Hệ số thực tế. Trải nghiệm thực tế nằm ngoài sáu trục radar.</p>
                                        </>
                                    )}
                                </div>
                                {!shared && experience.radar && (
                                    <Radar pillars={{ current: experience.radar.axes, previous: [] }} />
                                )}
                            </section>
                        </>
                    ) : tab === 'certificates' ? (
                        shared ? (
                            <section className="v2-profile-panel">
                                <h2>Chứng chỉ hoạt động</h2>
                                <p>Chứng chỉ chỉ hiển thị trong hồ sơ cá nhân.</p>
                            </section>
                        ) : (
                            <div id="profile-certificates">
                                <ActivityCertificates key={sessionKey} api={api} display={certificateDisplay}
                                    showAll featuredIds={featuredIds} onToggleFeatured={toggleFeatured}
                                    onCoverBadge={openCoverBadge} coverBadgeDisabled={saving || Boolean(profileDraft)} />
                            </div>
                        )
                    ) : tab === 'settings' ? (
                        shared ? (
                            <section className="v2-profile-panel">
                                <p>Cài đặt chỉ hiển thị trong hồ sơ cá nhân.</p>
                            </section>
                        ) : (
                            <ProfileSettings key={sessionKey} api={api} />
                        )
                    ) : (
                        shared ? (
                            <section className="v2-profile-panel">
                                <h2>Hành trình sinh viên</h2>
                                <p>Hành trình chỉ hiển thị trong hồ sơ cá nhân.</p>
                            </section>
                        ) : (
                            <ProfileJourney key={sessionKey} api={api} userId={user.id}
                                coverBadgeDisabled={saving || Boolean(profileDraft)} onCoverBadge={openCoverBadge} />
                        )
                    )}
                </div>
            </div>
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
                    profile={data.profile}
                    savedImage={images.cover}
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
                    images={images}
                    profile={data.profile}
                    onClose={() => setImageModal('')}
                    onSave={saveSelectedImage}
                />
            )}
        </div>
    );
}
