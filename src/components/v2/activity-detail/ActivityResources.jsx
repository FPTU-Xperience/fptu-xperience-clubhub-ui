import { useCallback, useEffect, useState } from 'react';
import defaultApi from '../../../services/api';
import { ExternalLink, FileText, Film, Image, Link2 } from 'lucide-react';
import { AttachmentPreview, EditorialGallery, editorialGalleryItems } from '../common/EditorialContent';
import { useDetailMediaGallery } from '../common/DetailMediaGallery';
import ImageViewer from '../common/ImageViewer';
import V2Modal from '../common/modal/V2Modal';
import { resourceSize, youtubeEmbedUrl } from './activity-resources-data';
import './ActivityResources.scss';

export function activityGalleryImages(resources = [], editorial, description) {
    const attachments = editorial ? editorialGalleryItems(editorial, description) : [];
    return [
        ...attachments.filter((file) => file.kind === 'MEDIA' && file.mimeType.startsWith('image/'))
            .map((file) => ({ id: `editorial-${file.id}`, title: file.name, src: file.publicUrl || file.url })),
        ...resources.filter((resource) => resource.kind === 'MEDIA' && resource.mimeType.startsWith('image/'))
            .map((resource) => ({ id: `resource-${resource.id}`, title: resource.title, src: resource.url })),
    ];
}

