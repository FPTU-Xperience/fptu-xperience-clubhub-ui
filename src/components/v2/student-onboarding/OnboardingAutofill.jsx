import { Mail } from 'lucide-react';
import { campusLabel } from '../../../pages/v2/profile-options';

export default function OnboardingAutofill({ email, draft, academic }) {
    return (
        <section className="v2-onboarding-autofill">
            <div className="v2-onboarding-email"><Mail size={20} aria-hidden="true" /><div>
                <small>Email đăng nhập</small><strong>{email || 'Chưa có email'}</strong>
            </div></div>
            <div className="v2-onboarding-fields">
                <label className="v2-access-field" htmlFor="onboarding-student-code"><span>Mã sinh viên</span><input id="onboarding-student-code" name="studentCode" value={draft.studentCode || 'Chưa có dữ liệu'} readOnly /></label>
                <label className="v2-access-field" htmlFor="onboarding-campus"><span>Campus</span><input id="onboarding-campus" name="campus" value={campusLabel(draft.campus) || draft.campus || 'Chưa có dữ liệu'} readOnly /></label>
                <label className="v2-access-field" htmlFor="onboarding-semester"><span>Học kỳ hiện hành</span><input id="onboarding-semester" name="semesterId" value={academic?.semesterId || 'Chưa xác định được học kỳ'} readOnly /></label>
                <label className="v2-access-field" htmlFor="onboarding-year"><span>Khóa học</span><input id="onboarding-year" name="academicYear" value={draft.year || 'Chưa có dữ liệu'} readOnly /></label>
            </div>
        </section>
    );
}
