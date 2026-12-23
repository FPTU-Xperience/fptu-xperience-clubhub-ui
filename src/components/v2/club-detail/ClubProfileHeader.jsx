import GraphicBanner from '../../media/GraphicBanner';
import { defaultGraphicBanner } from '../../media/graphic-banner';
import { useEntityMedia } from '../../media/EntityMediaContext';
import { useState } from 'react';
import { MapPin, Users } from 'lucide-react';
import { campusLabel } from '../../../pages/v2/profile-options';
import { Pill } from '../DiscoveryLayout';
import { RecruitmentStatus } from './ClubPublicContent';
import DetailImage from '../common/DetailImage';
import './ClubProfileHeader.scss';

export default function ClubProfileHeader({ club: input, children }) {
    const club = useEntityMedia('club', input);
    const [failedCover, setFailedCover] = useState(null);
    const [failedLogo, setFailedLogo] = useState(null);
    const coverTitle = `Ảnh bìa ${club.name}`;
    const logoTitle = `Logo ${club.name}`;
    return (
        <>
            <div className="v2-club-profile-cover">
                {club.coverImageUrl && failedCover !== club.coverImageUrl ? (
                    <DetailImage
                        src={club.coverImageUrl}
                        alt={coverTitle}
                        onError={() => setFailedCover(club.coverImageUrl)}
                    />
                ) : (
                    <GraphicBanner
                        preserveAspectRatio="xMinYMid slice"
                        design={defaultGraphicBanner('club', club.id ?? club.name)}
                        label={`Banner ${club.name}`}
                    />
                )}
            </div>
            <header className="v2-club-profile-identity">
                <div className="v2-club-profile-mark" style={{ '--club': club.color }}>
                    {club.logoUrl && failedLogo !== club.logoUrl ? (
                        <DetailImage src={club.logoUrl} alt={logoTitle} onError={() => setFailedLogo(club.logoUrl)} />
                    ) : (
                        <strong aria-hidden="true">{club.mark || club.name?.slice(0, 3).toUpperCase() || 'CLB'}</strong>
                    )}
                </div>
                <div className="v2-club-profile-name">
                    <div className="v2-club-profile-labels">
                        <Pill>{club.category || 'Chưa phân loại'}</Pill>
                        {club.isRecruiting
                            ? <RecruitmentStatus club={club} />
                            : <Pill>{club.hasRecruitmentStatus ? 'Chưa mở tuyển' : 'Trạng thái tuyển đang cập nhật'}</Pill>}
                    </div>
                    <h1>{club.fullName || club.name}</h1>
                    {club.tagline && <p>{club.tagline}</p>}
                </div>
                <div className="v2-club-detail-actions">{children}</div>
            </header>
            <div className="v2-club-profile-quick-facts">
                {club.campusCode && (
                    <span>
                        <MapPin size={16} aria-hidden="true" />
                        {campusLabel(club.campusCode)}
                    </span>
                )}
                {club.memberCount !== null && club.memberCount !== undefined && (
                    <span>
                        <Users size={16} aria-hidden="true" />
                        {club.memberCount} thành viên
                    </span>
                )}
                {club.code && <span>Mã CLB · {club.code}</span>}
            </div>
        </>
    );
}
