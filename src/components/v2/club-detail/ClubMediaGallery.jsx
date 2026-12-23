import { useCallback } from 'react';
import { DetailMediaGallery } from '../common/DetailMediaGallery';

export default function ClubMediaGallery({ club, cover, logo, editorial, api, children }) {
    const loadImage = useCallback((url) => api.activityResourceBlob(url), [api]);
    const images = [
        { src: cover, title: `Ảnh bìa ${club.name}` },
        { src: logo, title: `Logo ${club.name}` },
        ...(editorial?.descriptionFiles ?? [])
            .filter((file) => file.kind === 'MEDIA' && file.mimeType.startsWith('image/'))
            .map((file) => ({ src: file.publicUrl || file.url, title: file.name })),
    ].filter((image, index, all) => image.src && all.findIndex(({ src }) => src === image.src) === index);
    return <DetailMediaGallery images={images} loadImage={api ? loadImage : undefined}>{children}</DetailMediaGallery>;
}
