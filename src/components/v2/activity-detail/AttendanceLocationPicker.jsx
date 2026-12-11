import { lazy, Suspense, useId, useState } from 'react';
import {
    googleAttendanceMapUrl,
    googleMapsShortLink,
    loadAttendanceCampuses,
    parseGoogleMapsCoordinates,
    readAttendanceCoordinates,
} from '../../../services/attendance-location';

const GoogleAttendanceMap = lazy(() => import('./GoogleAttendanceMap'));
const mapsApiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY?.trim();
const campusAttendanceLocations = loadAttendanceCampuses(import.meta.env.VITE_ATTENDANCE_CAMPUSES);

export default function AttendanceLocationPicker({ latitude, longitude, radiusMeters, campusCode, location, onPick }) {
    const [showMap, setShowMap] = useState(false);
    const [input, setInput] = useState('');
    const [invalidInput, setInvalidInput] = useState(false);
    const campusId = useId();
    const helpId = useId();
    const coordinates = readAttendanceCoordinates(latitude, longitude);
    const preferredCampus = campusAttendanceLocations.find((option) => option.campusCode === campusCode?.toUpperCase());
    const shortLink = googleMapsShortLink(input);
    const campus = campusAttendanceLocations.find(
        (option) => option.latitude === coordinates?.latitude && option.longitude === coordinates?.longitude,
    );

    function applyCoordinates() {
        const next = parseGoogleMapsCoordinates(input);
        setInvalidInput(!next);
        if (next) {
            onPick(next);
            setInput('');
        }
    }

    return (
        <div className="v2-attendance-location">
            <div className="v2-attendance-campus">
                <label htmlFor={campusId}>Vị trí campus</label>
                <select
                    id={campusId}
                    value={campus?.id ?? ''}
                    onChange={(event) => {
                        const selected = campusAttendanceLocations.find((option) => option.id === event.target.value);
                        if (selected) onPick(selected);
                    }}
                >
                    <option value="" disabled>
                        Chọn campus FPT
                    </option>
                    {campusAttendanceLocations.map((option) => (
                        <option key={option.id} value={option.id}>
                            {option.label}
                        </option>
                    ))}
                </select>
            </div>
            <div className="v2-attendance-location-actions">
                {mapsApiKey && (
                    <button
                        type="button"
                        className="v2-button"
                        aria-expanded={showMap}
                        onClick={() => setShowMap((visible) => !visible)}
                    >
                        {showMap ? 'Ẩn bản đồ' : 'Chọn trên bản đồ'}
                    </button>
                )}
                <a
                    className="v2-button"
                    href={googleAttendanceMapUrl(coordinates, location)}
                    target="_blank"
                    rel="noopener noreferrer"
                >
                    Mở Google Maps
                </a>
            </div>
            {showMap && (
                <Suspense fallback={<p role="status">Đang tải bản đồ…</p>}>
                    <GoogleAttendanceMap
                        apiKey={mapsApiKey}
                        center={preferredCampus}
                        coordinates={coordinates}
                        radiusMeters={Number(radiusMeters)}
                        onPick={onPick}
                    />
                </Suspense>
            )}
            <div className="v2-attendance-coordinate-import">
                <label>
                    Tọa độ hoặc liên kết Google Maps
                    <input
                        value={input}
                        onChange={(event) => {
                            setInput(event.target.value);
                            setInvalidInput(false);
                        }}
                        onKeyDown={(event) => {
                            if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
                                event.preventDefault();
                                if (input.trim() && !shortLink) applyCoordinates();
                            }
                        }}
                        aria-invalid={invalidInput}
                        aria-describedby={helpId}
                    />
                </label>
                {shortLink ? (
                    <a className="v2-button" href={shortLink} target="_blank" rel="noopener noreferrer">
                        Mở liên kết rút gọn
                    </a>
                ) : (
                    <button type="button" className="v2-button" disabled={!input.trim()} onClick={applyCoordinates}>
                        Áp dụng
                    </button>
                )}
            </div>
            <p id={helpId} role={invalidInput ? 'alert' : undefined}>
                {shortLink
                    ? 'Mở liên kết, sao chép tọa độ của ghim rồi dán vào ô trên.'
                    : invalidInput
                      ? 'Hãy dán cặp vĩ độ, kinh độ hợp lệ hoặc liên kết Google Maps có tọa độ ghim.'
                      : 'Nhấp chuột phải vào vị trí trên Google Maps, sao chép tọa độ rồi dán vào ô trên.'}
            </p>
        </div>
    );
}
