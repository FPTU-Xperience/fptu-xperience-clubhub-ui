import test from 'node:test';
import assert from 'node:assert/strict';
import {
    ACTION_ROLES,
    ACTIVITY_SCALES,
    actionEstimate,
    changePlannedAttendees,
    changeContestAttendance,
    applicationEstimate,
    applicationPayload,
    applicationPermission,
    newApplication,
    newActivityPlan,
    prepareActivityPlan,
    isAutomaticActivityPlan,
    newAction,
    newFixedApplication,
    readApplicationObjectives,
    hasActionPeopleLimit,
    staffingRange,
    upgradeActivityDraft,
    validateApplication,
    applicationValidationIssue,
} from './activity-application/activity-application-data.js';
import { applicationDraftKey, readApplicationDraft, writeApplicationDraft } from './activity-application/application-local-draft.js';

test('contest mode sends a stable participant action and no venue when attendance is off', () => {
    const draft = { ...newFixedApplication(7, 'FA26'), location: 'Phòng S201', venueIds: [12], isContest: true };
    const offline = changeContestAttendance(draft, true);
    assert.equal(applicationPayload(offline).contestRequiresAttendance, true);
    assert.deepEqual(applicationPayload(offline).venueIds, [12]);
    const online = applicationPayload(changeContestAttendance(offline, false));
    assert.equal(online.contestRequiresAttendance, false);
    assert.equal(online.location, 'Trực tuyến');
    assert.equal(online.venueIds, undefined);
    assert.equal(online.actions[0].clientId, draft.actions[0].clientId);
    assert.equal(online.actions[0].verificationMethod, 'WORK_REVIEW');
    const ordinary = applicationPayload({ ...offline, isContest: false });
    assert.equal(ordinary.contestRequiresAttendance, undefined);
    assert.equal(ordinary.actions[0].verificationMethod, 'ATTENDANCE');
});

test('new automatic funded plan uses official effort tier, shared scale and derived caps', () => {
    const fresh = newActivityPlan(7, 'FA26');
    fresh.activityType = 'Academic';
    fresh.scale = 'Campus';
    fresh.policyVersion = 'aaaaaaaa-1111-2222-3333-444444444444';
    fresh.fundingAttributes.tier = 'T2';
    fresh.actions[0].expectedPeople = 50;
    fresh.actions[1].expectedPeople = 5;
    fresh.actions[2].expectedPeople = 1;
    const prepared = prepareActivityPlan(fresh);
    // 50 × 25 × 1.3 + 5 × 25 × 3 × 1.3 + 1 × 25 × 4 × 1.3
    assert.equal(prepared.rawBudget, 2242.5);
    assert.deepEqual(prepared.actions.map(action => action.basePoints), [25, 25, 25]);
    assert.deepEqual(prepared.actions.map(action => action.maxAwardCount), [50, 5, 1]);
    assert.deepEqual(prepared.fundingAttributes.pillarWeights, [{ pillar: 'Academic', weight: 1 }]);
    assert.equal(isAutomaticActivityPlan(prepared), true);
    assert.equal(isAutomaticActivityPlan({ ...prepared, rawBudget: 3000 }), false);
    assert.equal(applicationPayload({ ...prepared, startTime: '2026-11-01T09:00', endTime: '2026-11-01T12:00' }).rawBudget, 2242.5);
    assert.equal('rawBudget' in applicationPayload({ ...prepared, fundingEnabled: false, startTime: '2026-11-01T09:00', endTime: '2026-11-01T12:00' }), false);
});

test('partial drafts accept missing schedule and approval confirmation, but submission does not', () => {
    const data = prepareActivityPlan({ ...newActivityPlan(7, 'FA26'), activityType: 'Academic', fundingEnabled: false });
    assert.equal(applicationValidationIssue(data, 3, Date.now(), false, undefined, undefined, true), null);
    assert.equal(applicationValidationIssue(data, 3, Date.now(), true).stage, 0);
    const body = applicationPayload(data);
    assert.equal(body.startTimeUtc, null);
    assert.equal(body.endTimeUtc, null);
    assert.equal(body.independentActionsConfirmed, false);
    assert.equal('rawBudget' in body, false);
    assert.equal(isAutomaticActivityPlan(data), true);
});

