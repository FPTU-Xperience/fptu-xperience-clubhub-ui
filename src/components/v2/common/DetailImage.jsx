import { useState } from 'react';
import { createPortal } from 'react-dom';
import V2Modal from './modal/V2Modal';
import './DetailImage.scss';

export default function DetailImage({ src, alt, className, onError }) {
    const [open, setOpen] = useState(false);
    return (
        <>
            <button
                type="button"
                className="v2-detail-image-trigger"
                onClick={() => setOpen(true)}
                aria-label={`Phóng to ${alt}`}
                aria-haspopup="dialog"
            >
                <img src={src} alt={alt} className={className} onError={onError} />
            </button>
            {open && createPortal(
                <V2Modal title={alt} onClose={() => setOpen(false)} className="v2-detail-image-modal">
                    <img className="v2-detail-image-full" src={src} alt={alt} />
                </V2Modal>,
                document.body,
            )}
        </>
    );
}
