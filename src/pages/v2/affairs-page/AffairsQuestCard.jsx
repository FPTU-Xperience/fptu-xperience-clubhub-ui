import { ArrowUpRight, CalendarDays, CheckCircle2, Users } from 'lucide-react';
import QuestRewards from './QuestRewards';
import './StudentQuests.css';

const dateFormat = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium', timeZone: 'Asia/Ho_Chi_Minh' });
const count = (value) => (Number.isFinite(value) ? value.toLocaleString('vi-VN') : '—');

export default function AffairsQuestCard({ quest, rewards, statusLabel, onOpen, managementLink }) {
    const deadline = quest.deadline?.split('T')[0];
    const deadlineTime = deadline ? Date.parse(`${deadline}T00:00:00+07:00`) : NaN;

    return (
        <article className="campus-quest-card">
            <div className="campus-quest-meta">
                {Number.isFinite(deadlineTime) && (
                    <span className="campus-quest-deadline">
                        <CalendarDays size={15} aria-hidden="true" /> Hạn {dateFormat.format(deadlineTime)}
                    </span>
                )}
                <span className="campus-quest-status affairs-quest-status" data-state={quest.status}>
                    {statusLabel}
                </span>
            </div>
            <h3>{quest.title}</h3>
            {quest.description && <p className="campus-quest-description">{quest.description}</p>}
            <QuestRewards state={rewards} questId={quest.id} showStudentStatus={false} />
            <div className="affairs-quest-stats">
                {quest.semesterCode && <span className="affairs-semester">{quest.semesterCode}</span>}
                <span>
                    <Users size={15} aria-hidden="true" />
                    <strong>{count(quest.joinedCount)}</strong> tham gia
                </span>
                <span>
                    <CheckCircle2 size={15} aria-hidden="true" />
                    <strong>{count(quest.completedCount)}</strong> hoàn thành
                </span>
            </div>
            <div className="affairs-card-actions">
                <button type="button" onClick={onOpen} aria-label={`Chi tiết ${quest.title}`}>
                    Xem chi tiết <ArrowUpRight size={16} aria-hidden="true" />
                </button>
                {managementLink}
            </div>
        </article>
    );
}
