export const campusAttendanceLocations = [
    { id: 'hcm', label: 'Đại học FPT TP.HCM · Khu Công nghệ cao', latitude: 10.8411276, longitude: 106.809883 },
    { id: 'hn', label: 'Đại học FPT Hà Nội · Hòa Lạc', latitude: 21.0124167, longitude: 105.5252892 },
    { id: 'dn', label: 'Đại học FPT Đà Nẵng · FPT City', latitude: 15.9688859, longitude: 108.2608913 },
];

export function readAttendanceCoordinates(latitude, longitude) {
    if (latitude == null || longitude == null || !String(latitude).trim() || !String(longitude).trim()) {
        return null;
    }
    const lat = Number(latitude);
    const lng = Number(longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
        return null;
    }
    return { latitude: lat, longitude: lng };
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
