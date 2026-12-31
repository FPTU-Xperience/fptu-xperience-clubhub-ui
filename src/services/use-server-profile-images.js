import { useCallback, useEffect, useRef, useState } from 'react';
import { profileStorageKey } from '../pages/v2/profile-data.js';
import { publishProfileImageSaved, subscribeProfileImageSaved } from './profile-image-sync.js';
import { confirmedImageAttachment } from './media-attachment.js';

export function useServerProfileImages(user, sessionKey, api, profileResult) {
    const [error, setError] = useState('');
    const generation = useRef(0);
    const account = profileStorageKey(user);
    useEffect(() => {
        generation.current++;
        setError('');
        const unsubscribe = subscribeProfileImageSaved(account, () => profileResult.retry());
        return () => {
            generation.current++;
            unsubscribe();
        };
    }, [account, sessionKey, profileResult.retry]);
    const saveImage = useCallback(
        async (kind, file, appearance = {}, artworkDraft = null) => {
            if (!['avatar', 'cover'].includes(kind)) throw new Error('Loại ảnh không hợp lệ.');
            const field = kind === 'avatar' ? 'avatarUrl' : 'coverImageUrl';
            if (!profileResult.data?.editableFields?.includes(`profile.${field}`))
                throw new Error('Máy chủ chưa cho phép lưu ảnh này. Hãy tải lại hồ sơ.');
            const ticket = generation.current;
            try {
                if (artworkDraft && !profileResult.data.editableFields.includes('profile.artwork'))
                    throw new Error('Máy chủ chưa hỗ trợ đồng bộ thiết kế. Hãy cập nhật rồi thử lại.');
                const upload = async (asset) => {
                    if (ticket !== generation.current) throw new Error('Phiên chỉnh ảnh đã thay đổi.');
                    const value = await api.uploadPublicImage(
                        asset,
                        kind === 'avatar' ? 'student-avatar' : 'student-cover',
                        user.id,
                    );
                    if (ticket !== generation.current) throw new Error('Phiên chỉnh ảnh đã thay đổi.');
                    return value;
                };
                const sourceUrl = artworkDraft?.sourceFile
                    ? await upload(artworkDraft.sourceFile)
                    : artworkDraft?.sourceUrl || null;
                const frameUrl = artworkDraft?.frameFile ? await upload(artworkDraft.frameFile) : null;
                const url = await api.uploadPublicImage(
                    file,
                    kind === 'avatar' ? 'student-avatar' : 'student-cover',
                    user.id,
                );
                if (ticket !== generation.current) throw new Error('Phiên chỉnh ảnh đã thay đổi.');
                const saved = await profileResult.save(
                    {
                        ...appearance,
                        [field]: url,
                        ...(artworkDraft
                            ? {
                                  artwork: {
                                      ...(profileResult.data.profile.artwork || { schemaVersion: 1 }),
                                      [kind]: {
                                          publishedUrl: url,
                                          sourceUrl,
                                          ...(kind === 'avatar'
                                              ? {
                                      shape: artworkDraft.shape || 'circle',
                                                    frameOverlay: frameUrl
                                                        ? { frameId: appearance.avatarFrame, url: frameUrl, inset: 0 }
                                                        : artworkDraft.frameOverlay || null,
                                                }
                                              : {}),
                                          editor: { client: 'web', state: artworkDraft.state },
                                      },
                                  },
                              }
                            : {}),
                    },
                    artworkDraft?.expectedVersion,
                );
                if (ticket !== generation.current) throw new Error('Phiên chỉnh ảnh đã thay đổi.');
                confirmedImageAttachment({ ...saved.profile, version: saved.version }, { [field]: url });
                if (artworkDraft && saved.profile.artwork?.[kind]?.publishedUrl !== saved.profile[field])
                    throw new Error('Máy chủ chưa xác nhận thiết kế đã lưu. Hãy tải lại hồ sơ.');
                publishProfileImageSaved(account, kind, 'server');
                setError('');
                return saved.profile[field];
            } catch (issue) {
                if (ticket === generation.current) {
                    setError(issue.message);
                    profileResult.retry();
                }
                throw issue;
            }
        },
        [api, user?.id, profileResult.save, profileResult.data?.editableFields, account],
    );
    return {
        images: {
            avatar: profileResult.data?.profile.avatarUrl || '',
            cover: profileResult.data?.profile.coverImageUrl || '',
        },
        error,
        saveImage,
    };
}
