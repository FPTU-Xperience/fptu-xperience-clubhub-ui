import { useId, useRef, useState } from 'react';
import {
    ArrowRight, ArrowUpRight, BookOpen, CalendarDays, Clock3, Gift, Globe, LayoutGrid, Mail, MapPin,
    MessageCircle, Phone, ShieldCheck, Trophy, UserPlus, Users,
} from 'lucide-react';
import { DiscoveryTagSection } from '../DiscoveryTagFields';
import { campusLabel } from '../../../pages/v2/profile-options';
import { STUDY_DAYS } from '../../../pages/v2/study-schedule-data';
import DetailTabBar from '../common/DetailTabBar';
import { EditorialBody, EditorialEditor, useEditorialContent } from '../common/EditorialContent';
import ClubPublicActivities from './ClubPublicActivities';
import ClubPublicContests from './ClubPublicContests';
import './ClubPublicContent.scss';

const TABS = [
    { id: 'overview', label: 'Tổng quan', icon: LayoutGrid },
    { id: 'about', label: 'Giới thiệu', icon: BookOpen },
    { id: 'activities', label: 'Hoạt động', icon: CalendarDays },
    { id: 'membership', label: 'Tham gia CLB', icon: UserPlus },
    { id: 'rules', label: 'Nội quy', icon: ShieldCheck },
    { id: 'contact', label: 'Liên hệ', icon: Mail },
];

const missingRules = 'CLB chưa công bố nội quy riêng.';
const missingRequirements = 'CLB chưa công bố điều kiện tuyển thành viên.';
const missingDescription = 'CLB chưa cập nhật phần giới thiệu.';