test('step navigation validates only preceding steps and submit finds the owning step', () => {
    const data = draft();
    data.independentActionsConfirmed = false;
    assert.equal(applicationValidationIssue(data, 0, now), null);
    assert.equal(applicationValidationIssue(data, 1, now).stage, 1);
    data.title = '';
    assert.deepEqual(applicationValidationIssue(data, 3, now), {
        message: 'Vui lòng nhập tên hoạt động.',
        stage: 0,
        field: 'title',
    });
    data.title = 'Workshop';
    data.independentActionsConfirmed = true;
    data.recruitment.enabled = true;
    assert.equal(applicationValidationIssue(data, 1, now), null);
    assert.equal(applicationValidationIssue(data, 3, now).stage, 2);
});

const now = Date.parse('2026-10-16T00:00:00Z');
const draft = () => ({
    ...newApplication(7, 'FA26'),
    title: 'Workshop',
    activityType: 'Academic',
    description: 'Nội dung',
    objective: 'Mục tiêu',
    location: 'FPT',
    startTime: '2026-11-01T09:00',
    endTime: '2026-11-01T12:00',
    independentActionsConfirmed: true,
});

test('fixed plan keeps zero XP for check-in and still budgets the host', () => {
    const data = { ...draft(), ...newFixedApplication(7, 'FA26'), title: 'Contest', description: 'Practice',
        activityType: 'Academic', location: 'FPT', startTime: '2026-11-01T09:00', endTime: '2026-11-01T12:00',
        objectives: ['Build'], isContest: true, contestRequiresAttendance: true };
    data.actions[0].basePoints = '0';
    assert.equal(applicationValidationIssue(data, 1, now), null);
    assert.equal(validateApplication(data, now, 1), '');
    assert.equal(applicationEstimate(data).rawXp, 75);
    assert.equal(applicationPayload(data).actions[0].basePoints, 0);

    data.actions[0].basePoints = '';
    assert.equal(applicationValidationIssue(data, 1, now).field, 'action-xp-0');
    data.actions[0].basePoints = 0;
    data.actions[1].basePoints = 0;
    assert.equal(applicationValidationIssue(data, 1, now).field, 'action-xp-1');
});

test('fixed plans use direct XP, derived caps, and optional staff assignment', () => {
    const defaults = newFixedApplication(7, 'FA26');
    const data = { ...draft(), ...defaults, title: 'Workshop', description: 'Practice', location: 'FPT',
        activityType: 'Academic', startTime: '2026-11-01T09:00', endTime: '2026-11-01T12:00', objectives: ['Build'] };
    const host = { userId: 10, assignmentKind: 'HOST', actionClientId: data.actions[1].clientId };
    data.staffing = [host];
    assert.equal(applicationValidationIssue(data, 2, now, true, [host]), null);
    data.actions.push(newAction({ name: 'Staff', contributionRole: 'Organizer' }));
    data.actions = changePlannedAttendees(data.actions, 100, 1000);
    assert.deepEqual(data.actions.map((action) => Number(action.expectedPeople)), [1000, 5, 10]);
    assert.deepEqual(staffingRange(1000, 'Organizer'), { suggested: 10, min: 5, max: 15 });
    assert.deepEqual(staffingRange(1000, 'Leader'), { suggested: 5, min: 3, max: 7 });
    assert.deepEqual(applicationEstimate(data).actions.map((row) => row.rawXp), [50000, 375, 500]);
    assert.deepEqual(applicationPayload(data).actions.map((row) => [row.maxAwardCount, row.maxAwardsPerPerson]), [[1000, 1], [5, 1], [10, 1]]);
    assert.equal('policyVersion' in applicationPayload(data), false);
    data.includeStaff = true;
    assert.equal(applicationValidationIssue(data, 2, now, true, [host]).field, 'staffing-STAFF');
});

test('an editable standard draft keeps existing references and objectives in the simpler plan', () => {
    const previous = draft();
    previous.staffing = [{ userId: 10, assignmentKind: 'HOST', actionClientId: previous.actions[2].clientId }];
    const upgraded = upgradeActivityDraft(previous);
    assert.equal(upgraded.fixedActionXp, true);
    assert.deepEqual(upgraded.objectives, [{ title: '', description: previous.objective }]);
    assert.equal(upgraded.staffing[0].actionClientId, previous.actions[2].clientId);
    assert.equal(applicationPayload(upgraded).actions.find((action) => action.clientId === previous.actions[2].clientId).maxAwardsPerPerson, 1);
    assert.equal(previous.fixedActionXp, undefined);
});

