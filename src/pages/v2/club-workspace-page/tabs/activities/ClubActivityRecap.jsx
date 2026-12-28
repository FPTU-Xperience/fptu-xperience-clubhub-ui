import { useId, useState } from 'react';
import ActivityRecap from '../../../../../components/v2/activity-detail/ActivityRecap';
import ActivityClosingReport from '../../../../../components/v2/activity-detail/ActivityClosingReport';
import ActivityFinalRoles from '../../../../../components/v2/activity-detail/ActivityFinalRoles';

export default function ClubActivityRecap({ api, activityId, manager }) {
    const reportId = useId();
    const [suggestion, setSuggestion] = useState(null);
    const [reportRevision, setReportRevision] = useState(0);

    return (
        <div className="v2-club-recap">
            <div className="v2-activity-profile-panel v2-club-recap-intro">
                <div>
                    <h2>Recap nội bộ CLB</h2>
                    <p>{manager ? 'Xem góp ý của thành viên, tổng hợp kết quả và xem lại báo cáo trước khi gửi CTSV.'
                        : 'Chia sẻ góp ý với CLB trước khi ban quản lý gửi báo cáo kết thúc.'}</p>
                </div>
                {manager && <a className="v2-button" href={'#' + reportId}>Mở báo cáo kết thúc</a>}
            </div>
            <ActivityRecap api={api} activityId={activityId} reportRevision={reportRevision}
                onUseFeedback={manager ? (item) => setSuggestion({ item }) : undefined} />
            {manager && <>
                <ActivityFinalRoles api={api} activityId={activityId} />
                <ActivityClosingReport api={api} activityId={activityId} sectionId={reportId} suggestion={suggestion}
                    onReportChanged={() => setReportRevision((value) => value + 1)} />
            </>}
        </div>
    );
}