export function ClubRulesContent({ rules }) {
    return rules?.trim() ? (
        <div className="club-public-prose">{rules}</div>
    ) : (
        <p className="club-public-empty">{missingRules} Bạn có thể hỏi ban chủ nhiệm trước khi nộp hồ sơ.</p>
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

function excerpt(value) {
    const text = value?.trim().replace(/\s+/g, ' ');
    if (!text || text.length <= 150) return text;
    const boundary = text.lastIndexOf(' ', 150);
    return `${text.slice(0, boundary > 110 ? boundary : 150)}…`;
}

function AboutPanel({ club, overview, onOpen, editorial, onEditDescription, onEditAdditional, tagEditor }) {
    return (
        <Panel title="Giới thiệu CLB" icon={BookOpen} className={overview ? 'club-public-intro' : ''}>
            <EditorialBody editorial={editorial} fallback={club.description?.trim() || missingDescription} fallbackClass="club-public-prose" />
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

function SchedulePanel({ club, onOpen }) {
    const schedule = club.schedule;
    const days = STUDY_DAYS.filter((_, index) => schedule?.weekdays.includes(index + 1));
    const hasSchedule = days.length > 0 && schedule.startTime && schedule.endTime;

    return (
        <Panel title="Lịch sinh hoạt" icon={CalendarDays}>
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
            {onOpen && <DetailButton onClick={onOpen}>Xem hoạt động</DetailButton>}
        </Panel>
    );
}

function LeadersPanel({ leaders }) {
    if (!leaders?.length) return null;
    return (
        <Panel title="Ban điều hành" icon={Users}>
            <ul className="club-public-leaders">
                {leaders.map(({ displayName, roleLabel }, index) => (
                    <li key={`${displayName}:${roleLabel}:${index}`}>
                        <span className="club-public-initial" aria-hidden="true">
                            {displayName.trim().split(/\s+/).slice(-2).map((word) => word[0]).join('').toUpperCase()}
                        </span>
                        <div><strong>{displayName}</strong><small>{roleLabel}</small></div>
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

function RecruitmentStatus({ club }) {
    const label = club.isRecruiting ? 'Đang tuyển thành viên'
        : club.hasRecruitmentStatus ? 'Chưa mở tuyển' : 'Chưa công bố đợt tuyển';
    return <span className={`club-public-status${club.isRecruiting ? ' is-open' : ''}`}>{label}</span>;
}

function MembershipPanel({ club, action }) {
    return (
        <div className="club-public-columns">
            <Panel title="Điều kiện và cách tham gia" icon={UserPlus}>
                <RecruitmentStatus club={club} />
                <p className="club-public-prose">{club.membershipRequirements?.trim() || missingRequirements}</p>
                {action && <div className="club-public-membership-action">{action}</div>}
            </Panel>
            <Panel title="Chuẩn bị hồ sơ" icon={BookOpen}>
                <ol className="club-public-steps">
                    <li><strong>Cập nhật hồ sơ cá nhân</strong><p>Kiểm tra ngày sinh và số điện thoại để ClubHub điền vào đơn.</p></li>
                    <li><strong>Điền đơn gia nhập</strong><p>Nêu lý do muốn tham gia, đọc nội quy và xác nhận cam kết với CLB.</p></li>
                    <li><strong>Theo dõi phản hồi</strong><p>Sau khi gửi, xem trạng thái hồ sơ trong mục Đơn của tôi.</p></li>
                </ol>
            </Panel>
        </div>
    );
}

function PlansPanel({ club }) {
    return (
        <Panel title="Sự kiện và chương trình dự kiến" icon={CalendarDays}>
            <p className="club-public-prose">{club.majorEvents?.trim() || 'CLB chưa công bố kế hoạch sự kiện.'}</p>
        </Panel>
    );
}

function Overview({ club, activities, select, editorial, tagEditor }) {
    const hasPlans = Boolean(club.majorEvents?.trim());
    return (
        <div className="club-public-stack club-public-overview">
            <div className="club-public-overview-lead">
                <AboutPanel club={club} overview onOpen={() => select('about')} editorial={editorial} tagEditor={tagEditor} />
                <SchedulePanel club={club} onOpen={() => select('activities')} />
            </div>
            {(activities || hasPlans) && (
                <div className="club-public-summary-grid">
                    {activities && (
                        <Panel title="Hoạt động nổi bật" icon={CalendarDays}>
                            <ClubPublicActivities result={activities} clubId={club.id} compact />
                            <DetailButton onClick={() => select('activities')}>Xem lịch và hoạt động</DetailButton>
                        </Panel>
                    )}
                    {hasPlans && <PlansPanel club={club} />}
                </div>
            )}
            <div className="club-public-summary-grid">
                <Panel title="Tham gia CLB" icon={UserPlus}>
                    <RecruitmentStatus club={club} />
                    <p className="club-public-prose">{excerpt(club.membershipRequirements) || missingRequirements}</p>
                    <DetailButton onClick={() => select('membership')}>Xem cách tham gia</DetailButton>
                </Panel>
                <Panel title="Nội quy CLB" icon={ShieldCheck}>
                    <p className="club-public-prose">{excerpt(club.rules) || missingRules}</p>
                    <DetailButton onClick={() => select('rules')}>Xem nội quy</DetailButton>
                </Panel>
            </div>
            <div className="club-public-summary-grid">
                <LeadersPanel leaders={club.publicLeaders} />
                <ContactPanel club={club} onOpen={() => select('contact')} />
            </div>
        </div>
    );
}

export default function ClubPublicContent({ club, selectedTab, onTabChange, exposureRef, activities, membershipAction, api, sessionKey, editable, editorialState, pendingDescriptionFiles, onEditDescription, rewardPanel, contestPanel, tagEditor, contestRevision = 0 }) {
    const uid = useId();
    const [previewTab, setPreviewTab] = useState('overview');
    const [editing, setEditing] = useState(false);
    const publicEditorial = useEditorialContent(editorialState ? null : api, 'club', club.id, sessionKey);
    const source = editorialState ?? publicEditorial;
    const editorial = pendingDescriptionFiles?.length ? { ...source,
        descriptionFiles: [...pendingDescriptionFiles, ...source.descriptionFiles] } : source;
    const editAdditional = editable && editorial.data?.canEdit && editorial.data.body ? () => setEditing(true) : undefined;
    const tabItems = [
        ...TABS,
        ...(contestPanel ? [{ id: 'contest', label: 'Giải đấu', icon: Trophy }] : []),
        ...(rewardPanel ? [{ id: 'rewards', label: 'Phần thưởng', icon: Gift }] : []),
    ];
    const active = tabItems.find(({ id }) => id === (selectedTab ?? previewTab))?.id ?? 'overview';
    const tabs = useRef({});
    const select = onTabChange ?? setPreviewTab;
    const focusTab = (tab) => {
        tabs.current[tab]?.focus();
        select(tab);
    };
    const handleTabKey = (event) => {
        const index = tabItems.findIndex(({ id }) => id === active);
        const destination = {
            ArrowLeft: (index + tabItems.length - 1) % tabItems.length,
            ArrowRight: (index + 1) % tabItems.length,
            Home: 0,
            End: tabItems.length - 1,
        }[event.key];
        if (destination === undefined) return;
        event.preventDefault();
        focusTab(tabItems[destination].id);
    };

    const panels = {
        overview: <Overview club={club} activities={activities} select={focusTab} editorial={editorial} tagEditor={tagEditor} />,
        about: (
            <div className="club-public-columns">
                <AboutPanel club={club} editorial={editorial}
                    onEditDescription={onEditDescription} onEditAdditional={editAdditional} tagEditor={tagEditor} />
                <LeadersPanel leaders={club.publicLeaders} />
            </div>
        ),
        activities: (
            <div className="club-public-columns">
                <div className="club-public-stack">
                    {activities && (
                        <Panel title="Hoạt động công khai" icon={CalendarDays}>
                            <ClubPublicActivities result={activities} clubId={club.id} />
                        </Panel>
                    )}
                    <PlansPanel club={club} />
                </div>
                <SchedulePanel club={club} />
            </div>
        ),
        contest: contestPanel,
        rewards: rewardPanel,
        membership: <MembershipPanel club={club} action={membershipAction} />,
        rules: (
            <Panel title="Nội quy câu lạc bộ" icon={ShieldCheck} className="club-public-reading">
                <ClubRulesContent rules={club.rules} />
            </Panel>
        ),
        contact: (
            <div className="club-public-reading">
                <ContactPanel club={club} />
            </div>
        ),
    };

    return (
        <div className="club-public-content">
            <ClubPublicContests key={`${sessionKey}:${club.id}:${contestRevision}`} api={api} clubId={club.id} sessionKey={sessionKey} />
            <DetailTabBar listRef={exposureRef} role="tablist" aria-label="Nội dung trang CLB">
                {tabItems.map(({ id, label, icon: Icon }) => (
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
            {tabItems.map(({ id }) => (
                <div key={id} id={`${uid}-panel-${id}`} role="tabpanel" aria-labelledby={`${uid}-tab-${id}`}
                    tabIndex={active === id ? 0 : -1} hidden={active !== id}>
                    {active === id && panels[id]}
                </div>
            ))}
            {editing && editAdditional && <EditorialEditor editorial={editorial} fallback={club.description} onClose={() => setEditing(false)} />}
        </div>
    );
}
