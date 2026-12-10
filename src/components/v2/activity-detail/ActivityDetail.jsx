import { richTextPlain } from '../common/editorial-rich-text';
import { CalendarDays, MapPin } from 'lucide-react';
import { Link } from 'react-router-dom';
import V2Modal from '../common/modal/V2Modal';
import ActivityAttendance from './ActivityAttendance';
import './ActivityDetail.scss';
import { useEntityMedia } from '../../media/EntityMediaContext';

export default function ActivityDetail({ activity: input, onClose, manager }) {
    const activity = useEntityMedia('activity', input);
    if (!activity) return null;
    return (
        <V2Modal title={activity.title} onClose={onClose} wide>
            {activity.coverImageUrl && <img className="v2-activity-cover" src={activity.coverImageUrl} alt="" />}
            <span className="v2-activity-pill">
                {activity.status === 'COMPLETED'
                    ? 'Đã hoàn thành'
                    : activity.status === 'CANCELLED'
                      ? 'Đã hủy'
                      : activity.status === 'LIVE'
                        ? 'Đang diễn ra'
                        : 'Đã lên lịch'}
            </span>
            <p className="v2-activity-description">
                {richTextPlain(activity.description) ||
                    'Một buổi gặp gỡ để học điều mới, chia sẻ trải nghiệm và cùng tạo ra những kết nối ý nghĩa.'}
            </p>
            <div className="v2-activity-facts">
                <span>
                    <CalendarDays size={20} />
                    {activity.startTime
                        ? new Date(activity.startTime).toLocaleString('vi-VN')
                        : 'Đang cập nhật thời gian'}
                </span>
                <span>
                    <MapPin size={20} />
                    {activity.location || 'Đang cập nhật địa điểm'}
                </span>
            </div>
            <aside className="v2-activity-prepare">
                <h3>Bạn cần chuẩn bị gì?</h3>
                <p>Đến trước 10 phút, mang thẻ sinh viên và tinh thần sẵn sàng trải nghiệm.</p>
            </aside>
            <ActivityAttendance key={activity.id} activity={activity} manager={manager} />
            <div className="v2-activity-actions">
                {activity.clubCode && (
                    <Link className="v2-button" to={`/clubs/${encodeURIComponent(activity.clubCode)}`}>
                        Đến trang CLB
                    </Link>
                )}
                <Link className="v2-button primary" to={`/activities/${activity.id}`} state={{ activity }}>
                    Xem chi tiết
                </Link>
            </div>
        </V2Modal>
    );
}
