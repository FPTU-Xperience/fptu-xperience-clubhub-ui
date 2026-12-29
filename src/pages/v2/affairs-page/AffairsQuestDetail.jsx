import { useEffect, useState } from 'react';
import { ArrowUpRight, CalendarDays, CheckCircle2, Gift, Target, Users } from 'lucide-react';
import MissionActivities, { MissionActivityRow } from '../../../components/v2/common/MissionActivities';
import useMissionAvailability from '../../../components/v2/common/useMissionAvailability';
import V2Modal from '../../../components/v2/common/modal/V2Modal';
import { linkedMissionActivities } from '../../../services/mission-availability';
import './AffairsQuestDetail.css';

const statuses = { draft: 'Bản nháp', published: 'Đã công bố', paused: 'Tạm dừng', completed: 'Đã hoàn tất' };
const pillars = {
    Academic: 'Học thuật',
    Research: 'Nghiên cứu',
    Community: 'Cộng đồng',
    CultureSports: 'Văn hóa & thể thao',
    Entrepreneurship: 'Khởi nghiệp',
    Global: 'Hội nhập',
};
const campuses = {
    HAN: 'Hà Nội',
    HCM: 'TP. Hồ Chí Minh',
    DAN: 'Đà Nẵng',
    CT: 'Cần Thơ',
    QN: 'Quy Nhơn',
    GLOBAL: 'Toàn trường',
};
const number = (value) => (Number.isFinite(value) ? value.toLocaleString('vi-VN') : '—');
const date = (value) =>
    value
        ? new Date(value.length === 10 ? `${value}T00:00:00+07:00` : value).toLocaleDateString('vi-VN', {
              timeZone: 'Asia/Ho_Chi_Minh',
          })
        : 'Không giới hạn';
const eligibleActivityIds = (row) => row.criteria?.eligibleActivityIds ?? row.eligibleActivityIds ?? [];

