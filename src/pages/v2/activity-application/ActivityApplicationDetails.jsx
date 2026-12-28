import PersonProfileLink from '../../../components/v2/PersonProfileLink';
import { Link } from 'react-router-dom';
import { EditorialBody, EditorialGallery } from '../../../components/v2/common/EditorialContent';
import { applicationXpLabel } from '../../../services/activity-application-contract.js';
import { ACTION_ROLES, ACTIVITY_SCALES, formatXp, readApplicationObjectives } from './activity-application-data';

const scheduleFormat = new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short', timeStyle: 'short',
});

function ScheduleValue({ value }) {
    const timestamp = Date.parse(value);
    return Number.isFinite(timestamp) ? <time dateTime={value}>{scheduleFormat.format(timestamp)}</time> : '—';
}

export default function ActivityApplicationDetails({ receipt, editorial, eventNoun, activityTypeLabel, base }) {
    const actions = receipt.actions ?? [];
    const staffing = receipt.staffing ?? [];
    const recruitment = receipt.recruitment;
    const objectives = readApplicationObjectives(receipt).filter(({ title, description }) => title || description);
    const documents = editorial.descriptionFiles.filter(({ kind }) => kind === 'DOCUMENT');
    const media = editorial.descriptionFiles.filter(({ kind }) => kind === 'MEDIA');
    const actionName = (id) => actions.find(({ clientId }) => clientId === id)?.name || 'Hành động chưa có tên';

    return (
        <section className="v2-report-editor-card" aria-labelledby="application-details-heading">
            <h2 id="application-details-heading">Chi tiết hồ sơ #{receipt.id}</h2>
            {receipt.reviewReason && <p><strong>Ý kiến CTSV</strong> · {receipt.reviewReason}</p>}
            <dl className="v2-report-editor-summary">
                <div><dt>Học kỳ</dt><dd>{receipt.period || '—'}</dd></div>
                <div><dt>Loại {eventNoun}</dt><dd>{activityTypeLabel || receipt.activityTypeLabel || '—'}</dd></div>
                <div><dt>Quy mô</dt><dd>{ACTIVITY_SCALES.find(([key]) => key === receipt.scale)?.[1] || '—'}</dd></div>
                <div><dt>Phạm vi công bố</dt><dd>{receipt.isInternal === false ? 'Người dùng cùng campus' : 'Chỉ thành viên CLB'}</dd></div>
                <div><dt>Bắt đầu</dt><dd><ScheduleValue value={receipt.startTimeUtc} /></dd></div>
                <div><dt>Kết thúc</dt><dd><ScheduleValue value={receipt.endTimeUtc} /></dd></div>
                <div><dt>{receipt.venueIds?.length ? 'Phòng đề xuất' : 'Địa điểm'}</dt><dd>{receipt.location || '—'}</dd></div>
                <div><dt>Điểm đề xuất</dt><dd>{applicationXpLabel(receipt)}</dd></div>
                {receipt.tagSelection?.custom?.length > 0 && (
                    <div><dt>Thẻ</dt><dd>{receipt.tagSelection.custom.join(', ')}</dd></div>
                )}
            </dl>

            <h3>Nội dung {eventNoun}</h3>
            <EditorialBody editorial={editorial} fallback={receipt.description} />
            {(documents.length > 0 || media.length > 0) && <>
                <h3>Tệp đính kèm</h3>
                <EditorialGallery api={editorial.api} files={documents} kind="DOCUMENT" />
                <EditorialGallery api={editorial.api} files={media} kind="MEDIA" />
            </>}
            {objectives.length > 0 && <>
                <h3>Mục tiêu</h3>
                <ul>{objectives.map(({ title, description }, index) => (
                    <li key={index}>{title && <strong>{title}</strong>}{title && description && ' · '}{description}</li>
                ))}</ul>
            </>}

            {actions.length > 0 && <>
                <h3>Hành động dự kiến</h3>
                <div className="v2-application-table">
                    <table>
                        <thead><tr><th>Hành động</th><th>Vai trò</th><th>{receipt.fixedActionXp ? 'XP/người' : 'Điểm nền'}</th><th>Số người</th><th>Lượt/người</th><th>Xác minh</th></tr></thead>
                        <tbody>{actions.map((action) => (
                            <tr key={action.clientId}>
                                <td>{actionName(action.clientId)}</td>
                                <td>{ACTION_ROLES.find(([key]) => key === action.contributionRole)?.[1] || '—'}</td>
                                <td>{Number.isFinite(action.basePoints) ? formatXp(action.basePoints) : '—'}</td>
                                <td>{action.expectedPeople}</td>
                                <td>{action.expectedOccurrencesPerPerson}</td>
                                <td>{action.verificationMethod === 'ATTENDANCE' ? 'Điểm danh' : 'Nghiệm thu hành động'}</td>
                            </tr>
                        ))}</tbody>
                    </table>
                </div>
            </>}

            <h3>Phân công nội bộ</h3>
            {staffing.length ? <ul>{staffing.map((row) => (
                <li key={row.userId}>
                    <PersonProfileLink userId={row.userId}>{row.displayName || `Thành viên #${row.userId}`}</PersonProfileLink> · {actionName(row.actionClientId)}
                </li>
            ))}</ul> : <p>Chưa phân công.</p>}

            <h3>Tuyển bổ sung</h3>
            {recruitment?.positions?.length ? <>
                <p>{recruitment.visibility === 'PUBLIC' ? 'Công khai' : 'Nội bộ'} · {recruitment.eligibility === 'CLUB_MEMBERS' ? 'Thành viên CLB' : 'Sinh viên trường'}</p>
                <ul>{recruitment.positions.map((position) => (
                    <li key={position.actionClientId}>{actionName(position.actionClientId)} · {position.capacity} chỗ</li>
                ))}</ul>
            </> : <p>Không có vị trí tuyển bổ sung.</p>}

            {receipt.status === 'APPROVED' && Number.isSafeInteger(receipt.activityId) && receipt.activityId > 0 && (
                <Link className="v2-button" to={`${base || ''}/activities/${receipt.activityId}`}>Mở {eventNoun}</Link>
            )}
        </section>
    );
}
