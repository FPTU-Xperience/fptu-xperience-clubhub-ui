import { MapPin } from 'lucide-react';
import { campusLabel } from '../profile-options';
import ProfileAvatar from './ProfileAvatar';
import './ProfilePage.scss';

export default function ProfileHeader({
    profile,
    academic = {},
    images = {},
    appearance,
    coverAction,
    avatarAction,
    actions,
    showAcademicPlaceholder = false,
}) {
    const academicLabel = [campusLabel(academic.campus), academic.major, academic.year].filter(Boolean).join(' · ');
    const savedFrame = profile.artwork?.avatar?.publishedUrl === images.avatar ? profile.artwork?.avatar?.frameOverlay : null;

    return (
        <>
            <section className="v2-profile-cover" style={{ padding: 0, minHeight: 0, aspectRatio: '4 / 1' }}>
                <img
                    src={images.cover || '/images/profile-cover-default.png'}
                    alt="Ảnh bìa cá nhân"
                    style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                />
                {appearance?.badgePng && (
                    <img
                        src={`data:image/png;base64,${appearance.badgePng}`}
                        alt="Badge hoạt động"
                        style={{
                            position: 'absolute',
                            left: `${appearance.badgeX}%`,
                            top: `${appearance.badgeY}%`,
                            width: `${appearance.badgeSize}%`,
                            transform: 'translate(-50%, -50%)',
                            pointerEvents: 'none',
                        }}
                    />
                )}
                {coverAction}
            </section>
            <section className="v2-profile-identity">
                <div className="v2-profile-avatar-wrap">
                    <ProfileAvatar
                        profile={{
                            ...profile,
                            avatarMode: images.avatar ? 'image' : profile.avatarMode,
                            avatarFrameUsePalette: false,
                            avatarDesign: { background: '#ffedd5', color: '#9a3412', font: 'inter' },
                        }}
                        imageUrl={images.avatar}
                        frame={appearance?.framePng || profile.artwork?.avatar ? 'none' : profile.avatarFrame}
                        large
                        imageShape={profile.artwork?.avatar?.publishedUrl === images.avatar ? profile.artwork?.avatar?.shape : 'circle'}
                    />
                    {!appearance?.framePng &&
                        savedFrame && savedFrame.frameId === profile.avatarFrame && (
                            <img
                                src={savedFrame.url}
                                alt="Khung avatar"
                                style={{
                                    position: 'absolute',
                                    inset: 0,
                                    width: '100%',
                                    height: '100%',
                                    objectFit: 'contain',
                                    pointerEvents: 'none',
                                }}
                            />
                        )}
                    {appearance?.framePng && (
                        <img
                            src={`data:image/png;base64,${appearance.framePng}`}
                            alt="Khung avatar hoạt động"
                            style={{
                                position: 'absolute',
                                inset: 0,
                                width: '100%',
                                height: '100%',
                                objectFit: 'contain',
                                pointerEvents: 'none',
                            }}
                        />
                    )}
                    {avatarAction}
                </div>
                <div className="v2-profile-grow">
                    <div>
                        <h1>{profile.displayName}</h1>
                    </div>
                    <p>{profile.headline}</p>
                    {(academicLabel || showAcademicPlaceholder) && (
                        <small>
                            <MapPin size={15} aria-hidden="true" />
                            <span>{academicLabel || 'Chưa cập nhật thông tin học vụ'}</span>
                        </small>
                    )}
                </div>
                {actions && <div className="v2-profile-actions">{actions}</div>}
            </section>
        </>
    );
}