export default function AffairsQuestDetail({ quest, api, adminUrl, onClose }) {
    const [state, setState] = useState({ loading: true, row: quest });
    const [revision, retry] = useState(0);
    useEffect(() => {
        const controller = new AbortController();
        const { signal } = controller;
        setState((current) => ({ ...current, loading: true, error: '' }));

        async function load() {
            let row = quest;
            let error = '';
            try {
                const detail = await api.request(`/api/v1/quests/${encodeURIComponent(quest.id)}`, { signal });
                if (String(detail?.id) !== String(quest.id)) throw new Error('Máy chủ trả về nhiệm vụ không khớp.');
                row = detail;
            } catch (issue) {
                error = issue.message;
            }
            if (!signal.aborted) setState({ row, error, loading: false });
        }

        load();
        return () => controller.abort();
    }, [api, quest, revision]);
    const row = state.row,
        criteria = row.criteria;
    const activityIds = eligibleActivityIds(row);
    const { availability, loading: checkingActivities, error: activityError } = useMissionAvailability(api, {
        enabled: activityIds.length > 0,
        revision,
    });
    const activities = linkedMissionActivities(activityIds, availability);
    const loadingActivities = state.loading || checkingActivities;
    return (
        <V2Modal
            wide
            title="Chi tiết nhiệm vụ & phần thưởng"
            onClose={onClose}
            className="affairs-quest-modal"
            footer={
                <>
                    <button type="button" className="v2-button" onClick={onClose}>
                        Đóng
                    </button>
                    {adminUrl && (
                        <a
                            className="v2-button affairs-admin-button"
                            href={adminUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                        >
                            Quản lý ở Admin <ArrowUpRight size={17} aria-hidden="true" />
                        </a>
                    )}
                </>
            }
        >
            <div className="affairs-quest-detail">
                <header className="affairs-detail-hero">
                    <span className="affairs-detail-symbol">
                        <Gift size={30} strokeWidth={1.5} aria-hidden="true" />
                    </span>
                    <div>
                        <div className="affairs-detail-tags">
                            <span>{row.semesterCode || 'Chưa có học kỳ'}</span>
                            <span className="campus-quest-status affairs-quest-status" data-state={row.status}>
                                {statuses[row.status] || row.status}
                            </span>
                        </div>
                        <h3>{row.title}</h3>
                        <p>
                            {campuses[row.campusCode] || row.campusCode} · {row.kind || 'Nhiệm vụ'}
                        </p>
                    </div>
                </header>
                {state.loading && <p role="status">Đang cập nhật thông tin và tiến độ…</p>}
                {state.error && (
                    <div role="alert">
                        Không cập nhật được chi tiết: {state.error}. Đang hiển thị dữ liệu từ danh sách.{' '}
                        <button type="button" onClick={() => retry((n) => n + 1)}>
                            Thử lại
                        </button>
                    </div>
                )}
                <dl className="affairs-detail-stats">
                    <div>
                        <dt>
                            <Users size={17} aria-hidden="true" /> Đã tham gia
                        </dt>
                        <dd>{number(row.joinedCount)}</dd>
                    </div>
                    <div>
                        <dt>
                            <CheckCircle2 size={17} aria-hidden="true" /> Đã hoàn thành
                        </dt>
                        <dd>{number(row.completedCount)}</dd>
                    </div>
                    <div>
                        <dt>
                            <Target size={17} aria-hidden="true" /> Mục tiêu tham gia
                        </dt>
                        <dd>{number(row.targetParticipants)}</dd>
                    </div>
                </dl>
                <div className="affairs-detail-columns">
                    <section className="affairs-detail-section">
                        <h4>Giới thiệu nhiệm vụ</h4>
                        <p className="affairs-detail-description">{row.description || 'Chưa có mô tả.'}</p>
                    </section>
                    <section className="affairs-detail-section">
                        <h4>Thời gian & đối tượng</h4>
                        <dl className="affairs-detail-facts">
                            <div>
                                <dt>
                                    <CalendarDays size={15} aria-hidden="true" /> Hạn hoàn thành
                                </dt>
                                <dd>{date(row.deadline)}</dd>
                            </div>
                            <div>
                                <dt>Đối tượng</dt>
                                <dd>{row.scope || 'Chưa cấu hình'}</dd>
                            </div>
                            <div>
                                <dt>Lĩnh vực</dt>
                                <dd>{pillars[row.category] || row.category || 'Chưa cấu hình'}</dd>
                            </div>
                        </dl>
                    </section>
                </div>
                <section className="affairs-detail-section">
                    <h4>
                        <CheckCircle2 size={18} aria-hidden="true" /> Điều kiện hoàn thành
                    </h4>
                    {criteria ? (
                        <>
                            <dl className="affairs-detail-criteria">
                                <div>
                                    <dt>Trụ cột trải nghiệm</dt>
                                    <dd>{pillars[criteria.targetPillar] || criteria.targetPillar}</dd>
                                </div>
                                <div>
                                    <dt>Đóng góp đã xác minh</dt>
                                    <dd>Tối thiểu {number(criteria.minimumVerifiedContributions)}</dd>
                                </div>
                                <div>
                                    <dt>Điểm phân bổ từ hoạt động</dt>
                                    <dd>Tối thiểu {number(criteria.minimumAllocatedPoints)}</dd>
                                </div>
                            </dl>
                            <p className="affairs-detail-note">
                                Chỉ đóng góp đã được xác minh từ các hoạt động đủ điều kiện mới được tính vào tiến độ.
                            </p>
                        </>
                    ) : (
                        <p>
                            Chưa cấu hình tiêu chí xác minh. Mở quản lý ở Admin để thiết lập điều kiện trước khi công
                            bố.
                        </p>
                    )}
                </section>
                {loadingActivities || activities.length > 0 ? (
                    <MissionActivities count={activities.length} label="Hoạt động đủ điều kiện" loading={loadingActivities}>
                        {activities.map(({ id, title }) => (
                            <MissionActivityRow
                                key={id}
                                to={`/activities/${encodeURIComponent(id)}?from=ctsv`}
                                title={title}
                                onClick={onClose}
                            />
                        ))}
                    </MissionActivities>
                ) : (
                    <section className="affairs-detail-section">
                        <h4>Hoạt động đủ điều kiện</h4>
                        {activityError ? (
                            <p role="alert">
                                Chưa kiểm tra được hoạt động còn mở đăng ký.{' '}
                                <button type="button" onClick={() => retry((n) => n + 1)}>Thử lại</button>
                            </p>
                        ) : (
                            <p>{activityIds.length ? 'Hiện không có hoạt động còn mở đăng ký.' : 'Chưa có hoạt động được liên kết.'}</p>
                        )}
                    </section>
                )}
                <aside className="affairs-detail-recognition">
                    <Gift size={22} aria-hidden="true" />
                    <div>
                        <h4>Ghi nhận từ đóng góp thực tế</h4>
                        <p>
                            XP được ghi nhận theo hoạt động nguồn. Phần thưởng đã liên kết được trao tự động khi sinh
                            viên hoàn thành nhiệm vụ.
                        </p>
                    </div>
                </aside>
            </div>
        </V2Modal>
    );
}
