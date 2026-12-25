import { Bell, RefreshCw, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import './NotificationPopover.scss';

export default function NotificationPopover({ status, data = [], retry, onClose, triggerRef, unreadCount, markRead, mutation, legacy, refreshError }) {
    const panelRef = useRef(null);
    const closeRef = useRef(null);
    const restoreFocus = useRef(true);
    useEffect(() => {
        const previous = document.activeElement;
        closeRef.current?.focus();
        return () => { if (restoreFocus.current && previous?.isConnected) previous.focus(); };
    }, []);
    useEffect(() => {
        const closeOnOutsidePress = (event) => {
            if (event.button !== 0 || panelRef.current?.contains(event.target) || triggerRef?.current?.contains(event.target)) return;
            restoreFocus.current = false;
            onClose();
        };
        document.addEventListener('pointerdown', closeOnOutsidePress, true);
        return () => document.removeEventListener('pointerdown', closeOnOutsidePress, true);
    }, [onClose, triggerRef]);
    const loading = status === 'loading';
    const messages = {
        empty: 'Bạn chưa có thông báo mới.',
        unavailable: 'Tính năng thông báo đang tạm gián đoạn.',
        forbidden: 'Bạn không có quyền xem thông báo này.',
        unauthorized: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
        error: 'Không thể tải thông báo. Vui lòng thử lại.',
    };
    return (
        <section ref={panelRef} id="v2-rail-notification-popover" className="v2-rail-notification-popover v2-notice-panel"
            role="dialog" aria-labelledby="v2-notice-title">
            <header className="v2-notice-heading">
                <div className="v2-notice-title"><Bell size={19} aria-hidden="true" /><h2 id="v2-notice-title">Thông báo</h2></div>
                <button ref={closeRef} className="v2-notice-close" type="button" onClick={onClose} aria-label="Đóng thông báo"><X size={18} /></button>
            </header>
            {(status === 'populated' || status === 'empty') && <div className="v2-notice-toolbar">
                {!legacy && unreadCount > 0 && <button className="v2-notice-refresh" type="button" disabled={mutation?.busy}
                    onClick={() => void markRead(null)}>Đọc tất cả</button>}
                <button className="v2-notice-refresh" type="button" onClick={retry}>
                    <RefreshCw size={14} aria-hidden="true" /><span>Làm mới</span>
                </button>
            </div>}
            {refreshError && <p role="status" className="v2-notice-refresh-error">Chưa tải được thông báo mới. Danh sách bên dưới là lần tải gần nhất.</p>}
            {mutation?.error && <p role="alert" className="v2-notice-state">{mutation.error}</p>}
            <div className="v2-notice-body" aria-busy={loading} tabIndex={0} aria-label="Nội dung thông báo">
                {loading ? <div className="v2-notice-state" role="status">
                    <span className="v2-notice-spinner" aria-hidden="true" /><p>Đang tải thông báo…</p>
                </div> : messages[status] ? <div className="v2-notice-state" role="status">
                    <Bell size={28} aria-hidden="true" /><p>{messages[status]}</p>
                    {status === 'error' && <button className="v2-notice-refresh" type="button" onClick={retry}><RefreshCw size={14} aria-hidden="true" />Thử lại</button>}
                </div> : <ul className="v2-notice-list" aria-label="Danh sách thông báo">
                    {data.map(notification => {
                        const content = <>
                            <div className="v2-notice-card-heading"><strong>{notification.title}</strong>
                                {!notification.isRead && <span className="v2-notice-unread-dot" aria-hidden="true" />}
                            </div>
                            <p>{notification.message}</p>
                            <div className="v2-notice-card-footer">
                                <time dateTime={notification.createdAt}>{Number.isFinite(Date.parse(notification.createdAt))
                                    ? new Date(notification.createdAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'medium', timeStyle: 'short' }) : 'Chưa rõ thời gian'}</time>
                                <span>{notification.isRead ? 'Đã đọc' : 'Chưa đọc'}</span>
                            </div>
                        </>;
                        return <li key={notification.id} className={notification.isRead ? 'is-read' : 'is-unread'}>
                            {notification.targetPath ? <Link className="v2-notice-target" to={notification.targetPath}
                                aria-label={`Mở thông báo ${notification.title}`}
                                onClick={() => {
                                    if (!legacy && !notification.isRead) void markRead(notification.id);
                                    onClose();
                                }}>{content}</Link> : content}
                            {!legacy && !notification.isRead && <button type="button" className="v2-notice-refresh v2-notice-mark-read"
                                disabled={mutation?.busy} onClick={() => void markRead(notification.id)}>Đánh dấu đã đọc</button>}
                        </li>;
                    })}
                </ul>}
            </div>
        </section>
    );
}
