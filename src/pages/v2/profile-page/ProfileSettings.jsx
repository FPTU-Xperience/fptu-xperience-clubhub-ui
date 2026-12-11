import { useEffect, useId, useState } from 'react';
import { CalendarDays, Moon, Sun } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTheme } from '../../../context/ThemeContext';
import './ProfileSettings.scss';

const activityReminderPath = '/api/activities/me/reminder-preference';
const reminderMinuteOptions = [15, 30];

function ActivityReminderSettings({ api }) {
    const reminderHelpId = useId();
    const [attempt, setAttempt] = useState(0);
    const [saved, setSaved] = useState(null);
    const [draft, setDraft] = useState(null);
    const [loadError, setLoadError] = useState('');
    const [feedback, setFeedback] = useState(null);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        const controller = new AbortController();
        api.request(activityReminderPath, { cache: 'no-store', signal: controller.signal })
            .then(({ leadMinutes }) => {
                if (!reminderMinuteOptions.includes(leadMinutes)) throw new Error('Invalid reminder preference');
                if (!controller.signal.aborted) setSaved(leadMinutes);
            })
            .catch((error) => {
                if (controller.signal.aborted) return;
                setLoadError(error.status === 404
                    ? 'Máy chủ hiện chưa hỗ trợ cấu hình mốc nhắc hoạt động.'
                    : 'Không thể tải mốc nhắc hoạt động.');
            });
        return () => controller.abort();
    }, [api, attempt]);

    const minutes = draft ?? saved;
    const canSave = saved !== null && minutes !== saved && !saving;
    const save = async (event) => {
        event.preventDefault();
        if (!canSave) return;
        setFeedback(null);
        setSaving(true);
        try {
            const { leadMinutes } = await api.request(activityReminderPath, {
                method: 'PUT',
                body: JSON.stringify({ leadMinutes: minutes }),
            });
            if (leadMinutes !== minutes) throw new Error('Unconfirmed reminder preference');
            setSaved(leadMinutes);
            setDraft(null);
            setFeedback({ text: 'Đã lưu mốc nhắc hoạt động.' });
        } catch {
            setFeedback({ error: true, text: 'Không thể lưu mốc nhắc hoạt động. Vui lòng thử lại.' });
        } finally {
            setSaving(false);
        }
    };

    return (
        <form className="v2-profile-panel" onSubmit={save}>
            <h2>Nhắc trước khi hoạt động bắt đầu</h2>
            <div className="v2-profile-setting-time-inputs">
                <label>
                    Mốc báo trước
                    <select
                        aria-describedby={saved === null ? undefined : reminderHelpId}
                        value={minutes ?? ''}
                        disabled={saved === null || saving}
                        onChange={(event) => {
                            setDraft(Number(event.target.value));
                            setFeedback(null);
                        }}
                    >
                        {minutes === null && <option value="">Chọn mốc báo trước</option>}
                        {reminderMinuteOptions.map((option) => (
                            <option key={option} value={option}>{option} phút</option>
                        ))}
                    </select>
                </label>
                {saved !== null && (
                    <small id={reminderHelpId}>ClubHub gửi một lời nhắc cho mỗi hoạt động bạn tham gia.</small>
                )}
            </div>
            <div className="v2-profile-settings-footer">
                {saved === null && !loadError && <p role="status">Đang tải mốc nhắc…</p>}
                {loadError ? (
                    <>
                        <p className="v2-profile-form-error" role="alert">{loadError}</p>
                        <button className="v2-button" type="button" onClick={() => {
                            setLoadError('');
                            setAttempt((previous) => previous + 1);
                        }}>Thử lại</button>
                    </>
                ) : (
                    <button className="v2-button v2-button--primary" type="submit" disabled={!canSave}>
                        {saving ? 'Đang lưu…' : 'Lưu mốc nhắc'}
                    </button>
                )}
            </div>
            {feedback && (
                <p className={feedback.error ? 'v2-profile-form-error' : undefined} role={feedback.error ? 'alert' : 'status'}>
                    {feedback.text}
                </p>
            )}
        </form>
    );
}

export default function ProfileSettings({ api }) {
    const { theme, toggleTheme } = useTheme();

    return (
        <div className="v2-profile-settings">
            <ActivityReminderSettings api={api} />
            <section className="v2-profile-panel">
                <h2>Giao diện & lịch học</h2>
                <div className="v2-profile-setting-row">
                    {theme === 'dark' ? <Moon size={18} aria-hidden="true" /> : <Sun size={18} aria-hidden="true" />}
                    <span>
                        <strong>Giao diện hiển thị</strong>
                        <small>{theme === 'dark' ? 'Đang dùng nền tối' : 'Đang dùng nền sáng'}</small>
                    </span>
                    <button type="button" className="v2-button" onClick={toggleTheme}>
                        {theme === 'dark' ? 'Chuyển nền sáng' : 'Chuyển nền tối'}
                    </button>
                </div>
                <div className="v2-profile-setting-row">
                    <CalendarDays size={18} aria-hidden="true" />
                    <strong>Lịch học cá nhân</strong>
                    <Link className="v2-button" to="/study-schedule">Mở lịch học</Link>
                </div>
            </section>
        </div>
    );
}
