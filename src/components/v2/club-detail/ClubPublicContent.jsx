import { CalendarDays, MapPin, Mail, Phone, ExternalLink, ShieldCheck, Users } from 'lucide-react';
import { DiscoveryTagSection } from '../DiscoveryTagFields';
import './ClubPublicContent.scss';

export function ClubRulesContent({ rules }) {
    return rules?.trim() ? (
        <div className="club-public-prose">{rules}</div>
    ) : (
        <p className="club-public-empty">
            CLB chưa công bố nội quy riêng. Bạn có thể liên hệ ban chủ nhiệm để được hướng dẫn trước khi đăng ký.
        </p>
    );
}
function ContactLink({ href, children }) {
    return (
        <a href={href} target="_blank" rel="noopener noreferrer">
            {children}
            <ExternalLink size={15} aria-hidden="true" />
        </a>
    );
}
export default function ClubPublicContent({ club, preview = false, exposureRef }) {
    const prefix = preview ? 'preview-club' : 'club';
    return (
        <div className="club-public-content">
            {!preview && (
                <nav className="club-public-navigation" aria-label="Nội dung trang CLB">
                    <a href={`#${prefix}-about`}>Giới thiệu</a>
                    <a href={`#${prefix}-membership`}>Tham gia CLB</a>
                    <a href={`#${prefix}-rules`}>Nội quy</a>
                    <a href={`#${prefix}-contact`}>Liên hệ</a>
                </nav>
            )}
            <div className="club-public-columns">
                <div className="club-public-main">
                    <section ref={exposureRef} className="club-public-panel" id={`${prefix}-about`}>
                        <header>
                            <span>VỀ CÂU LẠC BỘ</span>
                            <h2>Giới thiệu CLB</h2>
                        </header>
                        <p className="club-public-prose">
                            {club.description || 'CLB chưa cập nhật thông tin giới thiệu.'}
                        </p>
                        <DiscoveryTagSection tags={club.discoveryTags || []} />
                    </section>
                    {club.majorEvents?.trim() && (
                        <section className="club-public-panel">
                            <header>
                                <span>HOẠT ĐỘNG CỦA CLB</span>
                                <h2>Sự kiện và chương trình dự kiến</h2>
                            </header>
                            <p className="club-public-prose">{club.majorEvents}</p>
                        </section>
                    )}
                    <section className="club-public-panel" id={`${prefix}-membership`}>
                        <header>
                            <span>TRỞ THÀNH MỘT PHẦN CỦA CLB</span>
                            <h2>Điều kiện và cách tham gia</h2>
                        </header>
                        {club.membershipRequirements?.trim() ? (
                            <p className="club-public-prose">{club.membershipRequirements}</p>
                        ) : (
                            <p className="club-public-empty">
                                CLB chưa công bố điều kiện tuyển riêng. Liên hệ ban chủ nhiệm để tìm hiểu đối tượng và
                                quy trình tham gia.
                            </p>
                        )}
                    </section>
                    <section className="club-public-panel club-public-rules" id={`${prefix}-rules`}>
                        <header>
                            <span>
                                <ShieldCheck size={16} aria-hidden="true" /> THÔNG TIN TỪ CLB
                            </span>
                            <h2>Nội quy câu lạc bộ</h2>
                        </header>
                        <ClubRulesContent rules={club.rules} />
                    </section>
                </div>
                <aside className="club-public-sidebar">
                    <section className="club-public-panel">
                        <h2>Lịch sinh hoạt</h2>
                        <div className="club-public-fact">
                            <CalendarDays size={19} />
                            <div>
                                <small>Thời gian</small>
                                <p>{club.scheduleLabel || 'Chưa cập nhật lịch sinh hoạt.'}</p>
                            </div>
                        </div>
                        <div className="club-public-fact">
                            <MapPin size={19} />
                            <div>
                                <small>Địa điểm</small>
                                <p>{club.locationLabel || 'Chưa cập nhật địa điểm.'}</p>
                            </div>
                        </div>
                    </section>
                    {!!club.publicLeaders?.length && (
                        <section className="club-public-panel">
                            <h2>
                                <Users size={18} /> Ban điều hành
                            </h2>
                            <ul className="club-public-leaders">
                                {club.publicLeaders.map((person, index) => (
                                    <li key={`${person.displayName}:${person.roleLabel}:${index}`}>
                                        <span className="club-public-initial" aria-hidden="true">
                                            {person.displayName
                                                .trim()
                                                .split(/\s+/)
                                                .slice(-2)
                                                .map((x) => x[0])
                                                .join('')}
                                        </span>
                                        <div>
                                            <strong>{person.displayName}</strong>
                                            <small>{person.roleLabel}</small>
                                        </div>
                                    </li>
                                ))}
                            </ul>
                        </section>
                    )}
                    <section className="club-public-panel" id={`${prefix}-contact`}>
                        <h2>Kết nối với CLB</h2>
                        {club.contact?.email && (
                            <div className="club-public-fact">
                                <Mail size={18} />
                                <div>
                                    <small>Email</small>
                                    <a href={`mailto:${club.contact.email}`}>{club.contact.email}</a>
                                </div>
                            </div>
                        )}
                        {club.contact?.phone && (
                            <div className="club-public-fact">
                                <Phone size={18} />
                                <div>
                                    <small>Điện thoại</small>
                                    <a href={`tel:${club.contact.phone.replace(/[^\d+]/g, '')}`}>
                                        {club.contact.phone}
                                    </a>
                                </div>
                            </div>
                        )}
                        {(club.websiteUrl || club.socialUrl) && (
                            <div className="club-public-links">
                                {club.websiteUrl && (
                                    <ContactLink href={club.websiteUrl}>Website chính thức</ContactLink>
                                )}
                                {club.socialUrl && <ContactLink href={club.socialUrl}>Trang mạng xã hội</ContactLink>}
                            </div>
                        )}
                        {!club.contact?.email && !club.contact?.phone && !club.websiteUrl && !club.socialUrl && (
                            <p className="club-public-empty">CLB chưa cập nhật kênh liên hệ.</p>
                        )}
                    </section>
                </aside>
            </div>
        </div>
    );
}
