import { useCallback, useRef, useState } from 'react';
import { useAuth } from '../../../../context/AuthContext';
import { formatFinanceTransactionType, translateStatus } from '../../../../locales/vi';
import WorkspaceTabLayout from './WorkspaceTabLayout';
import useWorkspaceResource from './useWorkspaceResource';
import { useWorkspaceSemester } from '../WorkspaceSemesterContext';
import RawFundingBalance from '../../../../components/v2/activity-detail/RawFundingBalance';
import V2Modal from '../../../../components/v2/common/modal/V2Modal';
import { clubCapability, clubLeadership } from '../../../../services/club-capabilities';

const money = (amount) => new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(amount);
const PAGE_SIZE = 20;

function financeReadError(error, section) {
    if (error?.status === 401) return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
    if (error?.status === 403) return `Bạn chưa có quyền xem ${section}.`;
    if (error?.status >= 500) return `Dịch vụ tài chính tạm thời không phản hồi khi tải ${section}.`;
    return `Không tải được ${section}. Vui lòng kiểm tra kết nối và thử lại.`;
}

export default function FinanceTab({ workspace, readOnly }) {
    const clubId = workspace?.clubId;
    const { api, user, clubAccess } = useAuth();
    const access = clubAccess?.find((item) => String(item.clubId) === String(clubId));
    const canManage = !readOnly && clubLeadership(access);
    const canSubmitFinance = clubCapability(access, 'club.finance.draft.write') && clubCapability(access, 'club.finance.submit');
    const canSettle = !readOnly && (canManage || (access?.isTreasurer === true && (access.capabilities == null || canSubmitFinance && clubCapability(access, 'club.finance.read'))));
    const canDraft = !readOnly && (canSettle || canSubmitFinance);
    const [operation, setOperation] = useState(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const lock = useRef(false);
    const { semester } = useWorkspaceSemester();
    const scopeKey = `${clubId}:${semester?.id ?? ''}`;
    const [pagination, setPagination] = useState({ scopeKey, page: 1 });
    const page = pagination.scopeKey === scopeKey ? pagination.page : 1;
    const goToPage = (next) => setPagination({ scopeKey, page: next });
    const load = useCallback(async (id) => {
        const [proposals, transactions] = await Promise.allSettled([
            api.getBudgetProposals({ clubId: id, page, pageSize: PAGE_SIZE }),
            api.getFinanceTransactions(id),
        ]);
        return {
            proposals: proposals.status === 'fulfilled' ? proposals.value : null,
            transactions: transactions.status === 'fulfilled' ? transactions.value : null,
            errors: [
                proposals.status === 'rejected' && financeReadError(proposals.reason, 'đề xuất ngân sách'),
                transactions.status === 'rejected' && financeReadError(transactions.reason, 'giao dịch tài chính'),
            ].filter(Boolean),
        };
    }, [api, page, scopeKey]);
    const result = useWorkspaceResource(clubId, load, `${semester?.id || 'global'}:${page}`);
    const proposals = result.data?.proposals?.items || [];
    const transactions = Array.isArray(result.data?.transactions) ? result.data.transactions : [];
    const readErrors = result.status === 'error'
        ? [financeReadError(result.error, 'dữ liệu tài chính')]
        : [...new Set(result.data?.errors || [])];
    const open = (mode, proposal = null) => { setError(''); setOperation({ mode, proposal }); };
    const submit = async (event) => {
        event.preventDefault();
        if (lock.current || readOnly) return;
        const values = Object.fromEntries(new FormData(event.currentTarget));
        const { mode, proposal } = operation;
        lock.current = true;
        setBusy(true);
        setError('');
        try {
            if (mode === 'create') {
                await api.createBudgetProposal({ clubId, clubName: workspace.name, title: values.title.trim(), description: values.description.trim(), requestedAmount: Number(values.amount), activityId: values.activityId ? Number(values.activityId) : null });
            } else if (mode === 'settlement') {
                if (!/^https:\/\//i.test(values.receiptUrl)) throw new Error('Liên kết minh chứng phải dùng HTTPS.');
                await api.createSettlement(proposal.id, { totalSpent: Number(values.amount), receiptUrl: values.receiptUrl.trim() });
            } else if (mode === 'approve') await api.managerApproveBudget(proposal.id, values.note.trim());
            else await api.managerRejectBudget(proposal.id, values.note.trim());
            setNotice('Đã lưu hồ sơ tài chính.');
            setOperation(null);
            result.retry();
        } catch (issue) {
            setError(issue.message);
        } finally {
            lock.current = false;
            setBusy(false);
        }
    };
    return (
        <WorkspaceTabLayout title="Tài chính" description="Đề xuất, quyết toán và giao dịch VND của CLB." records={proposals} action={canDraft && <button type="button" className="v2-button v2-button--primary" onClick={() => open('create')}>Tạo đề xuất ngân sách</button>}>
            {() => (
                <>
                    <RawFundingBalance api={api} clubId={clubId} semesterId={semester?.code || semester?.reportPeriod || semester?.id} />
                    {notice && <p role="status">{notice}</p>}
                    {result.status === 'loading' && <p className="v2-workspace-data-note" role="status">Đang tải dữ liệu tài chính…</p>}
                    {readErrors.length > 0 && (
                        <div className="v2-workspace-data-note" role="alert">
                            {readErrors.map((message) => <p key={message}>{message}</p>)}
                            <button type="button" onClick={result.retry}>Thử lại</button>
                        </div>
                    )}
                    {result.data?.proposals && (
                        <section className="v2-preview-operation">
                            <header><span>ĐỀ XUẤT NGÂN SÁCH</span><span>TRẠNG THÁI</span><span>SỐ TIỀN</span></header>
                            {proposals.map((proposal) => (
                                <div key={proposal.id}>
                                <article>
                                    <div><strong>{proposal.title}</strong><small>{proposal.description}</small></div>
                                    <span>{translateStatus(proposal.status)}</span>
                                    <em>{money(proposal.approvedAmount ?? proposal.requestedAmount)}</em>
                                </article>
                                <div className="v2-staffing-toolbar">
                                    {canManage && !proposal.sourceReportId && proposal.status === 'Submitted' && String(proposal.proposedByUserId) !== String(user?.id) && <>
                                        <button type="button" className="v2-button" onClick={() => open('approve', proposal)}>Duyệt cấp CLB</button>
                                        <button type="button" className="v2-button" onClick={() => open('reject', proposal)}>Từ chối</button>
                                    </>}
                                    {canSettle && proposal.status === 'Approved' && !proposal.settlements?.some((item) => ['Submitted', 'Approved'].includes(item.status)) && <button type="button" className="v2-button" onClick={() => open('settlement', proposal)}>Gửi quyết toán</button>}
                                </div>
                                {!!proposal.settlements?.length && <ul>{proposal.settlements.map((item) => <li key={item.id}>{money(item.totalSpent)} · {translateStatus(item.status)}{item.reviewNote && ` · ${item.reviewNote}`}</li>)}</ul>}
                                </div>
                            ))}
                            {proposals.length === 0 && <p className="v2-workspace-data-note">Chưa có đề xuất ngân sách.</p>}
                        </section>
                    )}
                    {operation && <V2Modal title={operation.mode === 'create' ? 'Đề xuất ngân sách' : operation.mode === 'settlement' ? 'Gửi quyết toán' : 'Xác nhận xét duyệt ngân sách'} onClose={() => !busy && setOperation(null)}>
                        <form className="v2-activity-edit-form" onSubmit={submit}>
                            {operation.proposal && <p>{operation.proposal.title}</p>}
                            {operation.mode === 'create' && <>
                                <label>Tên đề xuất<input name="title" maxLength={200} required /></label>
                                <label>Nội dung chi<textarea name="description" maxLength={1000} required /></label>
                                <label>Mã hoạt động (nếu có)<input name="activityId" type="number" min="1" /></label>
                            </>}
                            {['create', 'settlement'].includes(operation.mode) && <label>Số tiền (VND)<input name="amount" type="number" min="1" max={operation.proposal?.approvedAmount ?? 1000000000} step="1" required /></label>}
                            {operation.mode === 'settlement' && <label>Liên kết chứng từ<input name="receiptUrl" type="url" maxLength={500} required /></label>}
                            {['approve', 'reject'].includes(operation.mode) && <label>Nhận xét<textarea name="note" maxLength={1000} required /></label>}
                            {error && <p role="alert">{error}</p>}
                            <footer><button type="button" className="v2-button" disabled={busy} onClick={() => setOperation(null)}>Hủy</button><button className="v2-button v2-button--primary" disabled={busy}>{busy ? 'Đang lưu…' : 'Xác nhận'}</button></footer>
                        </form>
                    </V2Modal>}
                    {(page > 1 || result.data?.proposals?.total > PAGE_SIZE) && (
                        <nav className="personal-experience-actions" aria-label="Trang đề xuất ngân sách">
                            <button type="button" className="v2-button" disabled={page === 1 || busy}
                                onClick={() => goToPage(page - 1)}>Trang trước</button>
                            <span>Trang {page}</span>
                            <button type="button" className="v2-button"
                                disabled={busy || page * PAGE_SIZE >= (result.data?.proposals?.total || 0)}
                                onClick={() => goToPage(page + 1)}>Trang sau</button>
                        </nav>
                    )}
                    {result.data?.transactions && (
                        <section className="v2-preview-operation v2-workspace-finance-transactions">
                            <header><span>GIAO DỊCH GẦN ĐÂY</span><span>LOẠI</span><span>GIÁ TRỊ</span></header>
                            {transactions.map((transaction) => (
                                <article key={transaction.id}>
                                    <div><strong>{transaction.description}</strong><small>{new Date(transaction.transactionDateUtc).toLocaleDateString('vi-VN')}</small></div>
                                    <span>{formatFinanceTransactionType(transaction.type)}</span>
                                    <em>{money(transaction.amount)}</em>
                                </article>
                            ))}
                            {transactions.length === 0 && <p className="v2-workspace-data-note">Chưa có giao dịch.</p>}
                        </section>
                    )}
                </>
            )}
        </WorkspaceTabLayout>
    );
}
