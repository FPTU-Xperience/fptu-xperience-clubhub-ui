import PersonProfileLink from '../PersonProfileLink';
import GraphicBanner from '../../media/GraphicBanner';
import { useCallback } from 'react';
import { defaultGraphicBanner, ACTIVITY_BANNER_SIZE } from '../../media/graphic-banner';
import { useEntityMedia } from '../../media/EntityMediaContext';
import {
    CalendarDays, ClipboardCheck, Clock3, FileText, FolderOpen, Gift, Image, LayoutGrid,
    ListChecks, Mail, MapPin, Trophy, UserPlus,
} from 'lucide-react';
import { DiscoveryTagSection } from '../DiscoveryTagFields';
import DetailTabBar from '../common/DetailTabBar';
import DetailImage from '../common/DetailImage';
import { DetailMediaGallery } from '../common/DetailMediaGallery';
import { EditorialBody } from '../common/EditorialContent';
import { ActivityMilestones } from './ActivityContest';
import './ActivityProfileLayout.scss';

const statuses = {
    DRAFT: ['draft', 'Bản nháp · Chưa công bố'],
    UPCOMING: ['upcoming', 'Sắp diễn ra'],
    SCHEDULED: ['upcoming', 'Sắp diễn ra'],
    LIVE: ['live', 'Đang diễn ra'],
    COMPLETED: ['completed', 'Đã hoàn thành'],
    CANCELLED: ['cancelled', 'Đã hủy'],
    POSTPONED: ['cancelled', 'Tạm hoãn · Chờ lịch mới'],
};

const tabIcons = {
    overview: LayoutGrid,
    rewards: Gift,
    documents: FolderOpen,
    media: Image,
    assignments: ListChecks,
    recruitment: UserPlus,
    attendance: ClipboardCheck,
    recap: FileText,
    contest: Trophy,
};
export default function ActivityProfileLayout({
    activity: input,
    api,
    images = [],
    contest,
    tabs,
    tabBadges,
    tab,
    onTabChange,
    actions,
    registrationActions,
    coverAction,
    beforeTabs,
    children,
    preview = false,
    identityRef,
}) {
    const activity = useEntityMedia('activity', input, { preview });
    const loadImage = useCallback((url) => api.activityResourceBlob(url), [api]);
    const coverTitle = `Ảnh bìa ${activity.title}`;
    const slides = activity.coverImageUrl
        ? [{ id: 'cover', src: activity.coverImageUrl, title: coverTitle }, ...images]
        : images;
    const [tone, label] = statuses[activity.status] || ['unknown', 'Đang cập nhật'];
    const date = new Date(activity.startTime || '');
    const valid = Number.isFinite(date.getTime());
    const content = (
        <div className="v2-activity-profile">
            <div className="v2-activity-profile-cover">
                {activity.coverImageUrl ? (
                    <DetailImage src={activity.coverImageUrl} alt={coverTitle} />
                ) : (
                    <GraphicBanner
                        size={ACTIVITY_BANNER_SIZE}
                        preserveAspectRatio="xMinYMid slice"
                        design={defaultGraphicBanner('activity')}
                        label={`Banner ${activity.title}`}
                    />
                )}
                {coverAction && <div className="v2-activity-profile-cover-action">{coverAction}</div>}
            </div>
            <header ref={identityRef} className="v2-activity-profile-identity">
                <div className={`v2-activity-profile-mark is-${tone}`} aria-hidden="true">
                    <CalendarDays size={27} />
                    <strong>{valid ? String(date.getDate()).padStart(2, '0') : '—'}</strong>
                    <span>{valid ? `THÁNG ${date.getMonth() + 1}` : 'HOẠT ĐỘNG'}</span>
                </div>
                <div className="v2-activity-profile-name">
                    <span className={`v2-event-status is-${tone}`}>{label}</span>
                    <h1>{activity.title}</h1>
                    <p>{activity.clubName}</p>
                </div>
                {actions && <div className="v2-activity-profile-actions">{actions}</div>}
            </header>
            <div className="v2-activity-profile-quick-facts">
                <span>
                    <Clock3 size={16} />
                    {valid
                        ? date.toLocaleString('vi-VN', {
                              day: '2-digit',
                              month: '2-digit',
                              year: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                          })
                        : 'Thời gian đang cập nhật'}
                </span>
                <span>
                    <MapPin size={16} />
                    {activity.location || 'Địa điểm đang cập nhật'}
                </span>
            </div>
            {registrationActions && <div className="v2-activity-profile-registration">{registrationActions}</div>}
            {beforeTabs}
            <ActivityMilestones activity={activity} contest={contest} />
            <DetailTabBar as="nav" className="v2-activity-profile-tabs" aria-label="Nội dung hoạt động">
                {tabs.map(([id, text]) => {
                    const Icon = tabIcons[id];
                    return (
                        <button key={id} type="button" aria-pressed={tab === id} onClick={() => onTabChange(id)}>
                            {Icon && <Icon size={17} aria-hidden="true" />}
                            {text}
                            {tabBadges?.[id] && <span className="v2-activity-tab-badge">{tabBadges[id]}</span>}
                        </button>
                    );
                })}
            </DetailTabBar>
            <div className="v2-activity-profile-content">{children}</div>
        </div>
    );
    return <DetailMediaGallery images={slides} loadImage={api ? loadImage : undefined}>{content}</DetailMediaGallery>;
}

