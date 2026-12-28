import { Sparkles } from 'lucide-react';
import ProfileHeader from './ProfileHeader';

function TopicList({ title, values, icon: Icon }) {
    if (!values?.length) return null;

    return (
        <section className="v2-profile-panel v2-profile-sidebar-panel">
            <h2>{Icon && <Icon size={17} aria-hidden="true" />}{title}</h2>
            <ul className="v2-profile-tags">
                {values.map((value) => <li key={value}>{value}</li>)}
            </ul>
        </section>
    );
}

export default function PublicProfileView({ profile, academic, images, appearance, actions, notice, footer }) {
    const hasTopics = Boolean(profile.interests?.length || profile.skills?.length);
    return (
        <div className="v2-public-content v2-personal-page v2-profile-page">
            <ProfileHeader profile={profile} academic={academic} images={images} appearance={appearance} actions={actions} />
            {notice}
            <div className={hasTopics ? 'v2-profile-columns' : undefined}>
                {hasTopics && (
                    <aside>
                        <TopicList title="Sở thích" values={profile.interests} icon={Sparkles} />
                        <TopicList title="Kỹ năng & thế mạnh" values={profile.skills} />
                    </aside>
                )}
                <div className="v2-profile-main">
                    <section className="v2-profile-panel">
                        <h2>Giới thiệu</h2>
                        <p>{profile.about || 'Chưa thêm giới thiệu.'}</p>
                    </section>
                </div>
            </div>
            {footer}
        </div>
    );
}
