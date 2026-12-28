import { MapPin } from 'lucide-react';
import { campusLabel } from '../profile-options';
import ProfileAvatar from './ProfileAvatar';
import ProfileCoverArt from './ProfileCoverArt';
import './ProfilePage.scss';

export default function ProfileHeader({
    profile, academic = {}, images = {}, appearance, coverAction, avatarAction, actions, showAcademicPlaceholder = false,
}) {
    const color = profile.coverPreset === 'custom'
        ? (images.cover ? profile.coverBackgroundColor || 'default' : 'default')
        : profile.coverPreset || 'default';
    const academicLabel = [campusLabel(academic.campus), academic.major, academic.year].filter(Boolean).join(' · ');

    return (
        <>
            <section className="v2-profile-cover">
                <ProfileCoverArt
                    backgroundPaint={profile.coverBackgroundPaint || ''}
                    color={color}
                    shape={profile.coverShape || 'petals'}
                    imageUrl={profile.coverPreset === 'custom' ? images.cover : undefined}
                    shapeTransform={profile.coverShapeTransform}
                    shapeHsl={profile.coverShapeHsl}
                    shapeUsePalette={profile.coverShapeUsePalette}
                    coverText={profile.coverText}
                />
                {appearance?.badgePng && <img
                    src={`data:image/png;base64,${appearance.badgePng}`}
                    alt="Badge hoạt động"
                    style={{ position: 'absolute', left: `${appearance.badgeX}%`, top: `${appearance.badgeY}%`,
                        width: `${appearance.badgeSize}%`, transform: 'translate(-50%, -50%)', pointerEvents: 'none' }}
                />}
                {coverAction}
            </section>
            <section className="v2-profile-identity">
                <div className="v2-profile-avatar-wrap">
                    <ProfileAvatar profile={profile} imageUrl={images.avatar} large />
                    {appearance?.framePng && <img
                        src={`data:image/png;base64,${appearance.framePng}`}
                        alt="Khung avatar hoạt động"
                        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain', pointerEvents: 'none' }}
                    />}
                    {avatarAction}
                </div>
                <div className="v2-profile-grow">
                    <div><h1>{profile.displayName}</h1></div>
                    {profile.headline && <p>{profile.headline}</p>}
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
