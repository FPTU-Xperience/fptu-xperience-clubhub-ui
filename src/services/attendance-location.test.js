import assert from 'node:assert/strict';
import test from 'node:test';
import {
    campusAttendanceLocations,
    googleAttendanceMapUrl,
    googleMapsShortLink,
    loadAttendanceCampuses,
    parseGoogleMapsCoordinates,
} from './attendance-location.js';

test('imports coordinates copied from Google Maps, including zero and negative coordinates', () => {
    assert.deepEqual(parseGoogleMapsCoordinates(' -33.8688, 151.2093 '), { latitude: -33.8688, longitude: 151.2093 });
    assert.deepEqual(parseGoogleMapsCoordinates('0, 0'), { latitude: 0, longitude: 0 });
});

test('uses the place pin instead of the viewport center in a Google Maps link', () => {
    const place = 'https://www.google.com/maps/place/FPT/@21.016,105.529,17z/data=!3m1!4b1!3d21.0124167!4d105.5252892';
    assert.deepEqual(parseGoogleMapsCoordinates(place), { latitude: 21.0124167, longitude: 105.5252892 });
    assert.deepEqual(parseGoogleMapsCoordinates('https://maps.google.com/?q=10.8411276,106.809883'), {
        latitude: 10.8411276,
        longitude: 106.809883,
    });
    assert.deepEqual(parseGoogleMapsCoordinates('https://www.google.com/maps/search/15.9688859,+108.2608913'), {
        latitude: 15.9688859,
        longitude: 108.2608913,
    });
});

test('rejects unusable coordinates and links without an exact Google Maps location', () => {
    for (const input of [
        '91, 106',
        '21, -181',
        ', 0',
        'https://www.google.com/maps/@21.016,105.529,17z',
        'https://maps.app.goo.gl/example',
        'https://example.com/maps?q=21,105',
    ]) {
        assert.equal(parseGoogleMapsCoordinates(input), null, input);
    }
});

test('opens Google Maps at each campus coordinate or searches for the entered venue', () => {
    assert.deepEqual(
        campusAttendanceLocations.map(({ id }) => id),
        ['hcm', 'han', 'dan'],
    );
    for (const { latitude, longitude } of campusAttendanceLocations) {
        const url = new URL(googleAttendanceMapUrl({ latitude, longitude }, 'Other location'));
        assert.equal(url.origin, 'https://www.google.com');
        assert.equal(url.searchParams.get('api'), '1');
        assert.deepEqual(parseGoogleMapsCoordinates(url.href), { latitude, longitude });
    }
    const url = new URL(googleAttendanceMapUrl(null, ' Hội trường A '));
    assert.equal(url.searchParams.get('query'), 'Hội trường A');
});

test('adds and overrides campus presets from deploy configuration', () => {
    const configured = loadAttendanceCampuses(
        JSON.stringify([
            { campusCode: 'can', label: 'Campus bổ sung', latitude: 10, longitude: 105 },
            { campusCode: 'HAN', label: 'Hà Nội', latitude: 21, longitude: 105 },
            { campusCode: 'invalid', label: 'Vị trí sai', latitude: 100, longitude: 105 },
        ]),
    );
    assert.equal(configured.length, 4);
    assert.equal(configured.find(({ campusCode }) => campusCode === 'HAN').latitude, 21);
    assert.equal(configured.find(({ campusCode }) => campusCode === 'CAN').label, 'Campus bổ sung');
    assert.deepEqual(loadAttendanceCampuses('invalid JSON'), campusAttendanceLocations);
});

test('recognizes only HTTPS Google Maps short links for opening directly', () => {
    assert.equal(googleMapsShortLink('https://maps.app.goo.gl/example'), 'https://maps.app.goo.gl/example');
    assert.equal(googleMapsShortLink('https://goo.gl/maps/example'), 'https://goo.gl/maps/example');
    assert.equal(googleMapsShortLink('https://maps.app.goo.gl.example.org/example'), null);
    assert.equal(googleMapsShortLink('https://goo.gl/example'), null);
    assert.equal(googleMapsShortLink('http://maps.app.goo.gl/example'), null);
});
