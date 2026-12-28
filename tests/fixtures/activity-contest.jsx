import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import ActivityContest, { useActivityContest } from '../../src/components/v2/activity-detail/ActivityContest.jsx';

const manager = new URLSearchParams(location.search).get('actor') !== 'student';
const rewardId = '11111111-1111-1111-1111-111111111111';
let board = { activityId: 42, enabled: false, version: crypto.randomUUID(), canManage: manager, canConfigure: manager };
const people = [{ userId: 100, displayName: 'Nguyễn Minh Anh', score: 0, rank: 0 }, { userId: 101, displayName: 'Trần Gia Bảo', score: 0, rank: 0 }];
const api = { async request(path, options = {}) {
    if (path.includes('/rewards')) return { items: [{ id: rewardId, label: 'Huy hiệu quán quân', status: 'PUBLISHED' }] };
    if (!options.method) return structuredClone(board);
    const body = JSON.parse(options.body);
    if (!manager) throw new Error('Forbidden');
    if (body.expectedVersion !== board.version) throw new Error('Stale contest');
    if (options.method === 'PUT') board = { ...board, ...body, version: crypto.randomUUID(), canScore: true, standings: people, scoreHistory: [], prizes: body.prizes.map(p => ({ ...p, label: 'Huy hiệu quán quân' })) };
    else {
        board = { ...board, version: crypto.randomUUID(), standings: board.standings.map(p => p.userId === body.userId ? { ...p, score: body.score, rank: 1 } : p), scoreHistory: [{ ...body, id: 1 }] };
    }
    return { activityId: 42, version: board.version, enabled: board.enabled };
} };
function Fixture() {
    const [phase, setPhase] = useState(0);
    const contest = useActivityContest(api, 42, phase);
    return <main style={{ maxWidth: 1100, margin: 'auto', padding: 16 }}><h1>Kiểm thử component Contest</h1><p>Dữ liệu cô lập trong fixture; không gọi production.</p>
        {manager && board.enabled && <button onClick={() => { board = { ...board, canConfigure: false, canScore: false, finalizedAt: new Date().toISOString(), awardedAt: new Date().toISOString() }; setPhase(phase + 1); }}>Fixture: chốt và trao quà</button>}
        <ActivityContest api={api} activityId={42} clubId={1} contest={contest} settings={manager}/>
    </main>;
}
createRoot(document.getElementById('root')).render(<MemoryRouter><Fixture /></MemoryRouter>);