export function ActivityOverview({ activity, clubLink, editorial, onEdit, tagEditor }) {
    const dateOptions = { dateStyle: 'short', timeStyle: 'short' };
    const date = (value) => value && Number.isFinite(Date.parse(value))
        ? new Date(value).toLocaleString('vi-VN', dateOptions) : 'Đang cập nhật';
    return (
        <div className="v2-activity-profile-columns">
            <section className="v2-activity-profile-panel v2-activity-overview-intro">
                <h2><span><FileText size={19} aria-hidden="true" /></span>Thông tin chi tiết</h2>
                <EditorialBody editorial={editorial} fallbackClass="v2-activity-profile-description" enlargeImages
                    fallback={activity.description || 'Nội dung hoạt động đang được cập nhật.'} />
                {onEdit && <button type="button" className="v2-button" onClick={onEdit}>Chỉnh sửa nội dung</button>}
                <DiscoveryTagSection tags={activity.discoveryTags} editor={tagEditor} />
            </section>
            <div className="v2-activity-overview-side">
                <section className="v2-activity-profile-panel">
                    <h2><span><CalendarDays size={19} aria-hidden="true" /></span>Lịch & địa điểm</h2>
                    <dl className="v2-activity-overview-facts">
                        <div>
                            <dt>Bắt đầu</dt>
                            <dd>{date(activity.startTime)}</dd>
                        </div>
                        <div>
                            <dt>Kết thúc</dt>
                            <dd>{date(activity.endTime)}</dd>
                        </div>
                        {activity.nextSessionStartTime && (
                            <div className="v2-activity-overview-fact-wide">
                                <dt>Phiên kế tiếp</dt>
                                <dd>{date(activity.nextSessionStartTime)}</dd>
                            </div>
                        )}
                        <div>
                            <dt>Địa điểm</dt>
                            <dd>{activity.location || 'Đang cập nhật'}</dd>
                        </div>
                        <div>
                            <dt>Đơn vị tổ chức</dt>
                            <dd>{activity.clubName}</dd>
                        </div>
                    </dl>
                </section>
                <section className="v2-activity-profile-panel v2-activity-contact-point">
                    <h2><span><Mail size={19} aria-hidden="true" /></span>Đầu mối liên hệ</h2>
                    <div className="v2-activity-contact-details">
                        {activity.contactPoint ? (
                            <>
                                <p className="v2-activity-contact-name">
                                    <PersonProfileLink userId={activity.contactPoint.userId}>
                                        {activity.contactPoint.displayName || 'Chưa cập nhật thông tin liên hệ'}
                                    </PersonProfileLink>
                                </p>
                                <p className="v2-activity-contact-source">
                                    {activity.contactPoint.source === 'FIRST_HOST'
                                        ? 'Host được chỉ định đầu tiên'
                                        : 'Chủ tịch CLB · chưa chỉ định host'}
                                </p>
                                {activity.contactPoint.email && (
                                    <a href={`mailto:${activity.contactPoint.email}`}>{activity.contactPoint.email}</a>
                                )}
                                {activity.contactPoint.phone && (
                                    <a href={`tel:${activity.contactPoint.phone.replace(/[^\d+]/g, '')}`}>
                                        {activity.contactPoint.phone}
                                    </a>
                                )}
                                {!activity.contactPoint.email && !activity.contactPoint.phone && (
                                    <p>Chưa có email hoặc số điện thoại liên hệ.</p>
                                )}
                            </>
                        ) : (
                            <p>
                                Chưa đồng bộ đầu mối liên hệ. Hệ thống sẽ chọn host được chỉ định đầu tiên; khi chưa có host
                                sẽ dùng chủ tịch CLB.
                            </p>
                        )}
                    </div>
                    {clubLink && <div className="v2-activity-contact-club">{clubLink}</div>}
                </section>
            </div>
        </div>
    );
}
