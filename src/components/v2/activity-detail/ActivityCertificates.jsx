import { useEffect, useRef, useState } from 'react';
import { Award, ChevronLeft, ChevronRight, Star } from 'lucide-react';
import { Link } from 'react-router-dom';
import './ActivityCertificates.scss';

const png = (value) => `data:image/png;base64,${value}`;
export const FEATURED_CERTIFICATE_LIMIT = 5;

export function useCertificateDisplay(api, sessionKey) {
    const path = '/api/activities/certificates/me/display';
    const [data, setData] = useState(null);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const lock = useRef(false);
    const pending = useRef(null);
    const generation = useRef(0);
    useEffect(() => {
        let active = true;
        generation.current += 1; pending.current = null; lock.current = false;
        setError(''); setBusy(false);
        setData(null);
        api.request(path).then((value) => { if (active) setData(value); })
            .catch((issue) => { if (active) setError(issue.message); });
        return () => { active = false; };
    }, [api, sessionKey]);
    const save = async (changes) => {
        if (!data || lock.current) return false;
        const currentGeneration = generation.current;
        const { badgeId, frameId, badgeX, badgeY, badgeSize } = data;
        const body = JSON.stringify({ badgeId, frameId, badgeX, badgeY, badgeSize, expectedVersion: data.version, ...changes });
        if (pending.current?.body !== body) pending.current = { body, key: crypto.randomUUID() };
        const key = pending.current.key;
        lock.current = true;
        setBusy(true);
        setError('');
        try {
            const saved = await api.request(path, { method: 'PUT', body, headers: { 'Idempotency-Key': key } });
            if (currentGeneration !== generation.current) return false;
            setData(saved); pending.current = null;
            return true;
        } catch (issue) {
            if (currentGeneration !== generation.current) return false;
            setError(issue.message);
            if (issue.status === 409) {
                pending.current = null;
                try { const fresh = await api.request(path); if (currentGeneration === generation.current) setData(fresh); } catch { /* Keep the write error visible. */ }
            }
            return false;
        } finally {
            if (currentGeneration === generation.current) { lock.current = false; setBusy(false); }
        }
    };
    return { data, error, busy, save };
}

const issueDate = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'long', timeZone: 'Asia/Ho_Chi_Minh' });
const certificateRoles = {
    PARTICIPANT: 'Người tham gia',
    STAFF: 'Nhân sự hỗ trợ',
    HOST: 'Người phụ trách',
    HOST_CLUB: 'Câu lạc bộ tổ chức',
};

export default function ActivityCertificates({ api, clubId, display, viewAllTo, showAll = false, featuredIds = [], onToggleFeatured, onCoverBadge, coverBadgeDisabled }) {
    const path = clubId ? `/api/activities/certificates/club/${clubId}` : '/api/activities/certificates/me';
    return <CertificateGallery key={`${path}:${showAll}`} api={api} path={path} display={display}
        viewAllTo={viewAllTo} showAll={showAll} featuredIds={featuredIds} onToggleFeatured={onToggleFeatured}
        onCoverBadge={onCoverBadge} coverBadgeDisabled={coverBadgeDisabled} />;
}

