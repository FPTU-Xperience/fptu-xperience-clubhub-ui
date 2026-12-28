import PersonProfileLink from '../PersonProfileLink';
import { useId, useRef, useState } from 'react';
import {
    ArrowRight, ArrowUpRight, BookOpen, CalendarDays, Clock3, Gift, Globe, LayoutGrid, Mail, MapPin, Trophy,
    MessageCircle, Phone, ShieldCheck, UserPlus, Users,
} from 'lucide-react';
import { DiscoveryTagSection } from '../DiscoveryTagFields';
import { campusLabel } from '../../../pages/v2/profile-options';
import { STUDY_DAYS } from '../../../pages/v2/study-schedule-data';
import DetailTabBar from '../common/DetailTabBar';
import { EditorialBody, EditorialEditor, useEditorialContent } from '../common/EditorialContent';
import ClubPublicActivities from './ClubPublicActivities';
import ClubPublicContests from './ClubPublicContests';
import ClubRewardPlacements from '../common/ClubRewardPlacements';
import AchievementMissions from '../common/AchievementMissions';
import { readClubRuleItems } from './club-rule-items';
import './ClubPublicContent.scss';

const TABS = [
    { id: 'overview', label: 'Tổng quan', icon: LayoutGrid },
    { id: 'about', label: 'Giới thiệu', icon: BookOpen },
    { id: 'activities', label: 'Hoạt động', icon: CalendarDays },
    { id: 'membership', label: 'Điều kiện và nội quy', icon: UserPlus },
    { id: 'rewards', label: 'Phần thưởng', icon: Gift },
    { id: 'missions', label: 'Nhiệm vụ', icon: Trophy },
    { id: 'contact', label: 'Liên hệ', icon: Mail },
];

const missingRules = 'CLB chưa công bố nội quy riêng.';
const missingRequirements = 'CLB chưa công bố điều kiện tuyển thành viên.';
const missingDescription = 'CLB chưa cập nhật phần giới thiệu.';

export function ClubRulesContent({ rules }) {
    return <ClubTextItems value={rules} empty={missingRules + ' Bạn có thể hỏi ban chủ nhiệm trước khi nộp hồ sơ.'} />;
}

function ClubTextItems({ value, empty }) {
    const items = readClubRuleItems(value);
    if (!items.length) {
        return <p className="club-public-empty">{empty}</p>;
    }
    return (
        <div className="club-public-rule-items">
            {items.map(({ title, description }, index) => (
                <div key={index} className="club-public-rule-item">
                    {title && <h3>{title}</h3>}
                    {description && <div className="club-public-prose">{description}</div>}
                </div>
            ))}
        </div>
    );
}

function Panel({ title, icon: Icon, children, className = '' }) {
    return (
        <section className={`club-public-panel ${className}`}>
            <h2 className="club-public-panel-title">
                <span className="club-public-icon"><Icon size={19} aria-hidden="true" /></span>
                {title}
            </h2>
            {children}
        </section>
    );
}

function Fact({ icon: Icon, label, children }) {
    return (
        <div className="club-public-fact">
            <dt>{Icon && <Icon size={17} aria-hidden="true" />}{label}</dt>
            <dd>{children}</dd>
        </div>
    );
}

function DetailButton({ children, onClick }) {
    return (
        <button className="club-public-detail-link" type="button" onClick={onClick}>
            {children} <ArrowRight size={16} aria-hidden="true" />
        </button>
    );
}

