import { useEffect, useRef, useState } from 'react';
import circle from '@turf/circle';
import { LngLat, Map, Marker, NavigationControl, setWorkerUrl } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import 'maplibre-gl/dist/maplibre-gl.css';
import { campusAttendanceLocations } from '../../../services/attendance-location';

// The packaged worker is self-contained. A second bundling pass breaks tile decoding in production.
setWorkerUrl(workerUrl);

const mapStyle = 'https://tiles.openfreemap.org/styles/liberty';
const radiusSource = 'attendance-radius';
const initialLocationZoom = 17.5;
const pointPosition = ({ latitude, longitude }) => [longitude, latitude];
const hcmCampus = campusAttendanceLocations.find(({ campusCode }) => campusCode === 'HCM');

function selectMapPoint(map, lngLat, screenPoint, onSelect) {
    const { lat, lng } = lngLat.wrap();
    const feature = map.queryRenderedFeatures(screenPoint).find(({ sourceLayer, properties }) =>
        ['poi', 'building', 'park', 'landuse'].includes(sourceLayer)
        && typeof properties?.name === 'string' && properties.name.trim(),
    );
    const atCampusCenter = lngLat.distanceTo(LngLat.convert(pointPosition(hcmCampus))) < 1;
    onSelect({ latitude: lat, longitude: lng }, atCampusCenter ? hcmCampus.label : feature?.properties.name.trim() || '');
}

export default function ActivityLocationMap({ point, radiusMeters, onSelect, disabled }) {
    const container = useRef(null);
    const instance = useRef(null);
    const current = useRef({ point, onSelect, disabled });
    current.current = { point, onSelect, disabled };
    const [status, setStatus] = useState('loading');
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        let map;
        let ready = false;
        const timeout = window.setTimeout(fail, 12000);

        function removeMap() {
            window.clearTimeout(timeout);
            instance.current?.marker.remove();
            instance.current = null;
            map?.remove();
            map = null;
        }

        function fail() {
            removeMap();
            setStatus('error');
        }

        try {
            const selected = current.current.point;
            map = new Map({
                container: container.current,
                style: mapStyle,
                center: pointPosition(selected ?? hcmCampus),
                zoom: initialLocationZoom,
                cooperativeGestures: true,
                renderWorldCopies: false,
                dragRotate: false,
            });
            map.addControl(new NavigationControl({ showCompass: false }), 'top-right');
            map.once('load', () => {
                window.clearTimeout(timeout);
                map.addSource(radiusSource, {
                    type: 'geojson',
                    data: { type: 'FeatureCollection', features: [] },
                });
                map.addLayer({
                    id: radiusSource,
                    type: 'fill',
                    source: radiusSource,
                    paint: { 'fill-color': '#f97316', 'fill-opacity': 0.18, 'fill-outline-color': '#c2410c' },
                });
                instance.current = { map, marker: new Marker({ color: '#c2410c' }) };
                ready = true;
                setStatus('ready');
            });
            map.on('error', (event) => {
                if (!ready && !event.sourceId) fail();
            });
            map.on('click', ({ lngLat, point: screenPoint }) => {
                if (ready && !current.current.disabled) {
                    selectMapPoint(map, lngLat, screenPoint, current.current.onSelect);
                }
            });
        } catch {
            fail();
        }

        return removeMap;
    }, [attempt]);

    useEffect(() => {
        if (!instance.current) return;
        const { map, marker } = instance.current;
        const source = map.getSource(radiusSource);
        if (!point) {
            marker.remove();
            source.setData({ type: 'FeatureCollection', features: [] });
            return;
        }
        const position = pointPosition(point);
        source.setData(circle(position, radiusMeters, { units: 'meters' }));
        marker.setLngLat(position).addTo(map);
        map.jumpTo({ center: position, zoom: Math.max(map.getZoom(), 13) });
    }, [point, radiusMeters, status]);

    return (
        <div className="v2-activity-location-map">
            {status === 'loading' && <p role="status">Đang tải bản đồ…</p>}
            {status === 'error' && (
                <div role="alert">
                    Không tải được bản đồ. Thử lại hoặc chọn phòng campus.
                    <button type="button" className="v2-button" onClick={() => {
                        setStatus('loading');
                        setAttempt((value) => value + 1);
                    }}>
                        Thử lại
                    </button>
                </div>
            )}
            <div ref={container} className="v2-activity-location-map-canvas" aria-label="Bản đồ chọn địa điểm"
                hidden={status === 'error'} />
            {status === 'ready' && (
                <button type="button" className="v2-button" disabled={disabled} onClick={() => {
                    const { map } = instance.current;
                    const center = map.getCenter();
                    selectMapPoint(map, center, map.project(center), onSelect);
                }}>
                    Ghim tại tâm bản đồ
                </button>
            )}
        </div>
    );
}
