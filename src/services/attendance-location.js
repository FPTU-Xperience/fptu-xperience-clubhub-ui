export const campusAttendanceLocations = [
    {
        id: 'hcm',
        campusCode: 'HCM',
        label: 'Đại học FPT TP.HCM · Khu Công nghệ cao',
        latitude: 10.8411276,
        longitude: 106.809883,
    },
    {
        id: 'han',
        campusCode: 'HAN',
        label: 'Đại học FPT Hà Nội · Hòa Lạc',
        latitude: 21.0124167,
        longitude: 105.5252892,
    },
    {
        id: 'dan',
        campusCode: 'DAN',
        label: 'Đại học FPT Đà Nẵng · FPT City',
        latitude: 15.9688859,
        longitude: 108.2608913,
    },
];

export function loadAttendanceCampuses(configuration) {
    if (!configuration?.trim()) return campusAttendanceLocations;
    let entries;
    try {
        entries = JSON.parse(configuration);
    } catch {
        return campusAttendanceLocations;
    }
    if (!Array.isArray(entries)) return campusAttendanceLocations;

    const campuses = new Map(campusAttendanceLocations.map((campus) => [campus.campusCode, campus]));
    for (const entry of entries) {
        const campusCode = typeof entry?.campusCode === 'string' ? entry.campusCode.trim().toUpperCase() : '';
        const label = typeof entry?.label === 'string' ? entry.label.trim() : '';
        const coordinates = readAttendanceCoordinates(entry?.latitude, entry?.longitude);
        if (/^[A-Z0-9_-]+$/.test(campusCode) && label && coordinates) {
            campuses.set(campusCode, { id: campusCode.toLowerCase(), campusCode, label, ...coordinates });
        }
    }
    return [...campuses.values()];
}

export function readAttendanceCoordinates(latitude, longitude) {
    if (
        ![latitude, longitude].every(
            (value) => (typeof value === 'number' || typeof value === 'string') && String(value).trim(),
        )
    ) {
        return null;
    }
    const lat = Number(latitude);
    const lng = Number(longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
        return null;
    }
    return { latitude: lat, longitude: lng };
}

export function googleMapsShortLink(input) {
    try {
        const url = new URL(input.trim());
        if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;
        const path = url.pathname;
        if (
            (url.hostname === 'maps.app.goo.gl' && /^\/[\w-]+\/?$/.test(path)) ||
            (url.hostname === 'goo.gl' && /^\/maps\/[\w-]+\/?$/.test(path))
        ) {
            return url.href;
        }
    } catch {
        return null;
    }
    return null;
}

const decimal = '[+-]?\\d+(?:\\.\\d+)?';
const coordinatePair = new RegExp(`^\\s*(${decimal})\\s*,\\s*(${decimal})\\s*$`);
const placePin = new RegExp(`!3d(${decimal})!4d(${decimal})(?=!|$)`);
const googleMapsHosts = new Set([
    'www.google.com',
    'google.com',
    'maps.google.com',
    'www.google.com.vn',
    'maps.google.com.vn',
]);

function parseCoordinatePair(value) {
    const match = value?.match(coordinatePair);
    return match ? readAttendanceCoordinates(match[1], match[2]) : null;
}

export function parseGoogleMapsCoordinates(input) {
    const coordinates = parseCoordinatePair(input);
    if (coordinates) return coordinates;

    try {
        const url = new URL(input.trim());
        if (url.protocol !== 'https:' || !googleMapsHosts.has(url.hostname)) return null;
        const path = decodeURIComponent(url.pathname);
        if (!/^\/maps(?:\/|$)/.test(path) && !url.hostname.startsWith('maps.')) return null;

        const place = /^\/maps\/(?:place|search)\/([^/]+)/.exec(path);
        const pin = place && placePin.exec(path);
        if (pin) return readAttendanceCoordinates(pin[1], pin[2]);

        return (
            parseCoordinatePair(url.searchParams.get('query')) ||
            parseCoordinatePair(url.searchParams.get('q')) ||
            parseCoordinatePair(place?.[1].replace(/\+/g, ' '))
        );
    } catch {
        return null;
    }
}

export function googleAttendanceMapUrl(coordinates, location) {
    const query = coordinates
        ? `${coordinates.latitude},${coordinates.longitude}`
        : location?.trim() || 'Trường Đại học FPT';
    return `https://www.google.com/maps/search/?${new URLSearchParams({ api: '1', query })}`;
}