function AboutPanel({ club, overview, onOpen, editorial, onEditDescription, onEditAdditional, tagEditor }) {
    return (
        <Panel title="Giới thiệu CLB" icon={BookOpen} className={overview ? 'club-public-intro' : ''}>
            <EditorialBody editorial={editorial} fallback={club.description?.trim() || missingDescription} fallbackClass="club-public-prose" blockImages />
            {onEditDescription && <DetailButton onClick={onEditDescription}>Chỉnh sửa giới thiệu</DetailButton>}
            {onEditAdditional && <DetailButton onClick={onEditAdditional}>Chỉnh sửa nội dung bổ sung</DetailButton>}
            <DiscoveryTagSection tags={club.discoveryTags} editor={tagEditor} />
            {overview ? <DetailButton onClick={onOpen}>Xem giới thiệu</DetailButton> : (
                <dl className="club-public-facts club-public-facts--grid">
                    {club.category && <Fact label="Lĩnh vực">{club.category}</Fact>}
                    {club.campusCode && <Fact label="Cơ sở">{campusLabel(club.campusCode)}</Fact>}
                    {club.memberCount != null && <Fact label="Thành viên">{club.memberCount.toLocaleString('vi-VN')}</Fact>}
                    {club.code && <Fact label="Mã CLB">{club.code}</Fact>}
                    {club.founded && <Fact label="Thành lập">{club.founded}</Fact>}
                </dl>
            )}
        </Panel>
    );
}

function SchedulePanel({ club, onEdit }) {
    const schedule = club.schedule;
    const days = STUDY_DAYS.filter((_, index) => schedule?.weekdays.includes(index + 1));
    const hasSchedule = days.length > 0 && schedule.startTime && schedule.endTime;

    return (
        <Panel title="Lịch sinh hoạt" icon={CalendarDays} className="club-public-schedule-panel">
            <dl className="club-public-facts">
                <Fact icon={Clock3} label={hasSchedule && schedule.repeatWeekly ? 'Hằng tuần' : 'Thời gian'}>
                    {hasSchedule ? (
                        <>
                            {days.map(({ label }) => label).join(', ')}
                            <br />
                            <strong>{schedule.startTime}–{schedule.endTime}</strong>
                        </>
                    ) : club.scheduleLabel?.trim() || 'Đang cập nhật'}
                </Fact>
                {hasSchedule && schedule.semesterId && <Fact icon={BookOpen} label="Học kỳ">{schedule.semesterId}</Fact>}
                <Fact icon={MapPin} label="Địa điểm sinh hoạt">{club.locationLabel?.trim() || 'Đang cập nhật'}</Fact>
            </dl>
            {onEdit && <DetailButton onClick={onEdit}>Chỉnh sửa lịch sinh hoạt</DetailButton>}
        </Panel>
    );
}

function LeadersPanel({ leaders }) {
    if (!leaders?.length) return null;
    return (
        <Panel title="Ban điều hành" icon={Users}>
            <ul className="club-public-leaders">
                {leaders.map(({ displayName, roleLabel, userId }, index) => (
                    <li key={`${displayName}:${roleLabel}:${index}`}>
                        <span className="club-public-initial" aria-hidden="true">
                            {displayName.trim().split(/\s+/).slice(-2).map((word) => word[0]).join('').toUpperCase()}
                        </span>
                        <div><strong><PersonProfileLink userId={userId}>{displayName}</PersonProfileLink></strong><small>{roleLabel}</small></div>
                    </li>
                ))}
            </ul>
        </Panel>
    );
}

function ContactPanel({ club, onOpen }) {
    const { email, phone } = club.contact || {};
    const channels = [
        email && { label: 'Email', value: email, href: `mailto:${email}`, icon: Mail },
        phone && { label: 'Điện thoại', value: phone, href: `tel:${phone.replace(/[^\d+]/g, '')}`, icon: Phone },
        club.websiteUrl && { label: 'Website chính thức', href: club.websiteUrl, icon: Globe, external: true },
        club.socialUrl && { label: 'Trang mạng xã hội', href: club.socialUrl, icon: MessageCircle, external: true },
    ].filter(Boolean);

    return (
        <Panel title="Kết nối với CLB" icon={Mail}>
            {channels.length ? (
                <ul className="club-public-channels">
                    {channels.map(({ label, value, href, icon: Icon, external }) => (
                        <li key={label}>
                            <a href={href} target={external ? '_blank' : undefined} rel={external ? 'noopener noreferrer' : undefined}>
                                <Icon size={17} aria-hidden="true" />
                                <span><strong>{label}</strong>{value && <small>{value}</small>}</span>
                                <ArrowUpRight size={16} aria-hidden="true" />
                            </a>
                        </li>
                    ))}
                </ul>
            ) : <p className="club-public-empty">CLB chưa công bố email, số điện thoại hoặc trang cộng đồng.</p>}
            {onOpen && <DetailButton onClick={onOpen}>Xem liên hệ</DetailButton>}
        </Panel>
    );
}

