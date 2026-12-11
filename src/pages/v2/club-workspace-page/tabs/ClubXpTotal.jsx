import { useCallback } from 'react';
import { useAuth } from '../../../../context/AuthContext';
import XpBreakdown from '../../../../components/v2/experience/XpBreakdown';
import { clubPointPillars, clubPointStatistics } from '../../../../services/club-points';
import useWorkspaceResource from './useWorkspaceResource';

const pillarColors = ['#2563a6', '#8064af', '#288a9a', '#e68645', '#519267', '#b75c77', '#839747'];

export default function ClubXpTotal({ clubId, semesterCode }) {
    const { api, user } = useAuth();
    const load = useCallback(async (id) => {
        const query = new URLSearchParams({ semesterId: semesterCode });
        const response = await api.request(`/api/clubs/${id}/experience-statistics?${query}`);
        const stats = clubPointStatistics(response, id, semesterCode);
        return clubPointPillars.map(([pillar, label], index) => ({
            label,
            value: stats.netPointsByPillar[pillar],
            color: pillarColors[index],
        }));
    }, [api, semesterCode]);
    const result = useWorkspaceResource(clubId, load, `${user?.id}:${semesterCode}`);

    if (result.status !== 'ready') {
        return (
            <p className="v2-workspace-data-note" role="status">
                {result.status === 'loading' ? 'Đang tải tổng XP đã xác minh…' : 'Không tải được tổng XP đã xác minh.'}
            </p>
        );
    }

    const total = result.data.reduce((sum, { value }) => sum + value, 0);
    return (
        <div className="v2-workspace-xp-summary">
            <XpBreakdown
                label="XP đã xác minh theo trụ cột"
                indicators={[{ label: 'Tổng XP đã xác minh', value: total }]}
                segments={result.data}
            />
        </div>
    );
}
