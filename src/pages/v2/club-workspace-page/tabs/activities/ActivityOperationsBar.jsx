import { useState } from 'react';
import ActivityPostponement from '../../../../../components/v2/activity-detail/ActivityPostponement';
import ActivityPublicationControl from './ActivityPublicationControl';
import ActivityVisibilityControl from './ActivityVisibilityControl';
import './ActivityOperationsBar.scss';

export default function ActivityOperationsBar({ api, activity, manager, access, busy, visibilityDisabled, hasUnsavedContent, onChanged }) {
    const [expanded, setExpanded] = useState(null);
    const toggle = (item) => setExpanded((current) => current === item ? null : item);
    return (
        <section className="v2-activity-operations" aria-label="Quản lý hoạt động">
            <div className={`v2-activity-operations-grid${manager ? ' is-manager' : ''}`}>
                {manager && <>
                    <ActivityVisibilityControl api={api} activity={activity} disabled={busy || visibilityDisabled}
                        onSaved={onChanged} />
                    <ActivityPostponement key={`postpone-${activity.id}-${activity.version}`} api={api}
                        activityId={activity.id} onChanged={onChanged}
                        expanded={expanded === 'postponement'} onToggle={() => toggle('postponement')} />
                </>}
                <ActivityPublicationControl api={api} activity={activity} access={access} busy={busy}
                    hasUnsavedContent={hasUnsavedContent} onSaved={onChanged}
                    expanded={expanded === 'publication'} onToggle={() => toggle('publication')} />
            </div>
        </section>
    );
}
