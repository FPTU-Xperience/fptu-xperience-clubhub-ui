import { useEffect, useRef, useState } from 'react';
import { Camera, ScanLine, X } from 'lucide-react';
import { decodeAttendanceQrImage } from '../../../services/attendance-qr-image';
import { checkInShareCode, checkInShareLink, isAttendanceCode } from '../../../services/public-share-links';
import { attendanceError } from '../../../services/activity-sessions';

const shareOrigin = import.meta.env.VITE_CLUBHUB_APP_URL;

function currentLocation() {
    return new Promise((resolve, reject) => {
        if (!navigator.geolocation) return reject(new Error('Trình duyệt không hỗ trợ vị trí.'));
        navigator.geolocation.getCurrentPosition(
            ({ coords }) => resolve({ latitude: coords.latitude, longitude: coords.longitude, accuracyMeters: coords.accuracy }),
            () => reject(new Error('Không lấy được vị trí hiện tại. Kiểm tra quyền vị trí và thử lại.')),
            { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
        );
    });
}

export function PersonalAttendanceCode({ api, activityId, session, sessionsPath, onVerified }) {
    const [card, setCard] = useState(null);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const inFlight = useRef(null);
    const verified = useRef(onVerified);
    verified.current = onVerified;
    useEffect(() => () => inFlight.current?.abort(), []);

    useEffect(() => {
        if (!card) return;
        const controller = new AbortController();
        const expiry = setTimeout(() => {
            setCard(null);
            setError('Mã đã hết hạn. Tạo mã mới nếu phiên vẫn đang mở.');
        }, Math.max(0, card.expiresAt - Date.now()));
        let pending = false;
        const poll = async () => {
            if (pending || document.hidden) return;
            pending = true;
            try {
                const value = await api.request(sessionsPath, { signal: controller.signal });
                if (controller.signal.aborted) return;
                const row = value?.items?.find((item) => item.id === session.id);
                if (row?.alreadyVerified) {
                    setCard(null);
                    verified.current?.();
                } else if (row?.sourceActions?.canCheckIn === false || value?.attendanceOpen === false) {
                    setCard(null);
                    setError('Phiên này hiện không mở điểm danh.');
                }
            } catch {
                // Keep the QR usable until its server deadline if the status check fails.
            } finally {
                pending = false;
            }
        };
        const timer = setInterval(poll, 5000);
        return () => {
            controller.abort();
            clearInterval(timer);
            clearTimeout(expiry);
        };
    }, [api, card, session.id, sessionsPath]);

    const issue = async () => {
        if (inFlight.current) return;
        const controller = new AbortController();
        inFlight.current = controller;
        setError('');
        setBusy(true);
        try {
            const location = session.attendanceWindow?.requiresLocation ? await currentLocation() : null;
            if (controller.signal.aborted) return;
            const requestedAt = Date.now();
            const value = await api.request(
                `/api/activities/${encodeURIComponent(activityId)}/sessions/${session.id}/personal-attendance-code`,
                { method: 'POST', body: JSON.stringify({ location }), signal: controller.signal },
            );
            const ttl = Date.parse(value?.expiresAt) - Date.parse(value?.serverTime);
            if (value?.sessionId !== session.id || !isAttendanceCode(value.challenge) || !(ttl > 0 && ttl <= 300000)) {
                throw new Error('Máy chủ chưa cấp mã điểm danh hợp lệ.');
            }
            const expiresAt = requestedAt + ttl;
            const link = checkInShareLink(activityId, value.challenge, shareOrigin);
            const { default: qr } = await import('qrcode');
            const image = await qr.toDataURL(link, { width: 420, margin: 4, errorCorrectionLevel: 'M' });
            if (controller.signal.aborted) return;
            if (expiresAt <= Date.now()) throw new Error('Mã đã hết hạn. Hãy thử lại.');
            setCard({ image, link, expiresAt });
        } catch (issue) {
            if (!controller.signal.aborted) setError(attendanceError(issue));
        } finally {
            if (inFlight.current === controller) inFlight.current = null;
            if (!controller.signal.aborted) setBusy(false);
        }
    };
    return (
        <div className="v2-personal-code">
            <strong>Mã điểm danh cá nhân</strong>
            {card ? (
                <>
                    <p>Đưa mã cho ban tổ chức quét. Mỗi mã dùng được một lần.</p>
                    <div className="v2-attendance-qr-frame">
                        <img width="420" height="420" className="v2-attendance-qr" src={card.image} alt="Mã QR điểm danh cá nhân" />
                    </div>
                    <p>Hết hạn lúc {new Date(card.expiresAt).toLocaleTimeString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}</p>
                    <details><summary>Hiện liên kết cho ban tổ chức</summary>
                        <input aria-label="Liên kết điểm danh cá nhân" readOnly value={card.link} onFocus={(event) => event.target.select()} />
                    </details>
                </>
            ) : (
                <button type="button" className="v2-button v2-button--primary" disabled={busy} onClick={issue}>
                    <ScanLine size={17} aria-hidden="true" /> {busy ? 'Đang lấy mã…' : 'Tạo mã điểm danh'}
                </button>
            )}
            {error && <p className="v2-check-in-feedback is-error" role="alert">{error}</p>}
        </div>
    );
}

/** QR dùng chung do ban tổ chức hiển thị; sinh viên tự quét và xác nhận trên mobile. */
export function SharedAttendanceCode({ api, activityId, session }) {
    const [card, setCard] = useState(null);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const inFlight = useRef(null);
    useEffect(() => () => inFlight.current?.abort(), []);

    useEffect(() => {
        if (!card) return;
        const expiry = setTimeout(() => {
            setCard(null);
            setError('QR đã hết hạn. Tạo mã mới nếu phiên vẫn đang mở.');
        }, Math.max(0, card.expiresAt - Date.now()));
        return () => clearTimeout(expiry);
    }, [card]);

    const issue = async () => {
        if (inFlight.current) return;
        const controller = new AbortController();
        inFlight.current = controller;
        setBusy(true);
        setError('');
        try {
            const requestedAt = Date.now();
            const value = await api.request(
                `/api/activities/${encodeURIComponent(activityId)}/sessions/${session.id}/shared-attendance-code`,
                { method: 'POST', signal: controller.signal },
            );
            const ttl = Date.parse(value?.expiresAt) - Date.parse(value?.serverTime);
            if (value?.activityId !== Number(activityId) || value?.sessionId !== session.id || !isAttendanceCode(value?.code)
                || !(ttl > 0 && ttl <= 300000)) {
                throw new Error('Máy chủ chưa cấp QR điểm danh hợp lệ.');
            }
            const link = checkInShareLink(activityId, value.code, shareOrigin);
            const { default: qr } = await import('qrcode');
            const image = await qr.toDataURL(link, { width: 420, margin: 4, errorCorrectionLevel: 'M' });
            if (controller.signal.aborted) return;
            const expiresAt = requestedAt + ttl;
            if (expiresAt <= Date.now()) throw new Error('QR đã hết hạn. Hãy tạo mã mới.');
            setCard({ image, link, expiresAt });
        } catch (issue) {
            if (!controller.signal.aborted) setError(attendanceError(issue));
        } finally {
            if (inFlight.current === controller) inFlight.current = null;
            if (!controller.signal.aborted) setBusy(false);
        }
    };

    return (
        <div className="v2-personal-code">
            <strong>QR điểm danh cho người tham gia</strong>
            {card ? (
                <>
                    <p>Hiển thị QR này để người tham gia quét bằng ứng dụng ClubHub và tự xác nhận điểm danh.</p>
                    <div className="v2-attendance-qr-frame">
                        <img width="420" height="420" className="v2-attendance-qr" src={card.image} alt="QR điểm danh hoạt động" />
                    </div>
                    <p>Hết hạn lúc {new Date(card.expiresAt).toLocaleTimeString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}</p>
                    <details><summary>Hiện liên kết QR</summary>
                        <input aria-label="Liên kết QR điểm danh hoạt động" readOnly value={card.link} onFocus={(event) => event.target.select()} />
                    </details>
                </>
            ) : (
                <button type="button" className="v2-button v2-button--primary" disabled={busy} onClick={issue}>
                    <ScanLine size={17} aria-hidden="true" /> {busy ? 'Đang tạo QR…' : 'Tạo QR điểm danh'}
                </button>
            )}
            {error && <p className="v2-check-in-feedback is-error" role="alert">{error}</p>}
        </div>
    );
}


export function AttendanceQrInput({ activityId, onCode }) {
    const [scanning, setScanning] = useState(false),
        [busy, setBusy] = useState(false),
        [error, setError] = useState('');
    const video = useRef(null),
        generation = useRef(0),
        fileLock = useRef(false),
        fileUrl = useRef(null);
    useEffect(
        () => () => {
            generation.current++;
            if (fileUrl.current) URL.revokeObjectURL(fileUrl.current);
        },
        [activityId],
    );
    const receive = async (text, ticket) => {
        const link = checkInShareCode(text, shareOrigin);
        if (!link) throw new Error('Hãy quét mã điểm danh cá nhân của sinh viên.');
        if (link.activityId !== Number(activityId)) throw new Error('Mã QR thuộc hoạt động khác.');
        if (generation.current === ticket) {
            onCode(link.code);
            setError('');
        }
    };
    useEffect(() => {
        if (!scanning) return;
        let active = true,
            stream,
            controls,
            accepted = false;
        const stop = () => {
            controls?.stop();
            stream?.getTracks().forEach((track) => track.stop());
        };
        (async () => {
            const { BrowserQRCodeReader } = await import('@zxing/browser');
            if (!active) return;
            if (!navigator.mediaDevices?.getUserMedia) throw new Error('CAMERA_UNAVAILABLE');
            stream = await navigator.mediaDevices.getUserMedia({
                video: { facingMode: { ideal: 'environment' } },
                audio: false,
            });
            if (!active) {
                stop();
                return;
            }
            controls = await new BrowserQRCodeReader().decodeFromStream(stream, video.current, async (result) => {
                if (!active || !result || accepted) return;
                accepted = true;
                const ticket = generation.current;
                setBusy(true);
                setScanning(false);
                try {
                    await receive(result.getText(), ticket);
                } catch (issue) {
                    if (generation.current === ticket) setError(attendanceError(issue));
                } finally {
                    if (generation.current === ticket) setBusy(false);
                }
            });
            if (!active) stop();
        })().catch((issue) => {
            if (!active) return;
            setError(
                issue.name === 'NotAllowedError'
                    ? 'Chưa được cấp quyền camera. Bạn có thể chọn ảnh QR hoặc nhập mã xác thực.'
                    : 'Không mở được camera. Bạn có thể chọn ảnh QR hoặc nhập mã xác thực.',
            );
            setScanning(false);
        });
        return () => {
            active = false;
            stop();
        };
    }, [scanning, activityId]);
    const readFile = async (file) => {
        if (!file || fileLock.current) return;
        setScanning(false);
        setError('');
        if (!file.type.startsWith('image/') || file.size > 10 * 1024 * 1024) {
            setError('Chọn ảnh QR tối đa 10 MB.');
            return;
        }
        fileLock.current = true;
        setBusy(true);
        const ticket = generation.current,
            url = URL.createObjectURL(file);
        fileUrl.current = url;
        try {
            if (generation.current !== ticket) return;
            const text = await decodeAttendanceQrImage(url);
            if (generation.current !== ticket) return;
            await receive(text, ticket);
        } catch (issue) {
            if (generation.current === ticket)
                setError(
                    issue.name === 'NotFoundException'
                        ? 'Không tìm thấy QR trong ảnh. Chọn ảnh rõ hơn hoặc nhập mã.'
                        : attendanceError(issue),
                );
        } finally {
            URL.revokeObjectURL(url);
            if (fileUrl.current === url) fileUrl.current = null;
            if (generation.current === ticket) {
                fileLock.current = false;
                setBusy(false);
            }
        }
    };
    return (
        <div className="v2-attendance-scanner">
            <div className="v2-attendance-scanner-actions">
                <button
                    className="v2-button"
                    type="button"
                    disabled={busy}
                    onClick={() => {
                        setError('');
                        setScanning((value) => !value);
                    }}
                >
                    {scanning ? <X size={17} aria-hidden="true" /> : <Camera size={17} aria-hidden="true" />}
                    {scanning ? 'Dừng camera' : 'Quét mã QR bằng camera'}
                </button>
                <label>
                    Chọn ảnh QR
                    <input
                        type="file"
                        aria-label="Ảnh QR điểm danh"
                        accept="image/*"
                        disabled={busy || scanning}
                        onChange={(event) => {
                            const file = event.target.files?.[0];
                            event.target.value = '';
                            readFile(file);
                        }}
                    />
                </label>
            </div>
            {scanning && <video ref={video} autoPlay muted playsInline aria-label="Camera quét QR điểm danh" />}
            {busy && (
                <p className="v2-check-in-feedback" role="status">
                    Đang kiểm tra mã QR…
                </p>
            )}
            {error && (
                <p className="v2-check-in-feedback is-error" role="alert">
                    {error}
                </p>
            )}
        </div>
    );
}