test('custom action limits survive attendance changes and draft round-trips', () => {
    const data = newFixedApplication(7, 'FA26');
    data.actions.push(
        newAction({ contributionRole: 'Contributor', expectedPeople: 100, hasPeopleLimit: true }),
        newAction({ contributionRole: 'Contributor', expectedPeople: 40 }),
        newAction({ contributionRole: 'Contributor', expectedPeople: 100 }),
    );
    const saved = applicationPayload(data);
    assert.equal(saved.actions[2].hasPeopleLimit, true);
    assert.equal(saved.actions[3].hasPeopleLimit, true);
    assert.equal(saved.actions[4].hasPeopleLimit, undefined);
    const restored = changePlannedAttendees(saved.actions, 100, 200);
    assert.deepEqual(restored.map(({ expectedPeople }) => expectedPeople), [200, 1, 100, 40, 200]);
    assert.equal(hasActionPeopleLimit(restored[2], 100), true);
    assert.equal(applicationPayload({ ...data, actions: restored }).actions[3].maxAwardCount, 40);
    assert.equal(applicationEstimate({ ...data, actions: restored }).actions[3].rawXp, 2000);
});

test('custom objective titles and descriptions round-trip while old objective text stays editable', () => {
    const data = {
        ...draft(),
        fixedActionXp: true,
        objectives: [{ title: '  Prototyping  ', description: 'Build a prototype.\nTest it with members.' }, 'Present the result'],
    };
    const saved = applicationPayload(data);
    assert.deepEqual(saved.objectives, ['Prototyping · Build a prototype.\nTest it with members.', 'Present the result']);
    assert.deepEqual(readApplicationObjectives(saved), [
        { title: 'Prototyping', description: 'Build a prototype.\nTest it with members.' },
        { title: '', description: 'Present the result' },
    ]);
    assert.deepEqual(readApplicationObjectives({ objectives: ['Present the result'] }), [
        { title: '', description: 'Present the result' },
    ]);
});

test('pinned locations keep a readable name while coordinates stay available for attendance', () => {
    const mapPoint = { latitude: 10.841438, longitude: 106.809944 };
    const data = { ...newFixedApplication(7, 'FA26'), ...draft(), fixedActionXp: true, mapPoint,
        objectives: ['Workshop'], location: 'Tọa độ · 10.841438, 106.809944' };
    assert.equal(applicationValidationIssue(data, 0, now, true).field, 'location');
    assert.equal(applicationPayload(data).location, '');
    const named = { ...data, location: '  FPTU Campus TP.HCM  ' };
    assert.equal(applicationValidationIssue(named, 0, now, true), null);
    assert.equal(applicationPayload(named).location, 'FPTU Campus TP.HCM');
    assert.deepEqual(applicationPayload(named).mapPoint, mapPoint);
});

test('an incomplete draft survives leaving the editor without passing submission validation', () => {
    const previousWindow = globalThis.window;
    const storage = new Map();
    globalThis.window = { localStorage: {
        getItem: (key) => storage.get(key) ?? null,
        setItem: (key, value) => storage.set(key, value),
        removeItem: (key) => storage.delete(key),
    } };
    try {
        const incomplete = { ...draft(), title: '', startTime: '' };
        const key = applicationDraftKey(3, 7, 'FA26', 14);
        assert.equal(applicationPayload(incomplete, { allowIncomplete: true }).startTimeUtc, null);
        assert.equal(applicationValidationIssue(incomplete, 3, now, true).field, 'title');
        assert.equal(writeApplicationDraft(key, { draft: incomplete, version: 'v1' }), true);
        assert.deepEqual(readApplicationDraft(key), { draft: incomplete, version: 'v1' });
        assert.equal(readApplicationDraft(applicationDraftKey(4, 7, 'FA26', 14)), null);
        assert.equal(readApplicationDraft(applicationDraftKey(3, 7, 'FA26')), null);
        writeApplicationDraft(key, null);
        assert.equal(readApplicationDraft(key), null);
    } finally {
        globalThis.window = previousWindow;
    }
});
test('the objective is optional for draft saves and required when leaving step one', () => {
    const data = { ...draft(), objective: '   ' };
    assert.equal(applicationValidationIssue(data, 3, now), null);
    assert.deepEqual(applicationValidationIssue(data, 0, now, true), {
        message: 'Vui lòng nhập mục tiêu hoạt động.',
        stage: 0,
        field: 'objective',
    });
    assert.equal(applicationValidationIssue({ ...data, objective: 'Mục tiêu' }, 0, now, true), null);
});
test('leaving staffing requires an eligible host and a regular staff member with valid actions', () => {
    const data = draft();
    const candidates = [
        { userId: 10, assignmentKind: 'HOST' },
        { userId: 20, assignmentKind: 'STAFF' },
    ];
    const host = { ...candidates[0], actionClientId: data.actions[2].clientId };
    const staff = { ...candidates[1], actionClientId: data.actions[1].clientId };
    assert.equal(applicationValidationIssue(data, 2, now, true, candidates).field, 'staffing-HOST');
    data.staffing = [host];
    assert.equal(applicationValidationIssue(data, 2, now, true, candidates).field, 'staffing-STAFF');
    data.recruitment.enabled = true;
    data.recruitment.actionIds = [staff.actionClientId];
    assert.equal(applicationValidationIssue(data, 2, now, true, candidates), null);
    data.recruitment.actionIds = [host.actionClientId];
    assert.match(applicationValidationIssue(data, 2, now, true, candidates).message, /Host/);
    data.recruitment.enabled = false;
    data.recruitment.actionIds = [];
    data.staffing = [host, { ...staff, userId: 30 }];
    assert.match(applicationValidationIssue(data, 2, now, true, candidates).message, /không còn đủ điều kiện/);
    data.staffing = [host, staff];
    assert.equal(applicationValidationIssue(data, 2, now, true, candidates), null);
    assert.deepEqual(applicationPayload(data).staffing, [host, staff]);
    assert.equal(applicationPayload(data).recruitment, null);
});

