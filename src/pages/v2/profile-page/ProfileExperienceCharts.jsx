import { CORE_PILLARS, PROFILE_PILLAR_LABELS, profileTitleLabel, profileTitlePillar } from '../../../services/profile-experience';

const scoreFormat = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 });
const formatScore = (value) => value == null ? 'Chưa có điểm' : `${scoreFormat.format(value)}/100`;
const centerX = 178;
const centerY = 162;
const ringRadius = 149;

export function ProfileRadar({ axes, realWorldScore }) {
    const point = (index, radius) => [
        centerX + Math.sin((index * Math.PI) / 3) * radius,
        centerY - Math.cos((index * Math.PI) / 3) * radius,
    ];
    const polygon = (values) => values.map((value, index) => point(index, value).join(',')).join(' ');
    const description = CORE_PILLARS.map((pillar, index) =>
        `${PROFILE_PILLAR_LABELS[pillar]} ${formatScore(axes[index])}`).join(', ');

    return (
        <figure className="v2-profile-radar">
            <svg viewBox="0 0 356 324" role="img"
                aria-label={`Radar sáu trụ cột. ${description}. Thực tế (+1) ${formatScore(realWorldScore)}.`}>
                <circle className="v2-profile-real-world-track" cx={centerX} cy={centerY} r={ringRadius}
                    fill="none" stroke="#cbd5e1" strokeWidth="4" />
                {realWorldScore > 0 && (
                    <circle className="v2-profile-real-world-progress" cx={centerX} cy={centerY} r={ringRadius}
                        fill="none" stroke="#f97316" strokeWidth="4" strokeLinecap="round"
                        pathLength="100" strokeDasharray={`${realWorldScore} 100`}
                        transform={`rotate(-90 ${centerX} ${centerY})`} />
                )}
                {[25, 50, 75, 100].map((radius) => (
                    <polygon key={radius} points={polygon(Array(6).fill(radius))} fill="none" stroke="currentColor" />
                ))}
                {CORE_PILLARS.map((pillar, index) => {
                    const [x, y] = point(index, 100);
                    const [textX, textY] = point(index, 121);
                    return (
                        <g key={pillar}>
                            <line x1={centerX} y1={centerY} x2={x} y2={y} />
                            <text x={textX} y={textY} textAnchor="middle" dominantBaseline="middle">
                                {PROFILE_PILLAR_LABELS[pillar]}
                            </text>
                        </g>
                    );
                })}
                <polygon points={polygon(axes)} className="v2-profile-radar-current" />
                {axes.map((value, index) => {
                    const [x, y] = point(index, value);
                    return <circle key={CORE_PILLARS[index]} cx={x} cy={y} r="3" className="v2-profile-radar-dot" />;
                })}
            </svg>
            <figcaption className="v2-profile-radar-legend">
                <span><i aria-hidden="true" /> Sáu trụ cột</span>
                <span><i className="v2-profile-real-world-key" aria-hidden="true" /> Thực tế (+1) · {formatScore(realWorldScore)}</span>
            </figcaption>
        </figure>
    );
}

export function ProfileTitlePosition({ title, axes, realWorldScore }) {
    const strength = profileTitlePillar(title);
    const pillars = [...CORE_PILLARS, 'RealWorldWork'];
    return (
        <section className="v2-profile-panel v2-profile-title-position">
            <h2>Định vị danh hiệu</h2>
            {title && <strong>{profileTitleLabel(title)}</strong>}
            <p>Danh hiệu được xác định từ sáu trụ cột chính. Điểm Thực tế (+1) đóng góp vào hệ số ERI.</p>
            <ul>
                {pillars.map((pillar, index) => {
                    const isRealWorld = pillar === 'RealWorldWork';
                    const score = isRealWorld ? realWorldScore : axes[index];
                    const label = isRealWorld ? 'Thực tế (+1)' : PROFILE_PILLAR_LABELS[pillar];
                    return (
                        <li key={pillar} className={isRealWorld ? 'is-real-world' : undefined}>
                            <div><span>{label}{pillar === strength && <small>Thế mạnh</small>}</span><strong>{formatScore(score)}</strong></div>
                            {score != null && (
                                <meter aria-label={label} min="0" max="100" value={score}>{formatScore(score)}</meter>
                            )}
                        </li>
                    );
                })}
            </ul>
        </section>
    );
}
