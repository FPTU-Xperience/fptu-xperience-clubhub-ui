import { useEffect, useRef, useState } from 'react';

let loaderConfigured = false;
const MAP_LOAD_TIMEOUT_MS = 12_000;
const MAP_FAILURE_MESSAGES = {
    timeout: 'Google Maps mất quá nhiều thời gian để tải.',
    denied: 'Google Maps từ chối quyền truy cập.',
    error: 'Không tải được Google Maps.',
};

async function loadMaps(apiKey) {
    const { importLibrary, setOptions } = await import('@googlemaps/js-api-loader');
    if (!loaderConfigured) {
        setOptions({ key: apiKey, v: 'weekly', language: 'vi', region: 'VN' });
        loaderConfigured = true;
    }
    return importLibrary('maps');
}

function updateMap({ map, marker, geofence }, { focus, point, zoom, radius }) {
    if (point) marker.setCenter(point);
    marker.setMap(point ? map : null);
    if (point && radius > 0) {
        geofence.setCenter(point);
        geofence.setRadius(radius);
        geofence.setMap(map);
        map.fitBounds(geofence.getBounds(), 24);
    } else {
        geofence.setMap(null);
        map.setCenter(focus);
        map.setZoom(zoom);
    }
}

export default function GoogleAttendanceMap({ apiKey, center, coordinates, radiusMeters, onPick }) {
    const canvasRef = useRef(null);
    const instance = useRef(null);
    const selection = useRef(null);
    const pick = useRef(onPick);
    const [status, setStatus] = useState('loading');
    const [attempt, setAttempt] = useState(0);
    const { latitude, longitude } = coordinates ?? {};
    const { latitude: centerLatitude, longitude: centerLongitude } = center ?? {};

    useEffect(() => {
        pick.current = onPick;
    }, [onPick]);

    useEffect(() => {
        const point =
            Number.isFinite(latitude) && Number.isFinite(longitude) ? { lat: latitude, lng: longitude } : null;
        const campus = Number.isFinite(centerLatitude) && Number.isFinite(centerLongitude);
        selection.current = {
            focus: point ?? (campus ? { lat: centerLatitude, lng: centerLongitude } : { lat: 16, lng: 106 }),
            zoom: point || campus ? 18 : 5,
            point,
            radius: Number.isFinite(radiusMeters) && radiusMeters > 0 ? radiusMeters : 0,
        };
        if (instance.current) updateMap(instance.current, selection.current);
    }, [centerLatitude, centerLongitude, latitude, longitude, radiusMeters]);

    useEffect(() => {
        if (!apiKey) return undefined;

        const canvas = canvasRef.current;
        const previousAuthFailure = window.gm_authFailure;
        let alive = true;
        let failed = false;
        let clickListener;
        let tilesListener;
        const timeout = window.setTimeout(() => showError('timeout'), MAP_LOAD_TIMEOUT_MS);

        function releaseMap() {
            clickListener?.remove();
            tilesListener?.remove();
            clickListener = undefined;
            tilesListener = undefined;
            instance.current?.marker.setMap(null);
            instance.current?.geofence.setMap(null);
            instance.current = null;
            canvas.replaceChildren();
        }

        function showError(nextStatus) {
            if (!alive || failed) return;
            failed = true;
            window.clearTimeout(timeout);
            releaseMap();
            setStatus(nextStatus);
        }

        function handleAuthFailure() {
            showError('denied');
            previousAuthFailure?.();
        }

        window.gm_authFailure = handleAuthFailure;

        loadMaps(apiKey)
            .then(({ Map, Circle }) => {
                if (!alive || failed) return;

                const { focus, zoom } = selection.current;
                const map = new Map(canvas, {
                    center: focus,
                    zoom,
                    draggableCursor: 'crosshair',
                    gestureHandling: 'cooperative',
                    clickableIcons: false,
                    mapTypeControl: false,
                    streetViewControl: false,
                });
                if (failed) return;
                const marker = new Circle({
                    clickable: false,
                    fillColor: '#c2410c',
                    fillOpacity: 1,
                    radius: 8,
                    strokeColor: '#ffffff',
                    strokeWeight: 2,
                });
                const geofence = new Circle({
                    clickable: false,
                    fillColor: '#2563eb',
                    fillOpacity: 0.18,
                    strokeColor: '#1d4ed8',
                    strokeWeight: 2,
                });
                instance.current = { map, marker, geofence };
                tilesListener = map.addListener('tilesloaded', () => {
                    if (!alive || failed) return;
                    window.clearTimeout(timeout);
                    tilesListener?.remove();
                    tilesListener = undefined;
                    setStatus('ready');
                });
                updateMap(instance.current, selection.current);
                clickListener = map.addListener('click', ({ latLng }) => {
                    if (latLng) pick.current({ latitude: latLng.lat(), longitude: latLng.lng() });
                });
            })
            .catch(() => showError('error'));

        return () => {
            alive = false;
            window.clearTimeout(timeout);
            releaseMap();
            if (window.gm_authFailure === handleAuthFailure) window.gm_authFailure = previousAuthFailure;
        };
    }, [apiKey, attempt]);

    const failure = !apiKey ? MAP_FAILURE_MESSAGES.error : MAP_FAILURE_MESSAGES[status];

    return (
        <section className="v2-attendance-google-map" aria-label="Chọn tọa độ trên Google Maps">
            {failure ? (
                <div className="v2-attendance-google-map__failure">
                    <p className="v2-attendance-google-map__status" role="alert">
                        {failure} Chọn campus hoặc bấm Mở Google Maps để lấy tọa độ.
                    </p>
                    {apiKey && status !== 'denied' && (
                        <button
                            className="v2-button"
                            type="button"
                            onClick={() => {
                                setStatus('loading');
                                setAttempt((value) => value + 1);
                            }}
                        >
                            Thử tải lại bản đồ
                        </button>
                    )}
                </div>
            ) : status === 'loading' && (
                <p className="v2-attendance-google-map__status" role="status">
                    Đang tải Google Maps…
                </p>
            )}
            <div className="v2-attendance-google-map__canvas" ref={canvasRef} hidden={Boolean(failure)} />
            {status === 'ready' && coordinates && Number.isFinite(radiusMeters) && radiusMeters > 0 && (
                <p>Bán kính điểm danh {radiusMeters} m</p>
            )}
        </section>
    );
}
