import { useWorkspaceSemester } from '../WorkspaceSemesterContext';
import ActivitiesTab from './ActivitiesTab';
import ClubPageTab from './ClubPageTab';
import PointFundTab from './PointFundTab';
import GiftsTab from './GiftsTab';
import MembersTab from './MembersTab';
import PointsTab from './PointsTab';
import QuestsTab from './QuestsTab';
import ReportsTab from './ReportsTab';
import StudentDeclarationsTab from './student-declarations/StudentDeclarationsTab';

const views = {
    'Hoạt động': ActivitiesTab,
    'Phân công và tuyển nhân sự': QuestsTab,
    'Thành viên': MembersTab,
    'Điểm & thành tích': PointsTab,
    'Kho quà': GiftsTab,
    'Báo cáo': ReportsTab,
    'Trải nghiệm tự khai': StudentDeclarationsTab,
    'Quỹ điểm': PointFundTab,
    'Trang CLB': ClubPageTab,
};

export default function WorkspaceTabView({ label, manager, dashboard, workspace, readOnly = false }) {
    const { semester } = useWorkspaceSemester();
    const View = views[label];
    if (readOnly && label === 'Trang CLB') return null;
    return View ? (
        <View
            manager={manager && !readOnly}
            readOnly={readOnly}
            dashboard={dashboard}
            workspace={{ ...workspace, semester }}
        />
    ) : null;
}
