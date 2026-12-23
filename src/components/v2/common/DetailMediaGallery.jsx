import { createContext, useContext } from 'react';

const GalleryContext = createContext(null);

export function DetailMediaGallery({ images, loadImage, children }) {
    return <GalleryContext.Provider value={{ images, loadImage }}>{children}</GalleryContext.Provider>;
}

export function useDetailMediaGallery() {
    return useContext(GalleryContext);
}