export function RecruitmentStatus({ club }) {
    const label = club.isRecruiting ? 'Đang tuyển thành viên'
        : club.hasRecruitmentStatus ? 'Chưa mở tuyển' : 'Chưa công bố đợt tuyển';
    return <span className={`club-public-status${club.isRecruiting ? ' is-open' : ''}`}>{label}</span>;
}

function MembershipPanels({ club, action, onEditMembership }) {
    return (
        <div className="club-public-membership-columns">
            <Panel title="Điều kiện tham gia" icon={UserPlus}>
                {onEditMembership && <DetailButton onClick={onEditMembership}>Chỉnh sửa điều kiện</DetailButton>}
                <ClubTextItems value={club.membershipRequirements} empty={missingRequirements} />
                {action && <div className="club-public-membership-action">{action}</div>}
            </Panel>
            <Panel title="Nội quy câu lạc bộ" icon={ShieldCheck} className="club-public-rules-panel">
                {onEditMembership && <DetailButton onClick={onEditMembership}>Chỉnh sửa nội quy</DetailButton>}
                <ClubRulesContent rules={club.rules} />
            </Panel>
        </div>
    );
}

function ApplicationSteps() {
    return (
        <Panel title="Chuẩn bị hồ sơ" icon={BookOpen}>
            <ol className="club-public-steps" role="list">
                <li><strong>Cập nhật hồ sơ cá nhân</strong><p>Kiểm tra ngày sinh và số điện thoại để ClubHub điền vào đơn.</p></li>
                <li><strong>Điền đơn gia nhập</strong><p>Nêu lý do muốn tham gia, đọc nội quy và xác nhận cam kết với CLB.</p></li>
                <li><strong>Theo dõi phản hồi</strong><p>Sau khi gửi, xem trạng thái hồ sơ trong mục Đơn của tôi.</p></li>
            </ol>
        </Panel>
    );
}

function Overview({ club, select, editorial, onEditSchedule, membershipPanels, tagEditor }) {
    return (
        <div className="club-public-stack club-public-overview">
            <div className="club-public-overview-lead">
                <AboutPanel club={club} overview onOpen={() => select('about')} editorial={editorial} tagEditor={tagEditor} />
                <SchedulePanel club={club} onEdit={onEditSchedule} />
            </div>
            {membershipPanels}
            <div className="club-public-summary-grid">
                <LeadersPanel leaders={club.publicLeaders} />
                <ContactPanel club={club} onOpen={() => select('contact')} />
            </div>
        </div>
    );
}

