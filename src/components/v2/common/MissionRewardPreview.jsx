import { ServerGiftPreview } from '../../../pages/v2/club-workspace-page/tabs/GiftCatalogView';
import './MissionRewardPreview.scss';

export default function MissionRewardPreview({ reward }) {
    if (!reward.grants?.length) return null;
    return (
        <div className="mission-reward-preview" role="img" aria-label={`Xem trước phần thưởng ${reward.label}`}>
            <ServerGiftPreview reward={reward} />
        </div>
    );
}
