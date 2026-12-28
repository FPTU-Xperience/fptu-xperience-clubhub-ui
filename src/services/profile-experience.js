import { useEffect, useState } from 'react';

export const CORE_PILLARS = ['Academic', 'Research', 'Global', 'CultureSports', 'Community', 'Entrepreneurship'];
export const PROFILE_PILLAR_LABELS = {
    Academic: 'Học tập',
    Research: 'Nghiên cứu',
    Global: 'Quốc tế',
    CultureSports: 'Thể thao & văn hóa',
    Community: 'Cộng đồng',
    Entrepreneurship: 'Khởi nghiệp',
    RealWorldWork: 'Thực tế',
};

export function profileRealWorldScore(value) {
    const pillar = value?.plusOne?.pillar === 'RealWorldWork'
        ? value.plusOne
        : Array.isArray(value?.pillars) ? value.pillars.find((item) => item.pillar === 'RealWorldWork') : undefined;
    const score = pillar?.saturatedScore;
    return Number.isFinite(score) && score >= 0 && score <= 100 ? score : null;
}

export function profileTitlePillar(title) {
    return CORE_PILLARS.find((pillar) => title === `Thế mạnh ${pillar}`);
}

export function profileTitleLabel(title) {
    if (typeof title !== 'string') return '';
    const pillar = profileTitlePillar(title);
    return pillar ? `Thế mạnh ${PROFILE_PILLAR_LABELS[pillar]}` : title.trim();
}

export function profileRadarValues(value, userId) {
    if (
        String(value?.studentId) !== String(userId) ||
        value.isAuthoritative !== true ||
        !Array.isArray(value.radarAxes)
    )
        throw new Error('Chưa có radar chính thức cho tài khoản này.');
    return CORE_PILLARS.map((pillar) => {
        const row = value.radarAxes.find((axis) => axis.pillar === pillar);
        if (!Number.isFinite(row?.saturatedScore) || row.saturatedScore < 0 || row.saturatedScore > 100)
            throw new Error('Dữ liệu radar chưa đầy đủ sáu trụ cột.');
        return row.saturatedScore;
    });
}
export function useProfileExperience(api, userId, sessionKey) {
    const scope = `${userId}:${sessionKey}`;
    const [state, setState] = useState({});
    useEffect(() => {
        let active = true;
        setState({ scope, loading: true });
        api.request('/api/v1/declarations/me/radar?scope=PERIOD')
            .then((value) => ({ value, axes: profileRadarValues(value, userId), realWorldScore: profileRealWorldScore(value) }))
            .then((radar) => {
                if (active) setState({ scope, loading: false, radar });
            })
            .catch((error) => {
                if (active) setState({ scope, loading: false, radarError: error.message });
            });
        return () => {
            active = false;
        };
    }, [api, userId, sessionKey]);
    return state.scope === scope ? state : { loading: true };
}
