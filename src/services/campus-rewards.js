export async function loadCampusRewards(api, manage, campusCode) {
    const rows = [];
    for (let page = 1; page <= 1000; page++) {
        const query = new URLSearchParams({
            page: String(page),
            pageSize: '100',
            ...(manage ? { manage: 'true' } : {}),
            ...(campusCode ? { campusCode } : {}),
        });
        const value = await api.request(`/api/campus-rewards?${query}`);
        if (
            !Array.isArray(value?.items) ||
            value.page !== page ||
            !Number.isInteger(value.totalPages) ||
            value.items.some(
                (x) => !x.id || !x.label || !Array.isArray(x.grants) || x.canClaim !== false || x.autoAward !== true,
            )
        )
            throw new Error('Danh mục quà chưa có dữ liệu hợp lệ.');
        rows.push(...value.items);
        if (page >= value.totalPages) return rows;
    }
    throw new Error('Danh mục quà vượt giới hạn tải.');
}
