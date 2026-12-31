export const ARTWORK_FIELDS = {
    cover: [
        'coverPreset',
        'coverShape',
        'coverShapeTransform',
        'coverShapeHsl',
        'coverShapeUsePalette',
        'coverBackgroundColor',
        'coverBackgroundPaint',
        'coverText',
    ],
    avatar: ['avatarMode', 'avatarDesign', 'avatarFrameUsePalette', 'coverPreset', 'coverBackgroundColor'],
};

export function artworkEditorProfile(profile, kind) {
    const entry = profile.artwork?.[kind];
    if (!entry || entry.publishedUrl !== profile[kind === 'cover' ? 'coverImageUrl' : 'avatarUrl']) return profile;
    if (entry.editor?.client === 'web')
        return {
            ...profile,
            ...Object.fromEntries(
                ARTWORK_FIELDS[kind]
                    .filter((k) => Object.hasOwn(entry.editor.state, k))
                    .map((k) => [k, entry.editor.state[k]]),
            ),
        };
    return kind === 'cover'
        ? {
              ...profile,
              coverPreset: 'custom',
              coverShape: 'none',
              coverShapeTransform: { hidden: true },
              coverText: { visible: false, paragraphs: [] },
          }
        : { ...profile, avatarMode: 'image', avatarFrameUsePalette: false };
}

// Capture the same rendered layers the user confirmed, without certificate or editor controls.
export async function captureProfileArt(element, kind, layer = 'base') {
    if (!element) throw new Error('Ảnh xem trước chưa sẵn sàng.');
    await document.fonts.ready;
    await Promise.all(
        [...element.querySelectorAll('img')].map(async (img) => {
            if (!img.complete)
                await new Promise((resolve, reject) => {
                    img.addEventListener('load', resolve, { once: true });
                    img.addEventListener('error', reject, { once: true });
                });
            if (!img.naturalWidth) throw new Error('Không tải được một lớp ảnh. Vui lòng thử lại.');
        }),
    );
    const width = kind === 'cover' ? 1200 : 600;
    const height = kind === 'cover' ? 300 : 600;
    if (kind === 'cover') {
        const source = element.matches('svg') ? element : element.querySelector('.v2-profile-cover-canvas');
        if (!source) throw new Error('Thiết kế ảnh bìa chưa sẵn sàng.');
        const svg = source.cloneNode(true);
        svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
        svg.setAttribute('width', String(width));
        svg.setAttribute('height', String(height));
        svg.style.cssText = '';
        svg.removeAttribute('class');
        svg.style.fontFamily = getComputedStyle(source).fontFamily;
        svg.querySelectorAll('[data-paragraph-id] > rect').forEach((n) => n.remove());
        for (const image of svg.querySelectorAll('image')) {
            const href = image.getAttribute('href') || image.getAttributeNS('http://www.w3.org/1999/xlink', 'href');
            if (!href) throw new Error('Một lớp ảnh chưa tải xong.');
            if (!href.startsWith('data:')) {
                const response = await fetch(href, { mode: 'cors' });
                if (!response.ok) throw new Error('Không tải được lớp ảnh để xuất thiết kế.');
                const data = await new Promise((resolve, reject) => {
                    const reader = new FileReader();
                    reader.onload = () => resolve(reader.result);
                    reader.onerror = reject;
                    response.blob().then((blob) => reader.readAsDataURL(blob), reject);
                });
                image.setAttribute('href', data);
                image.removeAttributeNS('http://www.w3.org/1999/xlink', 'href');
            }
        }
        const url = URL.createObjectURL(
            new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' }),
        );
        try {
            const image = new Image();
            image.src = url;
            await image.decode();
            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            canvas.getContext('2d').drawImage(image, 0, 0, width, height);
            const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
            if (!blob?.size) throw new Error('Không thể xuất ảnh bìa.');
            return new File([blob], 'cover-base.png', { type: 'image/png' });
        } finally {
            URL.revokeObjectURL(url);
        }
    }
    const marker = `art-${crypto.randomUUID()}`;
    element.dataset.captureId = marker;
    try {
        const { default: html2canvas } = await import('html2canvas-pro');
        const canvas = await html2canvas(element, {
            backgroundColor: null,
            useCORS: true,
            allowTaint: false,
            scale: width / element.getBoundingClientRect().width,
            onclone(doc) {
                const root = doc.querySelector(`[data-capture-id="${marker}"]`);
                root.querySelectorAll('.v2-cover-activity-badge-preview,[data-editor-only]').forEach((n) => n.remove());
                root.querySelectorAll('[data-paragraph-id] > rect').forEach((n) => n.remove());
                if (kind === 'avatar') {
                    root.querySelectorAll(
                        layer === 'base' ? '.v2-avatar-frame-overlay' : '.v2-framed-avatar-image',
                    ).forEach((n) => n.remove());
                    root.querySelectorAll('.v2-framed-avatar-image').forEach((n) => (n.style.border = '0'));
                    root.querySelectorAll('.v2-avatar-frame-overlay').forEach((n) => {
                        Object.assign(n.style, {
                            inset: '0',
                            top: '0',
                            left: '0',
                            transform: 'none',
                            width: '100%',
                            height: '100%',
                        });
                    });
                }
            },
        });
        if (canvas.width < 1 || canvas.height < 1) throw new Error('Không thể xuất thiết kế.');
        const output = document.createElement('canvas');
        output.width = width;
        output.height = height;
        output.getContext('2d').drawImage(canvas, 0, 0, width, height);
        const blob = await new Promise((resolve) => output.toBlob(resolve, 'image/png'));
        if (!blob?.size) throw new Error('Không thể xuất thiết kế PNG.');
        return new File([blob], `${kind}-${layer}.png`, { type: 'image/png' });
    } finally {
        delete element.dataset.captureId;
    }
}
