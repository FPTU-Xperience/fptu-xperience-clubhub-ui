import './XpBreakdown.scss';

const xpNumber = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 4 });

export default function XpBreakdown({ label, indicators, segments }) {
    const positiveTotal = segments.reduce((total, item) => total + Math.max(0, item.value), 0);
    return (
        <section className="v2-xp-breakdown" aria-label={label}>
            <div className="v2-xp-breakdown-summary">
                {indicators.map(({ label: title, value }) => <span key={title}>{title} <strong>{xpNumber.format(value)} XP</strong></span>)}
            </div>
            <div className="v2-xp-breakdown-bar" aria-hidden="true">
                {positiveTotal > 0 && segments.filter(({ value }) => value > 0).map(({ label: title, value, color }) => (
                    <span key={title} style={{ width: `${100 * value / positiveTotal}%`, backgroundColor: color }} />
                ))}
            </div>
            <dl className="v2-xp-breakdown-legend">
                {segments.map(({ label: title, value, color }) => (
                    <div key={title}>
                        <dt><span aria-hidden="true" style={{ backgroundColor: color }} />{title}</dt>
                        <dd>{xpNumber.format(value)} XP</dd>
                    </div>
                ))}
            </dl>
            {segments.some(({ value }) => value < 0) && <small>Điểm âm do điều chỉnh sổ điểm được ghi trong bảng bên dưới thanh.</small>}
        </section>
    );
}