test('new funded plans require an explicit budget and policy, and preserve the scoring source', () => {
    const data = { ...draft(), fundingEnabled: true };
    assert.equal(applicationValidationIssue(data, 0, now), null);
    assert.equal(applicationValidationIssue(data, 1, now).field, 'rawBudget');
    data.rawBudget = 100.12345;
    assert.equal(applicationValidationIssue(data, 1, now).field, 'rawBudget');
    data.rawBudget = 100.125;
    assert.equal(applicationValidationIssue(data, 1, now).field, 'policyVersion');
    data.policyVersion = 'aaaaaaaa-1111-2222-3333-444444444444';
    assert.equal(applicationValidationIssue(data, 1, now).field, 'fundingTier');
    data.fundingAttributes = { tier: 'T3', pillarWeights: [{ pillar: 'Academic', weight: 1 }] };
    assert.equal(applicationValidationIssue(data, 1, now), null);
    const payload = applicationPayload(data);
    assert.equal(payload.rawBudget, 100.125);
    assert.equal(payload.policyVersion, data.policyVersion);
    assert.deepEqual(payload.fundingAttributes, { tier: 'T3', role: 'Participant', scale: 'Club', result: 'None', pillarWeights: [{ pillar: 'Academic', weight: 1 }] });
    assert.equal('rawBudget' in applicationPayload(draft()), false);
});
test('action budget matches agreed 7100 example and never applies tier base twice', () => {
    const data = draft();
    assert.equal(validateApplication(data, now), '');
    assert.deepEqual(
        applicationEstimate(data).actions.map((item) => item.rawXp),
        [5000, 1500, 600],
    );
    assert.equal(applicationEstimate(data).rawXp, 7100);
});
test('all role and scale combinations use multiplier cap and explicit role selection', () => {
    const action = draft().actions[0];
    for (const [role, , r] of ACTION_ROLES)
        for (const [scale, , s] of ACTIVITY_SCALES) {
            assert.equal(
                actionEstimate({ ...action, contributionRole: role }, scale).perOccurrence,
                50 * Math.min(r * s, 8),
            );
        }
    assert.equal(actionEstimate({ ...action, name: 'Hosting' }, 'Club').perOccurrence, 50);
    assert.equal(
        actionEstimate({ ...action, scaleSource: 'OVERRIDE', scale: 'Campus' }, 'International').perOccurrence,
        65,
    );
});
test('BOD can propose caps below the plan for review while counts remain positive and bounded', () => {
    for (const field of ['expectedPeople', 'expectedOccurrencesPerPerson', 'maxAwardsPerPerson', 'maxAwardCount']) {
        for (const value of [-1, 0, 1.5, Infinity, 'invalid']) {
            const data = draft();
            data.actions[0][field] = value;
            assert.notEqual(validateApplication(data, now), '', `${field} ${value}`);
        }
    }
    const data = draft();
    data.actions[0].expectedOccurrencesPerPerson = 2;
    assert.equal(validateApplication(data, now), '');
    assert.equal(applicationPayload(data).actions[0].maxAwardCount, 100);
    assert.equal(applicationEstimate(data).rawXp, 12100);
});
test('future dates, independent work confirmation, enums and finite totals are required', () => {
    for (const [key, value] of [
        ['startTime', ''],
        ['startTime', '2026-01-01T09:00'],
        ['endTime', '2026-01-01T09:00'],
        ['scale', 'unknown'],
        ['independentActionsConfirmed', false],
    ]) {
        assert.notEqual(validateApplication({ ...draft(), [key]: value }, now), '');
    }
    for (const [key, value] of [
        ['basePoints', Infinity],
        ['basePoints', 0],
        ['contributionRole', 'unknown'],
        ['stackingRule', 'EXCLUSIVE'],
    ]) {
        const data = draft();
        data.actions[0][key] = value;
        assert.notEqual(validateApplication(data, now), '');
    }
});
test('recruitment links real action IDs and private visibility enforces club eligibility', () => {
    const data = draft();
    data.recruitment.enabled = true;
    assert.notEqual(validateApplication(data, now), '');
    data.recruitment.actionIds = [data.actions[1].clientId];
    assert.equal(validateApplication(data, now), '');
    const body = applicationPayload(data);
    assert.equal(body.recruitment.positions[0].capacity, 10);
    assert.equal(body.recruitment.positions[0].actionClientId, body.actions[1].clientId);
    data.recruitment.visibility = 'PRIVATE';
    assert.notEqual(validateApplication(data, now), '');
    data.recruitment.eligibility = 'CLUB_MEMBERS';
    assert.equal(validateApplication(data, now), '');
    data.recruitment.actionIds = ['deleted'];
    assert.notEqual(validateApplication(data, now), '');
});
test('payload retains policy facts, uses Vietnam dates and omits client Xperience Point authority', () => {
    const data = draft();
    data.title = '  Workshop  ';
    data.actions[0].expectedRawXp = 999999;
    data.actions[0].roleMultiplier = 999;
    const body = applicationPayload(data);
    assert.equal(body.title, 'Workshop');
    assert.equal(body.isInternal, true);
    assert.equal(applicationPayload({ ...data, isInternal: false }).isInternal, false);
    assert.equal(body.startTimeUtc, '2026-11-01T02:00:00.000Z');
    assert.equal(body.endTimeUtc, '2026-11-01T05:00:00.000Z');
    assert.equal(body.recruitment, null);
    assert.equal(body.actions[0].scale, null);
    assert.equal(body.expectedRawXp, undefined);
    assert.equal(body.actions[0].rawXp, undefined);
    assert.equal(body.actions[0].expectedRawXp, undefined);
    assert.equal(body.actions[0].roleMultiplier, undefined);
});

