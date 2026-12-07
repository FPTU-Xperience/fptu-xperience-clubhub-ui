import React from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import AffairsCatalog from '../../src/pages/v2/affairs-page/AffairsCatalog.jsx';
const rows = [{ id: 42, title: 'Ngày hội sinh viên cấp trường', description: 'Hoạt động đã tạo tại Admin, hiện đang là bản nháp.', semesterId: 'FALL2026', publicationStatus: 'DRAFT', status: 'Scheduled', startTimeUtc: '2026-12-10T02:00:00Z', endTimeUtc: '2026-12-10T05:00:00Z', location: 'Hội trường', clubId: 0 },
    { id: 43, title: 'Workshop cấp trường đã công bố', description: 'Hoạt động công khai cho sinh viên.', semesterId: 'FALL2026', publicationStatus: 'PUBLISHED', status: 'Scheduled', startTimeUtc: '2026-12-11T02:00:00Z', endTimeUtc: '2026-12-11T05:00:00Z', location: 'Phòng hội thảo', clubId: 0 },
    { id: 44, title: 'Hoạt động kỳ trước', semesterId: 'SUMMER2026', publicationStatus: 'COMPLETED', status: 'Completed' }];
const api = { request: async (path) => ({ items: rows, page: Number(new URL(path, location.origin).searchParams.get('page')), totalPages: 1 }) };
createRoot(document.getElementById('root')).render(<MemoryRouter><main className="v2-affairs-page" style={{ padding: 24, maxWidth: 1100, margin: 'auto', fontFamily: 'system-ui', color: '#172033' }}>
    <header><small>CÔNG TÁC SINH VIÊN · FIXTURE CÔ LẬP</small><h1>Hoạt động cấp trường</h1></header>
    <AffairsCatalog api={api} sessionKey="fixture" section="activities" adminUrl="https://fptux-admin-ui.pages.dev/#/ctsv/activities?view=school" />
</main></MemoryRouter>);
