import { useEffect, useState } from 'react';
import { VenuePicker } from '../../../components/v2/activity-detail/ActivityBooking';

export default function ApplicationVenuePicker({ api, clubId, selected, onChange, busy }) {
    const [catalog, setCatalog] = useState(null);
    const [error, setError] = useState('');
    const [retry, setRetry] = useState(0);

    useEffect(() => {
        let active = true;
        setCatalog(null);
        setError('');
        api.request(`/api/activity-applications/venue-catalog?clubId=${encodeURIComponent(clubId)}`)
            .then((value) => { if (active) setCatalog(value); })
            .catch(() => { if (active) setError('Không tải được sơ đồ và danh sách phòng.'); });
        return () => { active = false; };
    }, [api, clubId, retry]);

    const toggle = (id) => {
        const ids = selected.includes(id) ? selected.filter((current) => current !== id) : [...selected, id];
        const names = ids.map((value) => catalog.venues.find((room) => room.id === value)?.name).filter(Boolean);
        onChange(ids, names.join(' · '));
    };

    const locations = catalog?.attendanceLocations;
    const byBuilding = new Map(Object.entries(locations ?? {}).map(([building, point]) =>
        [building.toLocaleLowerCase('vi'), point]));
    const points = selected.map((id) => {
        const room = catalog?.venues.find((venue) => venue.id === id);
        return room && (byBuilding.get((room.building ?? '').toLocaleLowerCase('vi')) ?? byBuilding.get(''));
    });
    const point = points[0];
    const hasSharedPoint = point && points.every((item) =>
        item?.latitude === point.latitude && item.longitude === point.longitude);

    return (
        <div className="booking-workspace">
            {error && <div className="booking-callout" role="alert">
                <p>{error}</p>
                <button type="button" className="v2-button" onClick={() => setRetry((count) => count + 1)}>Tải lại</button>
            </div>}
            {!catalog && !error && <p role="status">Đang tải sơ đồ…</p>}
            {catalog && <>
                <VenuePicker venues={catalog.venues} layouts={catalog.layouts} selected={selected}
                    onToggle={toggle} busy={busy} initialView="list" searchable />
                {selected.filter((id) => !catalog.venues.some((room) => room.id === id)).map((id) => (
                    <button key={id} type="button" className="v2-button" onClick={() => toggle(id)}>
                        Bỏ chọn phòng #{id} đã ngừng nhận booking
                    </button>
                ))}
            </>}
            {locations && selected.length > 0 && (
                <p className="v2-report-editor-hint" role="status">
                    {hasSharedPoint
                        ? `Tọa độ điểm danh mặc định: ${point.latitude.toFixed(6)}, ${point.longitude.toFixed(6)} · Bán kính ${catalog.attendanceRadiusMeters} m.`
                        : points.every(Boolean)
                            ? 'Các phòng đã chọn thuộc nhiều cơ sở. Chọn tọa độ khi tạo phiên điểm danh.'
                            : 'Một số phòng chưa có tọa độ mặc định. Có thể thiết lập tọa độ khi tạo phiên điểm danh.'}
                </p>
            )}
            <p className="v2-report-editor-hint">
                Khi gửi đơn, các phòng đã chọn và giờ dự kiến sẽ tạo yêu cầu đặt phòng cùng hồ sơ. Chỉ sử dụng phòng sau khi CTSV xác nhận.
            </p>
        </div>
    );
}