export default function ActivityResources({ resources, kind, api = defaultApi, editorial, description }) {
    const [selected, setSelected] = useState(null);
    const [selectedImage, setSelectedImage] = useState(null);
    const [fileUrl, setFileUrl] = useState('');
    const [error, setError] = useState('');
    useEffect(() => {
        let active = true, objectUrl;
        setFileUrl(''); setError('');
        if (selected?.url?.startsWith('/api/')) api.activityResourceBlob(selected.url).then((blob) => {
            objectUrl = URL.createObjectURL(blob);
            if (active) setFileUrl(objectUrl); else URL.revokeObjectURL(objectUrl);
        }).catch((issue) => { if (active) setError(issue.message); });
        return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
    }, [api, selected]);
    const download = async (resource) => {
        setError('');
        try {
            const url = URL.createObjectURL(await api.activityResourceBlob(resource.url));
            const link = document.createElement('a'); link.href = url; link.download = resource.title;
            link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
        } catch (issue) { setError(issue.message); }
    };
    const sharedGallery = useDetailMediaGallery();
    const visibleResources = resources.filter((resource) =>
        kind === 'MEDIA' ? ['MEDIA', 'EMBED'].includes(resource.kind) : resource.kind === 'DOCUMENT',
    );
    const attachments = editorial ? editorialGalleryItems(editorial, description).filter((file) => file.kind === kind) : [];
    const embedded = selected && youtubeEmbedUrl(selected.url);
    const gallery = kind === 'MEDIA' ? sharedGallery?.images ?? activityGalleryImages(resources, editorial, description) : [];
    const cover = gallery.find((image) => image.id === 'cover');
    const editorialImages = gallery.filter((image) => image.id.startsWith('editorial-'));
    const renderImage = (image, src = image.src) => (
        <button key={image.id} type="button" className="v2-activity-resource-image"
            onClick={() => setSelectedImage(image.id)} aria-label={`Xem ${image.title}`} aria-haspopup="dialog">
            {src.startsWith('/api/') ? (
                <AttachmentPreview api={api} file={{ url: src, mimeType: 'image/*' }} imageAlt={image.title} />
            ) : (
                <img src={src} alt={image.title} loading="lazy" />
            )}
        </button>
    );
    const loadImage = useCallback((url) => api.activityResourceBlob(url), [api]);
    const galleryIndex = gallery.findIndex((image) => image.id === selectedImage);
    return (
        <>
            {error && <p role="alert">{error}</p>}
            <EditorialGallery api={editorial?.api} files={attachments.filter((file) => kind !== 'MEDIA' || !file.mimeType.startsWith('image/'))} kind={kind} />
            {cover || editorialImages.length || visibleResources.length ? (
                <div className={`v2-activity-resource-grid${kind === 'DOCUMENT' ? ' is-documents' : ''}`}>
                    {cover && renderImage(cover)}
                    {editorialImages.map((image) => renderImage(image))}
                    {visibleResources.map((resource) => {
                        if (resource.kind === 'MEDIA' && resource.mimeType.startsWith('image/')) {
                            return renderImage({ id: `resource-${resource.id}`, title: resource.title, src: resource.url }, resource.previewUrl);
                        }
                        const video = resource.mimeType.startsWith('video/');
                        const Icon =
                            resource.kind === 'DOCUMENT'
                                ? FileText
                                : resource.kind === 'EMBED'
                                  ? Link2
                                  : video
                                    ? Film
                                    : Image;
                        return (
                            <article key={resource.id} className="v2-activity-resource-card">
                                <div className="v2-activity-resource-icon">
                                    <Icon size={26} />
                                </div>
                                <div className="v2-activity-resource-copy">
                                    {resource.kind !== 'MEDIA' && <h3>{resource.title}</h3>}
                                    <p>
                                        {resource.kind === 'EMBED'
                                            ? new URL(resource.url).hostname
                                            : [
                                                  resource.mimeType.includes('pdf')
                                                      ? 'PDF'
                                                      : resource.mimeType.includes('word')
                                                        ? 'Word'
                                                        : resource.mimeType.includes('sheet') ||
                                                            resource.mimeType.includes('excel')
                                                          ? 'Excel'
                                                          : video
                                                              ? 'Video'
                                                              : resource.kind === 'DOCUMENT'
                                                                ? 'Tài liệu'
                                                                : 'Tệp',
                                                  resourceSize(resource.sizeBytes),
                                              ]
                                                  .filter(Boolean)
                                                  .join(' · ')}
                                    </p>
                                    {resource.draft && <span className="v2-activity-resource-draft">Chưa lưu</span>}
                                    {resource.kind === 'DOCUMENT' && resource.url.startsWith('/api/') ? (
                                        <button type="button" onClick={() => download(resource)}>Tải tài liệu <ExternalLink size={14} /></button>
                                    ) : resource.kind === 'DOCUMENT' ? (
                                        <a
                                            href={resource.previewUrl || resource.url}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                        >
                                            Mở tài liệu <ExternalLink size={14} />
                                        </a>
                                    ) : video || youtubeEmbedUrl(resource.url) ? (
                                        <button
                                            type="button"
                                            className="v2-resource-preview-link"
                                            onClick={() => setSelected(resource)}
                                        >
                                            Xem nội dung <ExternalLink size={14} />
                                        </button>
                                    ) : (
                                        <a href={resource.url} target="_blank" rel="noopener noreferrer">
                                            Mở liên kết <ExternalLink size={14} />
                                        </a>
                                    )}
                                </div>
                            </article>
                        );
                    })}
                </div>
            ) : !attachments.length && (
                <div className="v2-activity-resource-empty">
                    <div>{kind === 'DOCUMENT' ? <FileText size={28} /> : <Image size={28} />}</div>
                    <h3>{kind === 'DOCUMENT' ? 'Chưa có tài liệu' : 'Chưa có media'}</h3>
                    <p>
                        {kind === 'DOCUMENT'
                            ? 'Tài liệu của hoạt động sẽ được hiển thị tại đây.'
                            : 'Ảnh, video và nội dung được chia sẻ sẽ xuất hiện tại đây.'}
                    </p>
                </div>
            )}
            {galleryIndex >= 0 && (
                <ImageViewer images={gallery} index={galleryIndex} loadImage={loadImage}
                    onChange={(index) => setSelectedImage(gallery[index].id)} onClose={() => setSelectedImage(null)} />
            )}
            {selected && (
                <V2Modal title={selected.title} onClose={() => setSelected(null)} wide>
                    {selected.url.startsWith('/api/') && !fileUrl ? <p>{error || 'Đang tải nội dung…'}</p> : selected.mimeType.startsWith('video/') ? (
                        <video
                            className="v2-activity-resource-preview"
                            src={fileUrl || selected.previewUrl || selected.url}
                            controls
                        />
                    ) : embedded ? (
                        <iframe
                            className="v2-activity-resource-embed"
                            title={selected.title}
                            src={embedded}
                            loading="lazy"
                            referrerPolicy="strict-origin-when-cross-origin"
                            allow="fullscreen; picture-in-picture"
                            allowFullScreen
                        />
                    ) : null}
                </V2Modal>
            )}
        </>
    );
}
