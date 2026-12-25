import { Plus, Trash2 } from 'lucide-react';
import { useLayoutEffect, useRef } from 'react';
import {
    actionAllowsZeroXp, actionEstimate, changePlannedAttendees, formatXp, hasActionPeopleLimit, isCustomFixedAction,
    newAction, plannedParticipant, recruitmentCapacity, staffingRange,
} from './activity-application-data';

const defaultRole = { Leader: 'HOST', Organizer: 'STAFF' };

export function changeStaffIncluded(draft, includeStaff) {
    if (includeStaff) {
        const attendees = plannedParticipant(draft.actions)?.expectedPeople;
        const expectedPeople = staffingRange(attendees, 'Organizer').suggested;
        return { ...draft, includeStaff, actions: [...draft.actions, newAction({ name: 'Hỗ trợ hoạt động', contributionRole: 'Organizer', expectedPeople })] };
    }
    const removed = new Set(draft.actions.filter((action) => action.contributionRole === 'Organizer').map((action) => action.clientId));
    const actionIds = draft.recruitment.actionIds.filter((id) => !removed.has(id));
    return {
        ...draft, includeStaff, actions: draft.actions.filter((action) => !removed.has(action.clientId)),
        staffing: draft.staffing.filter((row) => row.assignmentKind !== 'STAFF'),
        recruitment: { ...draft.recruitment, enabled: actionIds.length > 0, actionIds },
    };
}

export function setRecruiting(draft, clientId, enabled) {
    const actionIds = draft.recruitment.actionIds.filter((id) => id !== clientId);
    if (enabled) actionIds.push(clientId);
    return { ...draft, recruitment: { ...draft.recruitment, enabled: actionIds.length > 0, actionIds } };
}

export function IncludeStaff({ checked, update }) {
    return <label className="v2-application-check v2-action-plan-option">
        <input type="checkbox" checked={checked} onChange={(event) => {
            const included = event.target.checked;
            update((draft) => changeStaffIncluded(draft, included));
        }} /> Có Staff hỗ trợ
    </label>;
}

