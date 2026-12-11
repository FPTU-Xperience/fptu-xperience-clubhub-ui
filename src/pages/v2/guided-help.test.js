import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveGuideSteps } from '../../components/guided-help/guide-model.js';
import { clubGuidePlan, onboardingGuidePlan } from '../../components/guided-help/guide-plans.js';
import { askClubHelp } from '../../components/help-chat/help-targets.js';

test('tour skips missing and hidden targets without mutating its reusable plan', () => {
    const hidden = { visible: false },
        shown = { visible: true };
    const plan = [
        { popover: { title: 'Intro' } },
        { element: '.target', popover: { title: 'Field' } },
        { element: '.missing' },
    ];
    const steps = resolveGuideSteps(
        plan,
        (selector) => (selector === '.target' ? [hidden, shown] : []),
        (item) => item.visible,
    );
    assert.equal(steps.length, 2);
    assert.equal(steps[1].element, shown);
    assert.equal(plan[1].element, '.target');
    assert.equal(
        resolveGuideSteps(
            plan,
            () => [],
            () => true,
        ).length,
        1,
    );
});

test('onboarding plans follow the current step and never execute form actions', () => {
    const profile = onboardingGuidePlan(2);
    const interests = onboardingGuidePlan(3);
    assert.ok(profile.some((item) => item.element === '.v2-onboarding-section:first-of-type'));
    assert.ok(!interests.some((item) => item.element === '.v2-onboarding-section:first-of-type'));
    assert.ok(interests.some((item) => item.element === '.v2-access-interest-grid'));
    for (const item of [...profile, ...interests])
        assert.deepEqual(Object.keys(item).sort(), item.element ? ['element', 'popover'] : ['popover']);
});

test('page tours describe the current route rather than navigating to another one', () => {
    assert.equal(clubGuidePlan('/activities')[0].popover.title, 'Khám phá hoạt động');
    assert.equal(clubGuidePlan('/my-clubs/tech')[0].popover.title, 'Không gian câu lạc bộ');
    assert.equal(clubGuidePlan('/my-clubs/tech/reports/create')[0].popover.title, 'Báo cáo câu lạc bộ');
    assert.equal(clubGuidePlan('/profile')[0].popover.title, 'Hồ sơ của bạn');
});

test('ClubHub help sends the activity tab rendered in the current club workspace', async (t) => {
    const originalDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
    t.after(() => {
        if (originalDocument) Object.defineProperty(globalThis, 'document', originalDocument);
        else delete globalThis.document;
    });

    const activeTab = { dataset: { helpActivityTab: 'media' } };
    const workspace = {
        dataset: { helpWorkspace: 'FPT-TECH', helpClubId: '7', helpSemester: 'current-term' },
        querySelector: () => activeTab,
    };
    Object.defineProperty(globalThis, 'document', { configurable: true, value: { querySelector: () => workspace } });
    const api = {
        request: async (path, options) => {
            assert.equal(path, '/api/help/chat');
            return JSON.parse(options.body);
        },
    };
    const location = { pathname: '/my-clubs/FPT-TECH/activities/128', search: '?tab=overview' };
    const signal = new AbortController().signal;

    for (const tab of ['media', 'recruitment']) {
        activeTab.dataset.helpActivityTab = tab;
        const payload = await askClubHelp(api, location, { message: 'Tab này để làm gì?' }, signal);
        assert.equal(payload.workspaceClubId, 7);
        assert.equal(payload.semesterId, 'current-term');
        assert.deepEqual(payload.screenContext, { activityId: 128, tab });
    }
});
