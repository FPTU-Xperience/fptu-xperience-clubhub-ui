import { useState } from 'react';
import { displayClubSchedule } from './club-schedule-data';
import ClubPageActivitySettings from './ClubPageActivitySettings';
import ClubPublicContent from '../../../../../components/v2/club-detail/ClubPublicContent';
import { mapClubPublicDetail } from '../../../discover-data';
import GraphicBanner from '../../../../../components/media/GraphicBanner';
import { defaultGraphicBanner } from '../../../../../components/media/graphic-banner';
import { Camera, Pencil } from 'lucide-react';
import { CLUB_CATEGORY_LABELS } from './club-page-fields';

function EditButton({ label, onClick, disabled }) {
    return (
        <button
            className="club-page-edit-button"
            type="button"
            onClick={onClick}
            aria-label={label}
            disabled={disabled}
        >
            <Pencil size={15} aria-hidden="true" />
            <span>Chỉnh sửa thông tin</span>
        </button>
    );
}

export default function ClubPagePreview({ club, logo, cover, manager, canMedia = manager, onEdit, disabled = false, api, sessionKey, editorial, pendingDescriptionFiles, rewardPermissions, tagEditor }) {
    const [contestRevision, setContestRevision] = useState(0);
    const advisorNeeded = club.advisorNeeded === true || club.advisorNeeded === 'true';
    return (
        <article className="club-page-preview" aria-label="Xem trước trang CLB">
            <div className="club-page-preview-heading">
                <span className="v2-eyebrow">XEM TRƯỚC TRANG CÔNG KHAI</span>
            </div>
            <div className="club-page-preview-surface">
                <div className="club-page-preview-cover">
                    {cover ? (
                        <img src={cover} alt="Ảnh bìa CLB" />
                    ) : (
                        <GraphicBanner
                            design={defaultGraphicBanner('club', club.id ?? club.name)}
                            label={`Banner ${club.name}`}
                        />
                    )}
                    {canMedia && (
                        <button
                            className="club-page-change-cover"
                            type="button"
                            onClick={() => onEdit('cover')}
                            disabled={disabled}
                        >
                            <Camera size={17} aria-hidden="true" /> Đổi ảnh bìa
                        </button>
                    )}
                </div>
                <div className="club-page-preview-body">
                    <div className="club-page-identity">
                        <div className="club-page-logo-wrap">
                            <div className="club-page-preview-logo">
                                {logo ? (
                                    <img src={logo} alt="Logo CLB" />
                                ) : (
                                    (club.name || 'CLB').slice(0, 2).toUpperCase()
                                )}
                            </div>
                            {canMedia && (
                                <button
                                    className="club-page-change-logo"
                                    type="button"
                                    onClick={() => onEdit('logo')}
                                    aria-label="Đổi logo CLB"
                                    title="Đổi logo CLB"
                                    disabled={disabled}
                                >
                                    <Camera size={16} aria-hidden="true" />
                                </button>
                            )}
                        </div>
                        <div className="club-page-identity-copy">
                            <span className="club-page-category">
                                {CLUB_CATEGORY_LABELS[club.category] || club.category || 'Câu lạc bộ'}
                            </span>
                            {club.tagline && <p className="club-page-tagline">{club.tagline}</p>}
                            <div className="club-page-name-row">
                                <h2>{club.name}</h2>
                                {manager && (
                                    <EditButton
                                        label="Chỉnh sửa thông tin CLB"
                                        onClick={() => onEdit('info')}
                                        disabled={disabled}
                                    />
                                )}
                            </div>
                        </div>
                    </div>
                    <ClubPublicContent
                        api={api}
                        sessionKey={sessionKey}
                        editable={manager && !disabled}
                        onEditDescription={manager && !disabled ? () => onEdit('info') : undefined}
                        tagEditor={tagEditor}
                        contestRevision={contestRevision}
                        contestPanel={rewardPermissions?.canManage && api ? (
                            <ClubPageActivitySettings key={club.id} api={api} clubId={club.id} sessionKey={sessionKey} contestMode
                                onContestChanged={() => setContestRevision((value) => value + 1)} />
                        ) : null}
                        rewardPanel={rewardPermissions?.canManage && api ? (
                            <ClubPageActivitySettings key={club.id} api={api} clubId={club.id} sessionKey={sessionKey}
                                certificates={rewardPermissions.certificates} />
                        ) : null}
                        editorialState={editorial}
                        pendingDescriptionFiles={pendingDescriptionFiles}
                        club={mapClubPublicDetail({
                            ...club,
                            scheduleLabel: displayClubSchedule(club.scheduleLabel),
                            locationLabel: club.expectedLocation ?? club.locationLabel,
                        })}
                    />
                    {(club.equipmentNeeds || advisorNeeded) && (
                        <details className="club-page-operational">
                            <summary>Thông tin phục vụ vận hành CLB</summary>
                            {club.equipmentNeeds && <p>Thiết bị cần thiết: {club.equipmentNeeds}</p>}
                            {advisorNeeded && <p>CLB có nhu cầu cố vấn hoặc người hướng dẫn.</p>}
                        </details>
                    )}
                </div>
            </div>
        </article>
    );
}