export default function FixedActionPlan({ draft, Field, update, changeAction }) {
    const attendees = plannedParticipant(draft.actions)?.expectedPeople ?? '';
    const listRef = useRef(null);
    const actionCount = draft.actions.length;
    const scrollable = actionCount > 5;
    useLayoutEffect(() => {
        const list = listRef.current;
        if (!scrollable) {
            list.style.removeProperty('--action-list-height');
            return;
        }
        const cards = Array.from(list.children).slice(0, 5);
        const measure = () => {
            const totalHeight = cards.reduce((sum, card) => sum + card.getBoundingClientRect().height, 0);
            const rowGap = Number.parseFloat(window.getComputedStyle(list).rowGap);
            if (totalHeight > 0) {
                list.style.setProperty('--action-list-height', `${totalHeight + rowGap * (cards.length - 1)}px`);
            }
        };
        measure();
        if (typeof ResizeObserver === 'undefined') return;
        const observer = new ResizeObserver(measure);
        cards.forEach((card) => observer.observe(card));
        return () => observer.disconnect();
    }, [actionCount, scrollable]);
    return <div className="v2-fixed-action-plan">
        <div className="v2-report-editor-card-heading">
            <h2>Hành động &amp; dự toán XP</h2>
            <button type="button" className="v2-button" disabled={draft.actions.length >= 100}
                onClick={() => update((current) => ({ ...current, actions: [...current.actions, newAction({ contributionRole: 'Contributor', expectedPeople: attendees })] }))}>
                <Plus size={16} /> Thêm hành động
            </button>
        </div>
        <label className="v2-xp-option">
            <span><strong id="xp-option-name">Không chấm XP</strong>
                <small id="xp-option-description">Vẫn phân công và điểm danh. Hoạt động không giữ quỹ hay cấp XP.</small>
            </span>
            <input type="checkbox" role="switch" aria-labelledby="xp-option-name" aria-describedby="xp-option-description" checked={Boolean(draft.withoutXp)} onChange={(event) => {
                const withoutXp = event.target.checked;
                update((current) => ({ ...current, withoutXp, actions: withoutXp ? current.actions : current.actions.map((action) =>
                    Number(action.basePoints) > 0 || actionAllowsZeroXp(current, action)
                        ? action : { ...action, basePoints: action.contributionRole === 'Leader' ? 75 : 50 }) }));
            }} />
        </label>
        <div className="v2-report-editor-grid">
            <Field label="Số người tham dự dự kiến" name="expectedPeople" type="number" min="1" max="100000" value={attendees}
                onChange={(value) => update((current) => ({ ...current, actions: changePlannedAttendees(current.actions, attendees, value) }))} />
            <IncludeStaff checked={draft.includeStaff} update={update} />
        </div>
        <div ref={listRef} className={`v2-action-plan-list${scrollable ? ' v2-action-plan-list--scrollable' : ''}`}
            role="region" aria-label="Danh sách hành động" tabIndex={scrollable ? 0 : undefined}>
            {draft.actions.map((action, index) => {
                const role = defaultRole[action.contributionRole];
                const allowsZeroXp = actionAllowsZeroXp(draft, action);
                const custom = isCustomFixedAction(action);
                const hasLimit = hasActionPeopleLimit(action, attendees);
                const range = role ? staffingRange(attendees, action.contributionRole) : null;
                return <article className="v2-action-plan-card" key={action.clientId}>
                    <div className="v2-report-editor-card-heading">
                        <h3>{action.name || 'Hành động mới'}</h3>
                        {custom && <button type="button" className="v2-button" aria-label={`Xóa ${action.name || 'hành động mới'}`}
                            onClick={() => update((current) => ({ ...setRecruiting(current, action.clientId, false),
                                actions: current.actions.filter((item) => item.clientId !== action.clientId),
                                staffing: current.staffing.filter((row) => row.actionClientId !== action.clientId) }))}>
                            <Trash2 size={15} /> Xóa
                        </button>}
                    </div>
                    {draft.withoutXp && !custom && !range ? <small>{draft.isContest && draft.contestRequiresAttendance === false ? 'Nộp bài cho' : 'Điểm danh cho'} {action.expectedPeople || 0} người dự kiến</small> : <div className="v2-report-editor-grid">
                        {custom && <Field label="Tên hành động" name={`action-name-${index}`} maxLength={120} value={action.name}
                            onChange={(value) => changeAction(action.clientId, 'name', value)} />}
                        {!draft.withoutXp && <Field label="XP mỗi người" name={`action-xp-${index}`} type="number" min={allowsZeroXp ? '0' : '0.0001'} max="100000" step="0.0001"
                            value={action.basePoints} onChange={(value) => changeAction(action.clientId, 'basePoints', value)} />}
                        {range && <Field label="Số người dự kiến" name={`action-count-${index}`} type="number" min={range.min} max={range.max}
                            value={action.expectedPeople} onChange={(value) => changeAction(action.clientId, 'expectedPeople', value)} />}
                    </div>}
                    {custom && <div className="v2-report-editor-grid">
                        <label className="v2-application-check v2-action-plan-option">
                            <input type="checkbox" checked={hasLimit} onChange={(event) => {
                                const hasPeopleLimit = event.target.checked;
                                update((current) => ({
                                    ...current,
                                    actions: current.actions.map((item) => item.clientId === action.clientId
                                        ? { ...item, hasPeopleLimit, expectedPeople: hasPeopleLimit ? item.expectedPeople : attendees }
                                        : item),
                                }));
                            }} /> Giới hạn số người được tính XP
                        </label>
                        {hasLimit && <Field label="Số người dự kiến" name={`action-count-${index}`} type="number"
                            min="1" max="100000" step="1" value={action.expectedPeople}
                            onChange={(value) => changeAction(action.clientId, 'expectedPeople', value)} />}
                    </div>}
                    {custom && <label className="v2-application-check"><input type="checkbox"
                        checked={draft.recruitment.actionIds.includes(action.clientId)}
                        onChange={(event) => {
                            const enabled = event.target.checked;
                            update((current) => setRecruiting(current, action.clientId, enabled));
                        }} /> Cho phép tuyển thêm người cho hành động này</label>}
                    {range && <small>Gợi ý {range.suggested} người ({range.min}–{range.max})</small>}
                    {!draft.withoutXp && <><small>{formatXp(action.basePoints || 0)} XP × {action.expectedPeople || 0} người</small>
                        <strong>{formatXp(actionEstimate(action, draft.scale, true).rawXp)} XP dự kiến</strong></>}
                </article>;
            })}
        </div>
    </div>;
}

export function FixedRecruitment({ draft, update, Field }) {
    const defaultActions = draft.actions.filter((item) => defaultRole[item.contributionRole]);
    return <section className="v2-action-plan-card">
        <h3>Tuyển bổ sung</h3>
        {defaultActions.map((action) => {
            const available = Math.max(0, recruitmentCapacity(draft, action));
            const enabled = draft.recruitment.actionIds.includes(action.clientId);
            return <label className="v2-application-check" key={action.clientId}>
                <input type="checkbox" checked={enabled} disabled={!enabled && available === 0} onChange={(event) => {
                    const checked = event.target.checked;
                    update((current) => setRecruiting(current, action.clientId, checked));
                }} /> {defaultRole[action.contributionRole] === 'HOST' ? 'Host' : 'Staff'} · {available} chỗ còn trống
            </label>;
        })}
        {draft.recruitment.enabled && <Field label="Ai có thể đăng ký" value={draft.recruitment.visibility}
            options={[[ 'PRIVATE', 'Nội bộ CLB' ], [ 'PUBLIC', 'Toàn trường' ]]}
            onChange={(value) => update((current) => ({ ...current, recruitment: { ...current.recruitment,
                visibility: value, eligibility: value === 'PRIVATE' ? 'CLUB_MEMBERS' : 'SCHOOL_STUDENTS' } }))} />}
    </section>;
}
