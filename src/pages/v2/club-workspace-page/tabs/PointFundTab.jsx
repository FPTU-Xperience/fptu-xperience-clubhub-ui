import { useAuth } from '../../../../context/AuthContext';
import RawFundingBalance from '../../../../components/v2/activity-detail/RawFundingBalance';
import WorkspaceTabLayout from './WorkspaceTabLayout';

export default function PointFundTab({ workspace }) {
    const { api, user } = useAuth();
    const { clubId, semester } = workspace;
    const semesterId = semester?.code || semester?.reportPeriod || semester?.id;

    return (
        <WorkspaceTabLayout title="Quỹ điểm" description="Theo dõi điểm thô của CLB theo học kỳ.">
            {() => (
                <RawFundingBalance
                    key={`${user?.id}:${clubId}:${semesterId}`}
                    api={api}
                    clubId={clubId}
                    semesterId={semesterId}
                />
            )}
        </WorkspaceTabLayout>
    );
}