export default function ClubPublicContent({ club, selectedTab, onTabChange, exposureRef, activities, membershipAction, api, sessionKey, editable, editorialState, pendingDescriptionFiles, onEditDescription, onEditMembership, onEditSchedule, tagEditor, featuredGift, showMissions = true }) {
    const uid = useId();
    const [previewTab, setPreviewTab] = useState('overview');
    const [editing, setEditing] = useState(false);
    const publicEditorial = useEditorialContent(editorialState ? null : api, 'club', club.id, sessionKey);
    const source = editorialState ?? publicEditorial;
    const editorial = pendingDescriptionFiles?.length ? { ...source,
        descriptionFiles: [...pendingDescriptionFiles, ...source.descriptionFiles] } : source;
    const editAdditional = editable && editorial.data?.canEdit && editorial.data.body ? () => setEditing(true) : undefined;
    const requestedTab = selectedTab ?? previewTab;
    const hasClubApi = Boolean(api && Number(club.id) > 0);
    const visibleTabs = TABS.filter(({ id }) => {
        if (id === 'missions') return hasClubApi && showMissions;
        return id !== 'rewards' || hasClubApi;
    });
    const active = requestedTab === 'rules' ? 'membership' : visibleTabs.find(({ id }) => id === requestedTab)?.id ?? 'overview';
    const tabs = useRef({});
    const select = onTabChange ?? setPreviewTab;
    const focusTab = (tab) => {
        tabs.current[tab]?.focus();
        select(tab);
    };
    const handleTabKey = (event) => {
        const index = visibleTabs.findIndex(({ id }) => id === active);
        const destination = {
            ArrowLeft: (index + visibleTabs.length - 1) % visibleTabs.length,
            ArrowRight: (index + 1) % visibleTabs.length,
            Home: 0,
            End: visibleTabs.length - 1,
        }[event.key];
        if (destination === undefined) return;
        event.preventDefault();
        focusTab(visibleTabs[destination].id);
    };

    const membershipPanels = <MembershipPanels club={club} action={membershipAction}
        onEditMembership={editable ? onEditMembership : undefined} />;
    const panels = {
        overview: <Overview club={club} select={focusTab} editorial={editorial}
            onEditSchedule={editable ? onEditSchedule : undefined} membershipPanels={membershipPanels} tagEditor={tagEditor} />,
        about: (
            <div className="club-public-columns">
                <AboutPanel club={club} editorial={editorial}
                    onEditDescription={onEditDescription} onEditAdditional={editAdditional} tagEditor={tagEditor} />
                <LeadersPanel leaders={club.publicLeaders} />
            </div>
        ),
        activities: (
            <div className="club-public-columns">
                {activities && (
                    <Panel title="Hoạt động công khai" icon={CalendarDays}>
                        <ClubPublicActivities result={activities} clubId={club.id} />
                    </Panel>
                )}
                <SchedulePanel club={club} onEdit={editable ? onEditSchedule : undefined} />
            </div>
        ),
        membership: (
            <div className="club-public-stack">
                {membershipPanels}
                <ApplicationSteps />
            </div>
        ),
        rewards: (
            <div className="club-public-panel">
                <ClubRewardPlacements key={`${sessionKey}:${club.id}`} api={api} clubId={club.id}
                    allowManage={editable} featuredGift={featuredGift} />
            </div>
        ),
        missions: <AchievementMissions key={sessionKey + ':' + club.id} api={api} clubId={club.id} embedded />,
        contact: (
            <div className="club-public-reading">
                <ContactPanel club={club} />
            </div>
        ),
    };

    return (
        <div className="club-public-content">
            <ClubPublicContests key={`${sessionKey}:${club.id}`} api={api} clubId={club.id} sessionKey={sessionKey} />
            <DetailTabBar listRef={exposureRef} role="tablist" aria-label="Nội dung trang CLB">
                {visibleTabs.map(({ id, label, icon: Icon }) => (
                    <button
                        key={id}
                        ref={(element) => { tabs.current[id] = element; }}
                        type="button"
                        role="tab"
                        id={`${uid}-tab-${id}`}
                        aria-selected={active === id}
                        aria-controls={`${uid}-panel-${id}`}
                        tabIndex={active === id ? 0 : -1}
                        onKeyDown={handleTabKey}
                        onClick={() => { if (id !== active) select(id); }}
                    >
                        <Icon size={17} aria-hidden="true" />{label}
                    </button>
                ))}
            </DetailTabBar>
            {visibleTabs.map(({ id }) => (
                <div key={id} id={`${uid}-panel-${id}`} role="tabpanel" aria-labelledby={`${uid}-tab-${id}`}
                    tabIndex={active === id ? 0 : -1} hidden={active !== id}>
                    {active === id && panels[id]}
                </div>
            ))}
            {editing && editAdditional && <EditorialEditor editorial={editorial} fallback={club.description} onClose={() => setEditing(false)} />}
        </div>
    );
}
