import { useEffect, useRef, useState } from 'react';

let loaderConfigured = false;

async function loadMaps(apiKey) {
    const { importLibrary, setOptions } = await import('@googlemaps/js-api-loader');
    if (!loaderConfigured) {
        setOptions({ key: apiKey, v: 'weekly', language: 'vi', region: 'VN' });
        loaderConfigured = true;
    }
    return importLibrary('maps');
}

export default function GoogleAttendanceMap({ apiKey, center, coordinates, onPick }) {
    const canvasRef = useRef(null);
    const instance = useRef(null);
    const selection = useRef(null);
    const pick = useRef(onPick);
    const [status, setStatus] = useState('loading');
    const { latitude, longitude } = coordinates ?? {};
    const { latitude: centerLatitude, longitude: centerLongitude } = center;

    useEffect(() => {
        pick.current = onPick;
    }, [onPick]);

    useEffect(() => {
        const point =
            Number.isFinite(latitude) && Number.isFinite(longitude) ? { lat: latitude, lng: longitude } : null;
        const focus = point ?? { lat: centerLatitude, lng: centerLongitude };
        selection.current = { focus, point };
        if (!instance.current) return;

        const { map, marker } = instance.current;
        map.setCenter(focus);
        if (point) marker.setCenter(point);
        marker.setMap(point ? map : null);
    }, [centerLatitude, centerLongitude, latitude, longitude]);

    useEffect(() => {
        if (!apiKey) return undefined;

        const canvas = canvasRef.current;
        const previousAuthFailure = window.gm_authFailure;
        let alive = true;
        let failed = false;
        let clickListener;

        function showError() {
            failed = true;
            if (alive) setStatus('error');
        }

        function handleAuthFailure() {
            showError();
            previousAuthFailure?.();
        }

        window.gm_authFailure = handleAuthFailure;

        loadMaps(apiKey)
            .then(({ Map, Circle }) => {
                if (!alive || failed) return;

                const { focus, point } = selection.current;
                const map = new Map(canvas, {
                    center: focus,
                    zoom: 18,
                    draggableCursor: 'crosshair',
                    gestureHandling: 'cooperative',
                    clickableIcons: false,
                    mapTypeControl: false,
                    streetViewControl: false,
                });
                const marker = new Circle({
                    clickable: false,
                    fillColor: '#c2410c',
                    fillOpacity: 1,
                    radius: 8,
                    strokeColor: '#ffffff',
                    strokeWeight: 2,
                });
                instance.current = { map, marker };
                if (point) {
                    marker.setCenter(point);
                    marker.setMap(map);
                }
                clickListener = map.addListener('click', ({ latLng }) => {
                    if (latLng) pick.current({ latitude: latLng.lat(), longitude: latLng.lng() });
                });
                if (!failed) setStatus('ready');
            })
            .catch(showError);

        return () => {
            alive = false;
            clickListener?.remove();
            instance.current?.marker.setMap(null);
            instance.current = null;
            canvas.replaceChildren();
            if (window.gm_authFailure === handleAuthFailure) window.gm_authFailure = previousAuthFailure;
        };
    }, [apiKey]);

    const unavailable = !apiKey || status === 'error';

    return (
        <section className="v2-attendance-google-map" aria-label="Chọn tọa độ trên Google Maps">
            {unavailable ? (
                <p className="v2-attendance-google-map__status" role="alert">
                    Không tải được Google Maps. Bạn có thể chọn campus hoặc nhập tọa độ.
                </p>
            ) : (
                status === 'loading' && (
                    <p className="v2-attendance-google-map__status" role="status">
                        Đang tải Google Maps…
                    </p>
                )
            )}
            <div className="v2-attendance-google-map__canvas" ref={canvasRef} hidden={unavailable} />
        </section>
    );
}
