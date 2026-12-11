import ActivityContest, { useActivityContest } from './ActivityContest';
import CertificateDefinitions from './CertificateDefinitions';

export default function ActivityRewardSettings({ api, activity, sessionKey, contest, certificates }) {
    const localContest = useActivityContest(api, contest ? null : activity.id, sessionKey);
    return (
        <>
            <ActivityContest api={api} activityId={activity.id} clubId={activity.clubId}
                contest={contest ?? localContest} settings rewardsOnly />
            {certificates && <CertificateDefinitions api={api} activityId={activity.id} />}
        </>
    );
}
