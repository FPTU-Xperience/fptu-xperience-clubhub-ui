import { useEffect, useId, useRef, useState } from 'react';
import { Camera, Copy, Link2, MessageCircle, Send, Share2 } from 'lucide-react';
import { publicShareLink } from '../../../services/public-share-links';
import V2Modal from './modal/V2Modal';
import './PublicShareButton.scss';

function FacebookMark() {
    return <strong className="v2-share-facebook-mark" aria-hidden="true">f</strong>;
}

function ShareDialog({ url, title, onClose }) {
    const [qr, setQr] = useState(null);
    const [notice, setNotice] = useState('');
    const linkId = useId();
    const linkRef = useRef(null);
    const encodedLink = encodeURIComponent(url);
    const channels = [
        { label: 'Facebook', icon: FacebookMark, href: `https://www.facebook.com/sharer/sharer.php?u=${encodedLink}` },
        { label: 'Instagram', icon: Camera, href: 'https://www.instagram.com/direct/inbox/' },
        { label: 'WhatsApp', icon: MessageCircle, href: `https://wa.me/?text=${encodedLink}` },
        { label: 'Telegram', icon: Send, href: `https://t.me/share/url?url=${encodedLink}` },
    ];

    useEffect(() => {
        let active = true;
        import('qrcode')
            .then(({ default: encoder }) => encoder.toDataURL(url, { width: 512, margin: 4, errorCorrectionLevel: 'M' }))
            .then((image) => { if (active) setQr({ image }); })
            .catch(() => { if (active) setQr({ failed: true }); });
        return () => { active = false; };
    }, [url]);

    const copy = async (instagram = false) => {
        try {
            await navigator.clipboard.writeText(url);
            setNotice(instagram ? 'Đã sao chép. Dán liên kết vào tin nhắn Instagram.' : 'Đã sao chép liên kết.');
        } catch {
            linkRef.current?.focus();
            linkRef.current?.select();
            setNotice('Liên kết đã được chọn để bạn sao chép.');
        }
    };

    return (
        <V2Modal title={title} onClose={onClose} className="v2-public-share-dialog">
            <figure className="v2-share-qr">
                {qr?.image ? (
                    <img src={qr.image} width="256" height="256" alt="Mã QR của liên kết chia sẻ" />
                ) : (
                    <div className="v2-share-qr-placeholder" role="status">
                        {qr?.failed ? 'Không tạo được mã QR.' : 'Đang tạo mã QR…'}
                    </div>
                )}
                <figcaption>Quét mã QR để mở trong ClubHub.</figcaption>
            </figure>
            <div className="v2-share-channels">
                <h3>Chia sẻ qua</h3>
                <ul>
                    {channels.map(({ label, icon: Icon, href }) => (
                        <li key={label}>
                            <a href={href} target="_blank" rel="noopener noreferrer"
                                onClick={label === 'Instagram' ? () => copy(true) : undefined}>
                                <span><Icon size={20} aria-hidden="true" /></span>
                                {label}
                            </a>
                        </li>
                    ))}
                </ul>
            </div>
            <div className="v2-share-copy">
                <label htmlFor={linkId}>Hoặc sao chép liên kết</label>
                <div className="v2-share-link">
                    <Link2 size={17} aria-hidden="true" />
                    <input ref={linkRef} id={linkId} value={url} readOnly onFocus={(event) => event.target.select()} />
                    <button type="button" className="v2-button v2-button--primary" onClick={() => copy()}>
                        <Copy size={16} aria-hidden="true" /> Sao chép
                    </button>
                </div>
                <p className="v2-share-notice" role="status">{notice}</p>
            </div>
        </V2Modal>
    );
}

export default function PublicShareButton({ kind, id }) {
    const [open, setOpen] = useState(false);
    const url = publicShareLink(kind, id, import.meta.env.VITE_CLUBHUB_APP_URL);
    if (!url) return null;
    return (
        <>
            <button type="button" className="v2-button" aria-haspopup="dialog" onClick={() => setOpen(true)}>
                <Share2 size={17} aria-hidden="true" /> Chia sẻ
            </button>
            {open && (
                <ShareDialog key={url} url={url} title={kind === 'club' ? 'Chia sẻ câu lạc bộ' : 'Chia sẻ hoạt động'}
                    onClose={() => setOpen(false)} />
            )}
        </>
    );
}