function CertificateGallery({ api, path, display, viewAllTo, showAll, featuredIds, onToggleFeatured, onCoverBadge, coverBadgeDisabled }) {
    const [cursor, setCursor] = useState({ page: 1, index: 0 });
    const [pages, setPages] = useState({});
    const [failure, setFailure] = useState(null);
    const [featuredError, setFeaturedError] = useState('');
    const { page, index } = cursor;
    const current = pages[page];
    const featuredOnly = Boolean(viewAllTo);
    const certificates = showAll || featuredOnly ? Object.values(pages).flatMap((value) => value.items) : [];
    const lastListPage = showAll || featuredOnly ? Object.keys(pages).length : 0;
    const featuredItems = featuredOnly
        ? featuredIds.map((id) => certificates.find((certificate) => certificate.id === id)).filter(Boolean)
        : [];
    const item = featuredOnly ? featuredItems[index] : current?.items[index];
    const upcoming = [];
    let needed = current ? null : page;

    if (featuredOnly) {
        const moreAvailable = lastListPage === 0 || pages[lastListPage]?.hasMore;
        needed = featuredItems.length < featuredIds.length && moreAvailable ? lastListPage + 1 : null;
        featuredItems.slice(index + 1, index + 3).forEach((preview, offset) => {
            upcoming.push({ item: preview, page: 1, index: index + offset + 1 });
        });
    }

    if (showAll && lastListPage === page && current?.hasMore && certificates.length % 2 === 1) {
        needed = page + 1;
    }

    if (current && !showAll && !featuredOnly) {
        let position = index + 1;
        let number = page;
        let slice = current;
        while (upcoming.length < 2) {
            if (position < slice.items.length) {
                upcoming.push({ item: slice.items[position], page: number, index: position });
                position += 1;
            } else if (slice.hasMore) {
                number += 1;
                slice = pages[number];
                if (!slice) {
                    needed = number;
                    break;
                }
                position = 0;
            } else {
                break;
            }
        }
    }

    useEffect(() => {
        if (needed === null || failure?.page === needed) return undefined;
        const controller = new AbortController();
        api.request(`${path}?page=${needed}`, { signal: controller.signal })
            .then((value) => {
                if (!Array.isArray(value?.items)) throw new Error('Không thể đọc danh sách chứng chỉ.');
                if (!controller.signal.aborted) setPages((previous) => ({ ...previous, [needed]: value }));
            })
            .catch((error) => {
                if (!controller.signal.aborted) setFailure({ page: needed, message: error.message });
            });
        return () => controller.abort();
    }, [api, path, needed, failure]);

    if (!showAll && !featuredOnly && !item && !failure && !display?.error) return null;

    const previous = index > 0
        ? { page, index: index - 1 }
        : pages[page - 1]?.items.length
            ? { page: page - 1, index: pages[page - 1].items.length - 1 }
            : null;
    const next = upcoming[0];
    const position = index + 1 + Object.entries(pages)
        .reduce((sum, [number, value]) => Number(number) < page ? sum + value.items.length : sum, 0);

    return (
        <section className="v2-activity-profile-panel v2-certificate-gallery" aria-label="Chứng chỉ hoạt động">
            <header className="v2-certificate-gallery-heading">
                <h2>Chứng chỉ hoạt động</h2>
                {viewAllTo && <Link className="v2-button" to={viewAllTo}>Xem tất cả</Link>}
            </header>
            {display?.error && <p role="alert">{display.error}</p>}
            {featuredOnly && !item && needed === null && (
                <p className="v2-certificate-note">Đánh dấu sao trong tab Chứng chỉ để đưa chứng chỉ lên Tổng quan.</p>
            )}
            {featuredOnly && !item && needed !== null && failure?.page !== needed && <p role="status">Đang tải chứng chỉ…</p>}
            {showAll && (
                <>
                    {certificates.length > 0 && onToggleFeatured && (
                        <p className="v2-certificate-note" aria-live="polite">
                            Đã chọn {featuredIds.length}/{FEATURED_CERTIFICATE_LIMIT} chứng chỉ hiển thị ở Tổng quan.
                        </p>
                    )}
                    {featuredError && <p role="alert">{featuredError}</p>}
                    <div className="v2-certificate-list">
                        {certificates.map((certificate) => {
                            const selected = featuredIds.includes(certificate.id);
                            return <CertificateCard key={certificate.id} item={certificate} display={display}
                                onCoverBadge={onCoverBadge} coverBadgeDisabled={coverBadgeDisabled}
                                featured={onToggleFeatured ? selected : undefined}
                                onToggleFeatured={() => {
                                    if (!selected && featuredIds.length >= FEATURED_CERTIFICATE_LIMIT) {
                                        setFeaturedError('Bạn có thể đánh dấu tối đa 5 chứng chỉ. Hãy bỏ sao một chứng chỉ để chọn thêm.');
                                        return;
                                    }
                                    try {
                                        onToggleFeatured(certificate.id);
                                        setFeaturedError('');
                                    } catch {
                                        setFeaturedError('Không thể lưu chứng chỉ đã chọn trên trình duyệt này.');
                                    }
                                }} />;
                        })}
                    </div>
                    {needed !== null && failure?.page !== needed && <p role="status">Đang tải chứng chỉ…</p>}
                    {current && !certificates.length && <p>Bạn chưa có chứng chỉ hoạt động.</p>}
                    {needed === null && pages[lastListPage]?.hasMore && (
                        <div className="v2-certificate-navigation">
                            <button type="button" className="v2-button" onClick={() => setCursor({ page: lastListPage + 1, index: 0 })}>
                                Tải thêm chứng chỉ
                            </button>
                        </div>
                    )}
                </>
            )}
            {!showAll && item && (
                <>
                    <div className="v2-certificate-stack">
                        {upcoming.map(({ item: preview }, offset) => (
                            <div className={`v2-certificate-preview v2-certificate-preview--${offset + 1}`} key={preview.id} aria-hidden="true">
                                {preview.badgePng ? <img src={png(preview.badgePng)} alt="" width={46} height={46} /> : <Award size={30} />}
                            </div>
                        ))}
                        <CertificateCard item={item} display={display} />
                    </div>
                    {(previous || next || needed) && (
                        <nav className="v2-certificate-navigation" aria-label="Duyệt chứng chỉ">
                            <button type="button" className="v2-button" disabled={!previous} onClick={() => setCursor(previous)}>
                                <ChevronLeft size={17} aria-hidden="true" /> Trước
                            </button>
                            <span role="status">Chứng chỉ {position}</span>
                            <button type="button" className="v2-button" disabled={!next} onClick={() => setCursor({ page: next.page, index: next.index })}>
                                Tiếp theo <ChevronRight size={17} aria-hidden="true" />
                            </button>
                        </nav>
                    )}
                </>
            )}
            {failure?.page === needed && (
                <div className="v2-certificate-navigation">
                    <p role="alert">{failure.message || 'Không thể tải chứng chỉ.'}</p>
                    <button type="button" className="v2-button" onClick={() => setFailure(null)}>Thử lại</button>
                </div>
            )}
            {display?.data?.frameId && <button type="button" className="v2-button" disabled={display.busy}
                onClick={() => display.save({ frameId: null })}>Gỡ khung avatar</button>}
        </section>
    );
}

