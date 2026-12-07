import {
    ArrowUpRight,
    CalendarDays,
    CheckCircle2,
    Gift,
    GraduationCap,
    Globe2,
    HeartHandshake,
    Lightbulb,
    Microscope,
    Trophy,
    Users,
} from 'lucide-react';

const pillars = {
    Academic: { label: 'Học thuật', icon: GraduationCap, tone: 'blue' },
    Research: { label: 'Nghiên cứu', icon: Microscope, tone: 'violet' },
    Community: { label: 'Cộng đồng', icon: HeartHandshake, tone: 'green' },
    CultureSports: { label: 'Văn hóa & thể thao', icon: Trophy, tone: 'peach' },
    Entrepreneurship: { label: 'Khởi nghiệp', icon: Lightbulb, tone: 'peach' },
    Global: { label: 'Hội nhập', icon: Globe2, tone: 'blue' },
};
const count = (value) => (Number.isFinite(value) ? value.toLocaleString('vi-VN') : '—');

export default function AffairsQuestCard({ quest, statusLabel, onOpen, managementLink }) {
    const pillar = pillars[quest.criteria?.targetPillar] || {
        label: 'Nhiệm vụ cấp trường',
        icon: Gift,
        tone: 'violet',
    };
    const Icon = pillar.icon;
    const deadline =
        quest.deadline && /^\d{4}-\d{2}-\d{2}$/.test(quest.deadline)
            ? quest.deadline.split('-').reverse().join('/')
            : null;
    return (
        <article className="affairs-quest-card">
            <div className={`affairs-quest-art is-${pillar.tone}`} aria-hidden="true">
                <span className="affairs-quest-art-ring" />
                <span className="affairs-quest-medallion">
                    <Icon size={44} strokeWidth={1.5} />
                </span>
                <span className="affairs-quest-art-label">{pillar.label}</span>
            </div>
            <div className="affairs-quest-body">
                <div className="affairs-card-meta">
                    <span>{quest.semesterCode || 'Chưa có học kỳ'}</span>
                    <span className={`affairs-status is-${quest.status}`}>{statusLabel}</span>
                </div>
                <h3>{quest.title}</h3>
                <p className="affairs-quest-description">
                    {quest.description || 'Xem chi tiết để kiểm tra tiêu chí và điều kiện tham gia.'}
                </p>
                <p className="affairs-quest-deadline">
                    <CalendarDays size={15} aria-hidden="true" />
                    {deadline ? `Đến ${deadline}` : 'Không giới hạn thời gian'}
                </p>
                <div className="affairs-quest-stats">
                    <span>
                        <Users size={16} aria-hidden="true" />
                        <strong>{count(quest.joinedCount)}</strong> tham gia
                    </span>
                    <span>
                        <CheckCircle2 size={16} aria-hidden="true" />
                        <strong>{count(quest.completedCount)}</strong> hoàn thành
                    </span>
                </div>
                <div className="affairs-card-actions">
                    <button type="button" onClick={onOpen} aria-label={`Chi tiết ${quest.title}`}>
                        Xem chi tiết <ArrowUpRight size={17} aria-hidden="true" />
                    </button>
                    {managementLink}
                </div>
            </div>
        </article>
    );
}
