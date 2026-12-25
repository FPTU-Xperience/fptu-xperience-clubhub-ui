import { useRef, useState } from 'react';
import { clubDeclarationAction, clubDeclarationStageLabel } from './club-declarations-data.js';

export default function ClubDeclarationActions({ api, clubId, record, permissions, onChanged }) {
    const [reason, setReason] = useState(''),
        [busy, setBusy] = useState(false),
        [error, setError] = useState('');
    const lock = useRef(false),
        key = useRef({});
    const reviewConnected = typeof api.reviewClubStudentDeclaration === 'function';
    const submitConnected = typeof api.submitClubStudentDeclarationToStudentAffairs === 'function';
    const action = permissions.process ? clubDeclarationAction(record) : null;
    const canReview = action === 'REVIEW' && reviewConnected;
    const canSubmit = action === 'FORWARD' && submitConnected;
    const act = async (decision) => {
        if (
            lock.current ||
            !record.version ||
            reason.trim().length < 5 ||
            (decision === 'SUBMIT' ? !canSubmit : !canReview)
        )
            return;
        lock.current = true;
        setBusy(true);
        setError('');
        try {
            const body = { expectedVersion: record.version, reason: reason.trim() };
            const signature = JSON.stringify([clubId, record.id, decision, body]);
            if (key.current.signature !== signature) key.current = { signature, value: crypto.randomUUID() };
            const result =
                decision === 'SUBMIT'
                    ? await api.submitClubStudentDeclarationToStudentAffairs(clubId, record.id, body, key.current.value)
                    : await api.reviewClubStudentDeclaration(
                          clubId,
                          record.id,
                          { ...body, decision },
                          key.current.value,
                      );
            const saved = result?.contribution || result;
            if (
                String(saved?.id) !== String(record.id) ||
                String(saved.clubId) !== String(clubId) ||
                !saved.version ||
                saved.version === record.version ||
                (decision === 'SUBMIT'
                    ? saved.ctsvSubmissionStatus !== 'SUBMITTED'
                    : saved.clubReviewStatus !== (decision === 'ENDORSE' ? 'APPROVED' : 'CHANGES_REQUESTED'))
            )
                throw new Error('Chưa xác nhận được hồ sơ đã cập nhật. Hãy tải lại hồ sơ và kiểm tra trạng thái trước khi thử lại.');
            setReason('');
            onChanged();
        } catch (issue) {
            setError(issue.message);
        } finally {
            lock.current = false;
            setBusy(false);
        }
    };
    return (
        <section className="club-declaration-review">
            <h3>Xử lý tại CLB</h3>
            {!canReview && !canSubmit ? (
                <p role="status">
                    {action ? 'Chưa kết nối được thao tác xử lý hồ sơ.' : `${clubDeclarationStageLabel(record)}. Tài khoản hiện tại chỉ có thể xem hồ sơ ở bước này.`}
                </p>
            ) : (
                <>
                    <p>{canReview ? 'Kiểm tra minh chứng và nhập nhận xét trước khi thông qua hoặc yêu cầu bổ sung.' : 'CLB đã thông qua. Nhập lý do chuyển để CTSV xét duyệt cuối cùng.'}</p>
                    <label>
                        Nhận xét / lý do
                        <textarea
                            rows={3}
                            minLength={5}
                            maxLength={1000}
                            value={reason}
                            disabled={busy}
                            onChange={(e) => {
                                setReason(e.target.value);
                            }}
                            placeholder="Nội dung đã kiểm tra hoặc minh chứng cần bổ sung"
                        />
                    </label>
                    <div className="club-student-declaration-actions">
                        {canReview && (
                            <>
                                <button
                                    type="button"
                                    className="v2-button v2-button--primary"
                                    disabled={busy || reason.trim().length < 5}
                                    onClick={() => act('ENDORSE')}
                                >
                                    Duyệt tại CLB
                                </button>
                                <button
                                    type="button"
                                    className="v2-button"
                                    disabled={busy || reason.trim().length < 5}
                                    onClick={() => act('REQUEST_CHANGES')}
                                >
                                    Yêu cầu bổ sung
                                </button>
                            </>
                        )}
                        {canSubmit && (
                            <button
                                type="button"
                                className="v2-button v2-button--primary"
                                disabled={busy || reason.trim().length < 5}
                                onClick={() => act('SUBMIT')}
                            >
                                Chuyển lên CTSV
                            </button>
                        )}
                    </div>
                </>
            )}
            {error && <p role="alert">{error}</p>}
        </section>
    );
}
