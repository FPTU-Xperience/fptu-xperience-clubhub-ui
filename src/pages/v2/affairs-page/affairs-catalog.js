import { questPages } from '../../../services/student-quests.js';

export function loadAffairsCatalog(api, section, campusCode) {
    const campus = campusCode && campusCode !== 'GLOBAL' ? `&campusCode=${encodeURIComponent(campusCode)}` : '';
    return questPages(api, section === 'activities' ? '/api/activities/campus' : `/api/v1/quests?recommended=false${campus}`);
}

export function filterAffairsCatalog(rows, { semester = '', status = '', search = '' }) {
    const term = search.trim().toLocaleLowerCase('vi');
    return rows.filter(
        (row) =>
            (!semester || (row.semesterId || row.semesterCode) === semester) &&
            (!status || (row.publicationStatus || row.status) === status) &&
            (!term || `${row.title} ${row.description || ''} ${row.id}`.toLocaleLowerCase('vi').includes(term)),
    );
}
