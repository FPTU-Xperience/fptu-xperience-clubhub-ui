import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, Maximize, Minus, Plus } from 'lucide-react';
import V2Modal from './modal/V2Modal';
import './DetailImage.scss';

function ViewerButton({ label, icon: Icon, className = '', ...props }) {
    return (
        <button type="button" className={`v2-image-viewer-button ${className}`} aria-label={label} title={label} {...props}>
            <Icon size={21} aria-hidden="true" />
        </button>
    );
}

const minZoom = 0.5;
const maxZoom = 3;
const zoomStep = 0.25;

function ImageCanvas({ image, loadImage }) {
    const canvas = useRef(null);
    const drag = useRef(null);
    const [size, setSize] = useState(null);
    const [viewport, setViewport] = useState(null);
    const [zoom, setZoom] = useState(1);
    const [loadedUrl, setLoadedUrl] = useState('');
    const [failed, setFailed] = useState(false);
    const protectedUrl = typeof loadImage === 'function' && image.src.startsWith('/api/');

    useEffect(() => {
        if (!protectedUrl) return undefined;
        let active = true;
        let objectUrl;
        loadImage(image.src).then((blob) => {
            if (!active) return;
            objectUrl = URL.createObjectURL(blob);
            setLoadedUrl(objectUrl);
        }).catch(() => {
            if (active) setFailed(true);
        });
        return () => {
            active = false;
            if (objectUrl) URL.revokeObjectURL(objectUrl);
        };
    }, [image.src, loadImage, protectedUrl]);

    useLayoutEffect(() => {
        const frame = canvas.current;
        const observer = new ResizeObserver(([entry]) => {
            setViewport({ width: entry.contentRect.width, height: entry.contentRect.height });
        });
        observer.observe(frame);
        return () => observer.disconnect();
    }, []);

    useLayoutEffect(() => {
        const frame = canvas.current;
        frame.scrollLeft = (frame.scrollWidth - frame.clientWidth) / 2;
        frame.scrollTop = (frame.scrollHeight - frame.clientHeight) / 2;
    }, [zoom, size, viewport]);

    const source = protectedUrl ? loadedUrl : image.src;
    const fit = size && viewport
        ? Math.min(viewport.width / size.width, viewport.height / size.height)
        : null;
    const scale = fit && fit * zoom;
    const startPan = (event) => {
        if (zoom <= 1 || event.pointerType !== 'mouse' || event.button !== 0) return;
        const frame = event.currentTarget;
        frame.setPointerCapture(event.pointerId);
        drag.current = { x: event.clientX, y: event.clientY, left: frame.scrollLeft, top: frame.scrollTop };
    };
    const pan = (event) => {
        if (!drag.current) return;
        const { x, y, left, top } = drag.current;
        event.currentTarget.scrollLeft = left + x - event.clientX;
        event.currentTarget.scrollTop = top + y - event.clientY;
    };
    return (
        <>
            <div className="v2-image-viewer-frame">
                <div
                    className={`v2-image-viewer-canvas${zoom > 1 ? ' is-zoomed' : ''}`}
                    ref={canvas}
                    tabIndex={0}
                    aria-label="Vùng hiển thị ảnh"
                    onPointerDown={startPan}
                    onPointerMove={pan}
                    onLostPointerCapture={() => { drag.current = null; }}
                >
                    <div className="v2-image-viewer-image-wrap">
                        {failed ? <p role="alert">Không thể tải ảnh.</p> : source ? (
                            <img
                                src={source}
                                alt={image.title}
                                draggable={false}
                                style={scale ? { width: size.width * scale, height: size.height * scale } : undefined}
                                onLoad={({ currentTarget }) => setSize({ width: currentTarget.naturalWidth, height: currentTarget.naturalHeight })}
                                onError={() => setFailed(true)}
                            />
                        ) : <p role="status">Đang tải ảnh…</p>}
                    </div>
                </div>
            </div>
            <div className="v2-image-viewer-zoom" role="group" aria-label="Điều chỉnh ảnh">
                <ViewerButton label="Thu nhỏ" icon={Minus} disabled={!scale || failed || zoom <= minZoom} onClick={() => setZoom(zoom - zoomStep)} />
                <ViewerButton label="Vừa màn hình" icon={Maximize} disabled={!scale || failed} onClick={() => setZoom(1)} />
                <ViewerButton label="Phóng to" icon={Plus} disabled={!scale || failed || zoom >= maxZoom} onClick={() => setZoom(zoom + zoomStep)} />
            </div>
        </>
    );
}

export default function ImageViewer({ images, index, onChange, onClose, loadImage }) {
    const image = images[index];
    if (!image) return null;
    const hasMultipleImages = images.length > 1;
    const goBack = () => onChange((index + images.length - 1) % images.length);
    const goForward = () => onChange((index + 1) % images.length);
    const onKeyDown = (event) => {
        if (event.key === 'ArrowLeft' && hasMultipleImages) {
            event.preventDefault();
            goBack();
        }
        if (event.key === 'ArrowRight' && hasMultipleImages) {
            event.preventDefault();
            goForward();
        }
    };

    return createPortal(
        <V2Modal title={image.title} onClose={onClose} onKeyDown={onKeyDown} className="v2-image-viewer">
            <div className="v2-image-viewer-body">
                <ImageCanvas key={image.src} image={image} loadImage={loadImage} />
                {hasMultipleImages && (
                    <>
                        <ViewerButton className="v2-image-viewer-prev" label="Ảnh trước" icon={ChevronLeft} onClick={goBack} />
                        <ViewerButton className="v2-image-viewer-next" label="Ảnh sau" icon={ChevronRight} onClick={goForward} />
                    </>
                )}
                <span className="v2-image-viewer-count" aria-live="polite">{index + 1} / {images.length}</span>
            </div>
        </V2Modal>,
        document.body,
    );
}
