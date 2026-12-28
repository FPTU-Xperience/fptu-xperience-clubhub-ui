import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { loadActivityCampusRewards } from '../../../services/campus-rewards.js';
import { ServerGiftPreview } from '../../../pages/v2/club-workspace-page/tabs/GiftCatalogView';
import PageState from '../PageState';
import ClubRewardPlacements from '../common/ClubRewardPlacements';
import '../../../pages/v2/affairs-page/CampusRewardCatalog.css';

function rankText(from, to) {
    return from === to ? `Đạt hạng ${from}` : `Đạt hạng ${from}–${to}`;
}

function conditionLabel(reward) {
    if (reward.condition === 'CONTEST_RANK') return rankText(reward.fromRank, reward.toRank);
    if (reward.condition === 'QUEST_COMPLETED') return `Hoàn thành nhiệm vụ ${reward.questTitle}`;
    if (reward.condition === 'TAGGED_ATTENDANCE') return `Điểm danh đã xác minh · #${reward.activityTag}`;
    return 'Điểm danh tại hoạt động đã được xác minh';
}

export default function ActivityRewards({ api, activity, contest, clubCode }) {
    const [result, setResult] = useState(null);
    const [revision, setRevision] = useState(0);
    const retry = () => setRevision((value) => value + 1);
    const { id, semesterId, clubId, discoveryTags, organizerCampusCode, publicationStatus, status } = activity;
    useEffect(() => {
        let active = true;
        setResult(null);
        loadActivityCampusRewards(api, id, semesterId, { clubId, discoveryTags, organizerCampusCode, publicationStatus, status }).then(
            (value) => { if (active) setResult(value); },
            (error) => { if (active) setResult({ error: error.message }); },
        );
        return () => { active = false; };
    }, [api, id, semesterId, clubId, discoveryTags, organizerCampusCode, publicationStatus, status, revision]);
    const rewards = (result?.rewards || []).filter((reward) => reward.condition !== 'CONTEST_RANK' || contest.data?.enabled !== false);
    const clubPrizes = clubId && contest.data?.enabled ? contest.data.prizes : [];
    return (
        <div className="club-reward-activity-stack">
        <section className="v2-activity-profile-panel campus-reward-catalog" aria-label="Phần thưởng của hoạt động">
            <h2>Phần thưởng của hoạt động</h2>
            {(rewards.length > 0 || clubPrizes.length > 0) && <p>Hệ thống tự trao quà khi điều kiện được xác minh và còn suất.</p>}
            {!result && <p role="status">Đang tải phần thưởng…</p>}
            {result?.error && <PageState status="error" title="Chưa tải được phần thưởng" description={result.error} onRetry={retry} />}
            {result?.questUnavailable && <p role="status">Chưa tải được phần thưởng nhiệm vụ. <button className="v2-button" type="button" onClick={retry}>Thử lại</button></p>}
            {result?.tagUnavailable && <p role="status">Chưa tải được quà theo tag. <button className="v2-button" type="button" onClick={retry}>Thử lại</button></p>}
            {contest.error && <p role="status">Chưa tải được cấu hình thứ hạng. <button className="v2-button" type="button" onClick={contest.retry}>Thử lại</button></p>}
            {result && !result.error && !result.questUnavailable && !result.tagUnavailable && contest.data && !rewards.length && !clubPrizes.length &&
                <p>Chưa có phần thưởng từ trường hoặc giải thưởng cuộc thi.</p>}
            <div className="campus-reward-cards">
                {rewards.map((reward) => (
                    <article key={reward.id} className="campus-reward-card">
                        <div className="campus-reward-art"><ServerGiftPreview reward={reward} /></div>
                        <div className="campus-reward-card-body">
                            <h3>{reward.label}</h3>
                            {reward.description && <p>{reward.description}</p>}
                            <div className="campus-reward-rule"><strong>{conditionLabel(reward)}</strong></div>
                            {reward.owned ? <p>Đã nhận</p> : reward.remaining != null &&
                                <p>{reward.remaining > 0 ? `Còn ${reward.remaining} suất` : 'Đã hết số lượng'}</p>}
                            {reward.questId && <Link to={`/quests?quest=${encodeURIComponent(reward.questId)}`}>Xem nhiệm vụ</Link>}
                        </div>
                    </article>
                ))}
                {clubPrizes.map((prize) => (
                    <article key={`${prize.rewardId}:${prize.fromRank}:${prize.toRank}`} className="campus-reward-card">
                        <div className="campus-reward-card-body">
                            <h3>{prize.label || 'Quà cuộc thi của CLB'}</h3>
                            <div className="campus-reward-rule"><strong>{rankText(prize.fromRank, prize.toRank)}</strong></div>
                            <p>Trao sau khi chốt kết quả cuộc thi.</p>
                        </div>
                    </article>
                ))}
            </div>
        </section>
        {Number(clubId) > 0 && <div className="v2-activity-profile-panel">
            <ClubRewardPlacements api={api} clubId={clubId} clubCode={clubCode} activityId={id} />
        </div>}
        </div>
    );
}