test('activity type is required and custom tags do not send automatic tag values', () => {
    const data = draft();
    for (const type of ['', 'RealWorldWork', 'workshop']) {
        assert.equal(applicationValidationIssue({ ...data, activityType: type }, 0, now).field, 'activityType');
    }
    const payload = applicationPayload({
        ...data, activityType: 'Research',
        discoveryTagDraft: { experience: ['Community'], activityCategory: 'workshop', customText: 'Robot, AI' },
    });
    assert.equal(payload.activityType, 'Research');
    assert.deepEqual(payload.tagSelection, { custom: ['Robot', 'AI'] });
});
test('only a checked activity proposal opts into creating a contest', () => {
    const proposal = draft();
    assert.equal(applicationPayload({ ...proposal, isContest: true }).isContest, true);
    assert.equal(Object.hasOwn(applicationPayload({ ...proposal, isContest: false }), 'isContest'), false);
    assert.equal(Object.hasOwn(applicationPayload(proposal), 'isContest'), false);
});

test('scoped permissions override manager fallback and do not elevate members or activity staff', () => {
    assert.equal(applicationPermission({ isManager: true }, 'activity.create'), true);
    assert.equal(applicationPermission({ isManager: true, permissions: [] }, 'activity.create'), false);
    assert.equal(
        applicationPermission({ isManager: false, permissions: ['activity.create'] }, 'activity.create'),
        true,
    );
    assert.equal(applicationPermission({ isManager: false }, 'activity.create'), false);
    assert.equal(applicationPermission({ role: 'Hosting' }, 'activity.create'), false);
});
