export default function ProfilePersonalInfo({ profile = {}, accountName }) {
  const interests = Array.isArray(profile.interests) && profile.interests.length
    ? profile.interests
    : ["Chưa cập nhật"];
  const skills = Array.isArray(profile.skills) && profile.skills.length ? profile.skills : ["Chưa cập nhật"];

  return (
    <section
      className="v2-profile-panel v2-profile-personal-info"
      data-testid="profile-personal-info"
    >
      <h2>Thông tin cá nhân</h2>
      <p className="v2-profile-note">Câu chuyện phía sau những trải nghiệm.</p>
      <div className="v2-profile-personal-info-grid">
        <div className="v2-profile-personal-account">
          <h3>Tên tài khoản từ hệ thống</h3>
          <p>{accountName || "Chưa cập nhật"}</p>
        </div>
        <div className="v2-profile-personal-about">
          <h3>Giới thiệu</h3>
          <p>{profile.about || "Chưa thêm giới thiệu"}</p>
        </div>
        <div className="v2-profile-personal-interests">
          <h3>Sở thích</h3>
          <ul className="v2-profile-tags">
            {interests.map((item, index) => (
              <li key={`${index}-${item}`}>{item}</li>
            ))}
          </ul>
        </div>
        <div className="v2-profile-personal-skills">
          <h3>Kỹ năng & thế mạnh</h3>
          <ul className="v2-profile-tags">
            {skills.map((item, index) => (
              <li key={`${index}-${item}`}>{item}</li>
            ))}
          </ul>
        </div>
      </div>
      <p className="v2-profile-note">
        Giới thiệu, sở thích và kỹ năng do bạn tự cập nhật.
      </p>
    </section>
  );
}