function CertificateCard({ item, display, featured, onToggleFeatured, onCoverBadge, coverBadgeDisabled }) {
    const issuedAt = Date.parse(item.issuedAtUtc);
    const canOpenCover = onCoverBadge && item.badgePng;
    return (
        <article className="v2-certificate-card">
            {featured !== undefined && (
                <button type="button" className="v2-certificate-star" aria-pressed={featured}
                    aria-label={`Hiển thị ${item.title} ở Tổng quan`} onClick={onToggleFeatured}>
                    <Star size={21} aria-hidden="true" />
                </button>
            )}
            <div className="v2-certificate-art">
                {item.badgePng ? <img src={png(item.badgePng)} alt="Huy hiệu chứng chỉ" width={76} height={76} />
                    : <Award size={48} aria-hidden="true" />}
                {item.framePng && <img src={png(item.framePng)} alt="Khung avatar đã mở khóa" width={64} height={64} />}
            </div>
            <header>
                <h3>{item.title}</h3>
                {item.activityTitle && <p>{item.activityTitle}</p>}
            </header>
            <dl className="v2-certificate-details">
                {item.recipientName && <div><dt>Người nhận</dt><dd>{item.recipientName}</dd></div>}
                {item.issuerName && <div><dt>Đơn vị cấp</dt><dd>{item.issuerName}</dd></div>}
                {certificateRoles[item.role] && <div><dt>Vai trò</dt><dd>{certificateRoles[item.role]}</dd></div>}
                {Number.isFinite(issuedAt) && <div><dt>Ngày cấp</dt><dd>
                    <time dateTime={new Date(issuedAt).toISOString()}>{issueDate.format(issuedAt)}</time>
                </dd></div>}
                <div className="v2-certificate-id"><dt>Mã chứng chỉ</dt><dd>{item.id}</dd></div>
            </dl>
            {(canOpenCover || (display?.data && item.framePng)) && (
                <div className="v2-certificate-actions">
                    {canOpenCover && <button type="button" className="v2-button" disabled={coverBadgeDisabled}
                        onClick={() => onCoverBadge(item)}>
                        {display?.data?.badgeId === item.id ? 'Xem huy hiệu trên ảnh bìa' : 'Đặt huy hiệu lên ảnh bìa'}
                    </button>}
                    {display?.data && item.framePng && <button type="button" className="v2-button" disabled={display.busy || display.data.frameId === item.id}
                        onClick={() => display.save({ frameId: item.id })}>
                        {display.data.frameId === item.id ? 'Đang dùng khung avatar' : 'Dùng khung avatar'}
                    </button>}
                </div>
            )}
        </article>
    );
}
