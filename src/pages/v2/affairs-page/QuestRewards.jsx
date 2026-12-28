import { Gift } from 'lucide-react';
import MissionRewardPreview from '../../../components/v2/common/MissionRewardPreview';

export default function QuestRewards({ state, questId, showStudentStatus = true }) {
    const rewards = state.data?.get(String(questId).toLowerCase()) ?? [];
    return (
        <section className="campus-quest-rewards" aria-label="Phần thưởng nhiệm vụ">
            <h3><Gift size={17} aria-hidden="true" /> Phần thưởng</h3>
            {!state.data ? (
                <p>{state.failed ? 'Chưa tải được phần thưởng.' : 'Đang tải phần thưởng…'}</p>
            ) : rewards.length ? (
                <ul>
                    {rewards.map((reward) => (
                        <li key={reward.id}>
                            <strong>{reward.label}</strong>
                            <MissionRewardPreview reward={reward} />
                            {showStudentStatus && reward.owned && <small>Đã nhận</small>}
                            {showStudentStatus && !reward.owned && reward.remaining != null && reward.remaining <= 0 && (
                                <small>Đã hết suất</small>
                            )}
                        </li>
                    ))}
                </ul>
            ) : <p>Chưa có phần thưởng được công bố.</p>}
        </section>
    );
}
