import { lazy, Suspense } from 'react';
const attendanceRadiusMeters = 500;
const ActivityLocationMap = lazy(() => import('./ActivityLocationMap'));

export default function ApplicationMapPicker({ point, onSelect, disabled }) {
    function selectPoint({ latitude, longitude }, locationName = '') {
        if (disabled) return;
        onSelect({
            latitude: Number(latitude.toFixed(6)),
            longitude: Number(longitude.toFixed(6)),
        }, locationName);
    }

    return (
        <div className="v2-application-map-picker">
            <Suspense fallback={<p role="status">Đang tải bản đồ…</p>}>
                <ActivityLocationMap point={point} radiusMeters={attendanceRadiusMeters}
                    onSelect={selectPoint} disabled={disabled} />
            </Suspense>
            {point && (
                <p role="status">
                    Đã ghim {point.latitude.toFixed(6)}, {point.longitude.toFixed(6)} · Bán kính điểm danh {attendanceRadiusMeters} m
                </p>
            )}
        </div>
    );
}
