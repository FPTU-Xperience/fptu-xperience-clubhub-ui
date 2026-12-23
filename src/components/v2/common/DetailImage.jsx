import { useState } from 'react';
import ImageViewer from './ImageViewer';
import { useDetailMediaGallery } from './DetailMediaGallery';
import './DetailImage.scss';

export default function DetailImage({ src, alt, className, onError, viewerSrc = src }) {
    const [index, setIndex] = useState(null);
    const gallery = useDetailMediaGallery();
    const sharedIndex = gallery?.images.findIndex((image) => image.src === viewerSrc) ?? -1;
    const slides = sharedIndex >= 0 ? gallery.images : [{ src, title: alt }];
    return (
        <>
            <button
                type="button"
                className="v2-detail-image-trigger"
                onClick={() => setIndex(Math.max(0, sharedIndex))}
                aria-label={`Phóng to ${alt}`}
                aria-haspopup="dialog"
            >
                <img src={src} alt={alt} className={className} onError={onError} />
            </button>
            {index !== null && <ImageViewer images={slides} index={index} loadImage={gallery?.loadImage} onChange={setIndex} onClose={() => setIndex(null)} />}
        </>
    );
}
