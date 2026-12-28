import { useState } from 'react';
import { BookOpen, FlaskConical, Globe, Rocket, Trophy, Users } from 'lucide-react';
import { CORE_PILLARS, PROFILE_PILLAR_LABELS, profileTitleLabel, profileTitlePillar } from '../../../services/profile-experience';

const scoreFormat = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 });
const formatScore = (value) => value == null ? 'Chưa có điểm' : `${scoreFormat.format(value)}/100`;
const centerX = 178;
const centerY = 162;
const ringRadius = 149;
const pillarIcons = {
    Academic: BookOpen,
    Research: FlaskConical,
    Global: Globe,
    CultureSports: Trophy,
    Community: Users,
    Entrepreneurship: Rocket,
};

export function ProfileRadar({ axes, realWorldScore }) {
    const [hovered, setHovered] = useState(null);
    const [focused, setFocused] = useState(null);
    const point = (index, radius) => [
        centerX + Math.sin((index * Math.PI) / 3) * radius,
        centerY - Math.cos((index * Math.PI) / 3) * radius,
    ];
    const polygon = (values) => values.map((value, index) => point(index, value).join(',')).join(' ');
    const description = CORE_PILLARS.map((pillar, index) =>
        `${PROFILE_PILLAR_LABELS[pillar]} ${formatScore(axes[index])}`).join(', ');
    const realWorld = { label: `Thực tế (+1) · ${formatScore(realWorldScore)}`, x: centerX, y: centerY - ringRadius + 4 };
    const tooltip = hovered ?? focused;
    const tooltipWidth = 146;
    const tooltipX = tooltip && Math.max(5, Math.min(356 - tooltipWidth - 5, tooltip.x - tooltipWidth / 2));
    const tooltipY = tooltip && (tooltip.y < 46 ? tooltip.y + 15 : tooltip.y - 37);

    const focusHandlers = (target) => ({
        tabIndex: 0,
        onFocus: () => setFocused(target),
        onBlur: () => setFocused(null),
        onKeyDown: (event) => {
            if (event.key === 'Escape') {
                setHovered(null);
                setFocused(null);
            }
        },
    });

    return (
        <figure className="v2-profile-radar">
            <svg viewBox="0 0 356 324" role="group"
                aria-label={`Radar sáu trụ cột. ${description}. Thực tế (+1) ${formatScore(realWorldScore)}.`}>
                <g className="v2-profile-radar-ring" role="img" aria-label={realWorld.label} {...focusHandlers(realWorld)}
                    onPointerEnter={(event) => {
                        const matrix = event.currentTarget.ownerSVGElement?.getScreenCTM();
                        const position = matrix && new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
                        setHovered(position ? { label: realWorld.label, x: position.x, y: position.y } : realWorld);
                    }}
                    onPointerLeave={() => setHovered(null)}>
                    <circle className="v2-profile-real-world-track" cx={centerX} cy={centerY} r={ringRadius}
                        fill="none" stroke="#cbd5e1" strokeWidth="4" />
                    {realWorldScore > 0 && (
                        <circle className="v2-profile-real-world-progress" cx={centerX} cy={centerY} r={ringRadius}
                            fill="none" stroke="#f97316" strokeWidth="4" strokeLinecap="round"
                            pathLength="100" strokeDasharray={`${realWorldScore} 100`}
                            transform={`rotate(-90 ${centerX} ${centerY})`} />
                    )}
                    <circle cx={centerX} cy={centerY} r={ringRadius} fill="none" stroke="transparent"
                        strokeWidth="16" pointerEvents="stroke" />
                </g>
                {[25, 50, 75, 100].map((radius) => (
                    <polygon key={radius} points={polygon(Array(6).fill(radius))} fill="none" stroke="currentColor" />
                ))}
                {CORE_PILLARS.map((pillar, index) => {
                    const [x, y] = point(index, 100);
                    return (
                        <g key={pillar}>
                            <line x1={centerX} y1={centerY} x2={x} y2={y} />
                        </g>
                    );
                })}
                <polygon points={polygon(axes)} className="v2-profile-radar-current" />
                {axes.map((value, index) => {
                    const [x, y] = point(index, value);
                    return <circle key={CORE_PILLARS[index]} cx={x} cy={y} r="3" className="v2-profile-radar-dot" />;
                })}
                {CORE_PILLARS.map((pillar, index) => {
                    const [x, y] = point(index, 121);
                    const label = PROFILE_PILLAR_LABELS[pillar];
                    const Icon = pillarIcons[pillar];
                    const target = { x, y, label };
                    return (
                        <g className="v2-profile-radar-axis" key={pillar} role="img" aria-label={label}
                            transform={`translate(${x} ${y})`} {...focusHandlers(target)}
                            onPointerEnter={() => setHovered(target)} onPointerLeave={() => setHovered(null)}>
                            <rect x="-12" y="-12" width="24" height="24" rx="5" />
                            <Icon x="-8" y="-8" size={16} aria-hidden="true" />
                        </g>
                    );
                })}
                {tooltip && (
                    <g className="v2-profile-radar-tooltip" transform={`translate(${tooltipX} ${tooltipY})`}
                        role="tooltip" pointerEvents="none">
                        <rect width={tooltipWidth} height="25" rx="6" />
                        <text x={tooltipWidth / 2} y="13" textAnchor="middle" dominantBaseline="middle">
                            {tooltip.label}
                        </text>
                    </g>
                )}
            </svg>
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
