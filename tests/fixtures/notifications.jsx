import React, { useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import NotificationPopover from '../../src/components/v2/common/leftrail/NotificationPopover';
import '../../src/styles/index.scss';
import '../../src/pages/v2/V2App.scss';
import '../../src/components/v2/common/leftrail/LeftRail.scss';
const query = new URLSearchParams(location.search);
document.documentElement.dataset.theme = query.get('theme') || 'light';
const data = Array.from({ length: 6 }, (_, index) => ({
    id: String(index), title: index ? 'Bản nháp báo cáo mới' : 'Báo cáo đã được phê duyệt',
    message: 'Báo cáo kỳ FALL2026 của Câu lạc bộ Công nghệ FPT đã được phê duyệt. ' + 'Nội dung thông báo dài để kiểm tra xuống dòng. '.repeat(3),
    isRead: index % 2 === 1, createdAt: '2026-10-21T07:16:00Z',
    targetPath: index === 0 ? '/reports/42' : undefined,
}));
function NotificationFixture() {
    const [open, setOpen] = useState(true);
    const triggerRef = useRef(null);
    return <div className="v2-app"><aside className="v2-left-rail">
        {open && <NotificationPopover status={query.get('state') || 'populated'} data={data} triggerRef={triggerRef}
            markRead={id => { document.body.dataset.read = id; }}
            retry={() => { document.body.dataset.retried = 'true'; }} onClose={() => setOpen(false)} />}
    </aside><main className="v2-public-content"><h1>Component validation</h1>
        <div style={{ position: 'fixed', top: 8, right: 8, zIndex: 100 }}>
            <button ref={triggerRef} type="button" aria-expanded={open} onClick={() => setOpen(current => !current)}>Mở thông báo</button>
            <button type="button" onClick={() => { document.body.dataset.outsideAction = 'true'; }}>Nút bên ngoài</button>
        </div>
    </main></div>;
}

createRoot(document.getElementById('root')).render(<MemoryRouter><NotificationFixture /></MemoryRouter>);
