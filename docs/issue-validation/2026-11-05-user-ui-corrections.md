# User corrections — 2026-11-05

User instruction: record all comments, then fix them sequentially. Implement directly in repository source against implemented API contracts. Do not inject UI/DOM fixes, substitute mock persistence for real data, or replace an established UI when integrating its data.

Local port rule: use only the existing `http://localhost:5173` dev server. Do not start additional local fixture, preview or development ports. Run subsequent local browser checks against this server; do not spawn test servers on 418x/419x/5174/etc.

## 1. Kho quà — restore the existing UI

- Request: the data-integrity integration replaced the UI without approval; restore the existing presentation.
- Keep grouped gifts, search/sort, original avatar/shape/cover previews, gift detail panel, create/edit type cards, input/preview columns and footer.
- Keep real API catalog, inventory, wallet and version/idempotency safeguards. Do not restore the local 200-point sample wallet.
- Status: implemented, committed, pushed and deployed at UI `27de3c0`; workflow `41996264657` completed successfully on retry. The first attempt timed out in the unrelated wrong-session QR browser check; an independent rerun and full CI rerun passed without weakening assertions.
- Validation: 333 tests, production build, component and built/deployed browser checks at 1440px/390px. Synthetic API traffic in automated browser checks is explicitly isolated, not real-account acceptance.
- Details: [rewards/points restoration](2026-11-05-rewards-points-ui-restoration.md).

## 2. Điểm & thành tích — meaningful personal scope and two manager tabs

- Request: the personal points display did not make sense; managers need separate club scoring and personal-in-this-club tabs.
- Managers: **Tính điểm CLB** and **Điểm cá nhân trong CLB**. Members: own club-scoped view.
- Show verified XP for the chosen semester, lifetime XP in this club and the separate spendable credit balance. Exclude revoked XP from current totals while retaining history.
- Status: implemented/deployed with item 1. Club/actor/semester isolation, XP versus spent credit, revoked entries and read-only privacy passed automated checks.

## 3. Member/governance names — use current display name

- Request: the screenshot's member/treasurer list shows a username such as `mr28042005`; use the current profile display name.
- Apply the requirement to the member/governance UI retained after item 5 removes the standalone role section.
- Preserve immutable historical snapshots and protected role authorization. Do not rewrite membership/audit history just to update presentation names.
- Status: implemented, committed, pushed and deployed. The role reader uses live profile names; the governance term returns a separate current-name projection for visible assignees/leaders. UI cards/actions use that projection while persisted configurations/reports retain their historical names. Four targeted API tests, full API CI and final deployed governance browser checks at 1440px/390px passed. See final release evidence below.

## 4. Member tab spacing

- Request: fix spacing in the Member tab.
- Normalize separation between sections, tabs, filters, member rows and action groups; keep desktop/mobile layouts usable.
- Status: implemented, committed, pushed and deployed; final desktop/mobile browser checks and screenshot review passed. Member sections use a consistent 24px gap; tabs no longer add a second bottom gap, action rows/pagination have explicit spacing, and header actions wrap. The removed standalone role section is absent.

## 5. Ban quản lý — reuse old UI; remove standalone role section

- Request: reuse the existing Ban quản lý UI rather than the new presentation; remove the entire **Vai trò trong CLB** section shown in the screenshot, including its separate treasurer rows/reload block.
- Existing presentation reference: `ClubGovernancePreview.jsx` and `ClubGovernancePreview.scss`. Reuse its presentation with canonical governance API state/actions; do not reactivate its localStorage preview state, demo members or fake permissions.
- Preserve current groups, multi-group assignments, protected leadership, scoped capabilities, revisions/history and report snapshots.
- Status: implemented, committed, pushed and deployed. The old preview and production board now share the same `GovernanceGroupCards` presentation and established stylesheet, with the production component supplying server data/actions. The standalone role section is removed from manager and member pages. Thirteen focused governance tests passed; actual application checks on localhost:5173 and the final deployed site passed at 1440px/390px for assignments, immutable reports, read-only actors, member spacing and removal of the old section. Browser contract checks intercept test API traffic; no DOM fixes or local preview state are injected into the product.

## 6. Nhiệm vụ & đóng góp — aggregate event recruitment and assignments

- Request: load recruitment and staffing/assignments from the club's actual events.
- Include events with direct assignments even when no recruitment notice exists. Keep recruitment/application/assignment actions attached to their real event and current actor's permissions.
- Respect club, semester, pagination and private-event boundaries. Distinguish empty data from failed/unavailable sources.
- Status: implemented, committed, pushed and deployed. `QuestsTab` now composes the complete authorized event and recruitment lists with real per-event staffing data, using bounded parallel reads. It includes direct assignments without recruitment notices, filters current-account assignments unless the server grants management capability, and opens the existing event recruitment/assignment panels. Actor/club/semester changes reset the view. Partial failures remain visible instead of becoming an empty-success state. Three source tests and actual-application browser checks at 1440px/390px passed on localhost:5173 and the final deployed site; browser test API traffic is isolated. Mobile refresh-button spacing was also reviewed after deployment.

## Release validation follow-up

The final mobile-spacing release at `cab63c4` failed the QR image roundtrip in both CI attempts. Reproducing the same generation/decoder path on the existing localhost:5173 found real failures dependent on the encoded payload, rather than a timeout alone. Uploaded images now try the normal photo detector first, then the library's pure-image decoder for exported, axis-aligned QR images; session/challenge/expiry validation remains unchanged. An explicit direct dependency pins the already-installed ZXing core version. 1,200 generated images across three sizes decoded successfully after the fix; the actual application attendance check passed at 1440px/390px on localhost:5173. CI retains the original image roundtrip and adds the known failing exported image with expired-token rejection. The fix was deployed at `749d152`; CI and independent final online attendance checks passed.

## Final release evidence — 2026-11-05

- All six user corrections are implemented, committed, pushed and deployed. This checklist records the user comments and their individual implementation evidence.
- UI product revision: `749d152e9c18d5a5614a383d18a21b42a2fd792a`, including `c7b1d58` event tasks and `cab63c4` mobile spacing. [Deployment 42039951286](https://github.com/FPTU-Xperience/fptu-xperience-clubhub-ui/actions/runs/42039951286) completed successfully, including every component/browser check, post-deploy browser checks and production bundle SHA-256 comparison. Production: https://fptux-clubhub-ui.pages.dev; deployed preview: https://ed3f72a6.fptux-clubhub-ui.pages.dev.
- API product revision: `9ffd046fc70b95f3b941646d02da696a05c94c3e`. [ClubService-only deployment 42007447193](https://github.com/FPTU-Xperience/fptu-xperience-clubhub-api/actions/runs/42007447193) succeeded from rollout revision `cc1e6f7`, preserving runtime configuration. Active image: `sha256:5745feab89dec772fb50ef818c7707c730647f4d1300b84e764f64db429b1a99`. The original manual deployment workflow was restored exactly at `d89ecd5e4c233606e53dc089c2b4f7be90e42d0f`; [restoration CI 42009685420](https://github.com/FPTU-Xperience/fptu-xperience-clubhub-api/actions/runs/42009685420) passed.
- Full API SQL suite: 1,060 passed, zero failures/skips (Core 130, Admin integration 85, backend stabilization 845). Complete UI/service/session suite across all 65 test files: 375 passed, zero failures/skips. Production build passed. Earlier focused UI evidence used a smaller 338-test selection.
- Independent final browser rerun on the deployed site: governance, cancellation/member layout, event recruitment/direct assignments, wallet/rewards/personal-versus-club points, and attendance QR/GPS all passed at 1440px and 390px. Screenshots under `TestResults/event-tasks`, `TestResults/registration-roles-online`, `TestResults/credit`, and `TestResults/attendance-online` were reviewed. Logs: workspace `.tools/final-user-corrections-{governance,members,tasks,rewards-points,attendance}.log`.
- Separate real-network anonymous browser validation passed across five guarded routes and email-form validation at both widths, without JavaScript/HTTP errors or horizontal overflow. It does not authenticate a real user.
- Independent live check confirmed CI entry `/assets/index-DbO0QsXV.js` and its URL return 200, API `/health` returns 200, protected roles/governance/wallet routes return 401 anonymously, and session GET with exact Origin `http://localhost:5173` returns 204. A first comparison against the separate Windows local-build hash failed; final parity uses the successful CI build and its workflow's downloaded-bundle hash comparison, not an assumption that separate builds are byte-identical.
- Local browser work after the port instruction used only the existing localhost:5173 server. No additional local fixture/preview ports were started. The explicit memory note is saved at `C:/Users/grisg/.codex/memories/extensions/ad_hoc/notes/2026-11-05-clubhub-ui-corrections-localhost-5173.md`.
- Evidence boundary: authenticated-flow browser tests intercept all synthetic API traffic; they validate real application rendering/actions against isolated contracts and are not real-account acceptance. No injected DOM fixes, production demo persistence or changes to immutable governance snapshots were used. The original IDE checkout and unrelated user changes were preserved.


## 2026-12-03 - School gifts and automatic reward rules

User correction: school gifts behave like club cosmetics, but students cannot claim them. Replaced the CTSV rewards surface that showed quests with the real campus reward catalog. Kept quests separate. Added a student rewards route, shared club gift previews, filters, detailed conditions and the Admin management link. Preserved the existing school activity/public layout and club navigation links. Reward inventory accepts school-issued cosmetics alongside club items; availability and ownership remain API-authorized.

Contest school flow: the school Contest settings link to conditional school rewards; the public standings link filters the catalog by activity. Admin Contest JSON serialization was corrected after the live school demo failed to save; enabling Contest then succeeded against the real API.


## 2026-12-03 - Revamp Trang CLB and editable rules

User requested a complete club-page refresh, removal of the generic repeated benefits block, and editing for every useful public field. Replaced boilerplate with actual introductions, programs, joining requirements, rules, meeting details, public leaders and official contact links. Public content and workspace preview share a component. Added short introduction, joining requirements, rules and HTTPS official links to the authorized, versioned public-profile endpoint and workspace editor. Kept schedule, contact, events and operational planning fields. Unpublished rules are stated as missing; the join modal reads saved rules instead of invented club-specific text.

## 2026-12-05 - Public Space sharing and Mobile QR

Public club and activity details use the ClubHub modal with a large QR below the title, sharing channels and a copyable URL. Facebook, WhatsApp and Telegram receive the link through their share pages. Instagram opens Direct and copies the link for pasting. ClubHub resolves `/club/:id` and `/activity/:id` to existing details. Mobile scans these links and opens the corresponding screen. In the organizer view, the optional linked `/checkin` QR carries the existing signed attendance payload in its URL fragment. The original attendance QR remains the default, and the check-in API still validates attendance.

## 2026-12-06 - Product launch audit fixes

The launch audit corrections cover entity-specific Admin and ClubHub links, the student inbox, avatar frame synchronization, ClubHub finance pages, and the contest worker queue. Mobile adds scoped club activity browsing, canonical share URLs, valid contact actions, and access to student workflows hosted by ClubHub. Mobile schedule tabs expose a retry when their data source fails.

## 2026-12-10 - Detail overview panel layout

The club overview pairs its introduction with the meeting schedule and aligns the supporting cards by row. A card fills its row when its companion is absent. The activity overview aligns its description and schedule panels, groups schedule details in a grid, and places organizer contact information in a separate full-width panel. Both layouts stack their primary panels when the available content width is narrow.

## 2026-12-10 - Student activity recruitment directory

The student activity directory replaces the school quest tab with a recruitment tab. The recruitment endpoint returns visible, published activities with open positions and remaining capacity, taking the student's campus and club membership into account. Cards open the activity's recruitment tab. School quests remain accessible from reward links and existing bookmarks.

The localhost UI also supports the production API version that predates the recruitment directory endpoint. If that endpoint is unavailable, the UI reads the student's visible activity feed and checks open club recruitments against the staffing endpoint. The signed-in localhost session loaded the empty state successfully after the fix.

## Rich text descriptions for club and activity detail

The shared editorial editor renders formatting and attachments while editing. It reads existing Markdown content and stores new edits as a versioned document. Files remain in the browser draft until an authorized user saves the description.

Rich text also edits the description in the club information dialog, the activity proposal form, and the editable activity details dialog. The existing form save and preview actions retain formatting. The full editor still handles attachments for an existing club or activity.

## Inline attachments in the club and activity forms

The description editor accepts pasted images, dropped files and HTTPS links. The browser draft preserves files until the form is saved. New activity proposals receive an application ID before their files upload. Submitted proposals wait for upload confirmation, and approved activities expose only application files referenced in the published description.

The club information dialog opens on Giới thiệu from both the club name edit button and the Giới thiệu tab shortcut. Both entry points use the same editable description and attachment draft.

## Rich text blocks and formatting controls

Images, files and dropped folders insert as blocks at the drop position. New attachments are public at save. Files already saved internally retain their access rules. File pickers and drop targets accept downloads in any format. Recognized image and video formats keep their previews, and unknown formats are served as binary downloads with their original filenames. The toolbar shows the formatting at the current selection with pressable buttons for paragraphs, four heading levels, and unordered and ordered list styles. Pressing the active heading or list button clears that format.

## Club tournaments, activity rewards and attendance

The club detail and workspace preview show public tournaments and a ranking preview above the navigation. Workspace tournament settings and rankings have their own tab. A separate rewards tab groups the club prize selector, certificate definitions and certificate badges. Tag selection opens from the plus button beside the current tag pills. Campus session operations appear in the activity attendance tab.

The inline tag picker uses toggle pills and a compact, styled text field with the save action beside it. Activity contact details sit below schedule and location in the secondary column, with a single-column layout on narrow screens.

## Activity staffing and recruitment

Club workspace shows the recruitment tab to staffing managers before the first position exists. Approved action assignments support adding, replacing and removing people. Campus activity duties are managed in the assignment tab, and confirmed duties are locked.

The paragraph button converts selected H1–H4 blocks individually and preserves the caret, paragraph breaks, and inline formatting.

Contest settings and standings are managed in activity detail. The public club page and club edit preview omit the contest tab and summary.

Club public and workspace views list activities in the Hoạt động tab. A banner above the tabs appears only when an eligible contest exists. Activity workspace shows contest settings in Tổng quan. Public activity detail shows a BXH tab for enabled contests, with registered participants and the contest timeline. The finalization milestone uses the recorded scoring lock time.

The activity application declares whether the activity is a contest. Approval creates the contest, and activity detail allows editing its scoring rules without changing the activity type.

The Rewards tab lives in activity detail. Club public and workspace views omit reward controls.

The club rules tab opens its editor directly for users with club profile editing permission. Rules can be added or removed as titled items and saved through the existing preview and confirmation flow. Legacy rules remain readable.

Club detail and the club information editor group membership requirements and rules in one tab. The open recruiting badge appears above the club name in the public header and workspace preview.

The Điều kiện và nội quy tab edits participation conditions and rules as separate lists of titled items, using the existing profile fields and preview-and-save flow.

The club rules edit action has space below it, and the membership conditions panel omits the recruiting badge shown in the club header.

The membership tab places conditions and rules in two equal columns, with the three application steps in one full-width panel below. The panels and steps stack on narrow containers.

The club Activities tab shows the activity list and the club meeting schedule.

Workspace users with profile edit access can open the meeting schedule editor from the schedule panel in Overview and Activities. The Overview panel keeps its natural height and omits the Activities shortcut.

The club overview labels the membership summary Điều kiện tham gia and keeps the recruiting badge in the club header.

Overview and the Điều kiện và nội quy tab share the complete condition and rules panels, including authorized edit actions.

Club introductory content displays embedded images on their own line and uses the image itself to open or download the file.

## ClubHub wording for warnings, errors and instructions

- Attendance and registration schedules identify which time to change. If a save cannot be confirmed, the message tells users where to check the result before retrying.
- Use “Tuyển nhân sự” for event staffing on public activity pages and in the club workspace. Use “Tuyển bổ sung” when the activity form offers to fill open positions.
- Use “Nhiệm vụ” in staffing and XP reports. Present the XP pause as an explanation of what happens when users assign or complete work.
- Clarify who reviews experience submissions, how budgets and report points are approved, and what to check when the rewards wallet, recommendations, media uploads or notifications fail to load.

## Student missions, rewards and tournament results

- Add Nhiệm vụ to student navigation and show published campus rewards on the linked mission, including stock and whether the student already owns the reward.
- Split Lịch trình của tôi into Lịch hoạt động and Cuộc thi. Read ranks from the official standings and show a separate state for entries without a rank.

## Attendance choice for a new contest

- Choose Đây là cuộc thi and set Yêu cầu điểm danh in the activity application. Keep the approved mode in the contest and show it during Admin review.
- A contest without required attendance uses an online venue and a submission activity in the plan.
- A contest with required attendance uses verified attendance for ranking eligibility. Existing contests without an approved attendance choice retain their current ranking rule.

## CTSV school activity and reward catalogs in ClubHub

- On the school activities page, check search, semester and publication status. Confirm that the card still shows the activity timeline status and that its detail and Admin links lead to the same activity.
- On the CTSV school missions page, compare the card layout and reward preview with the student view. Check the deadline, publication status, semester, participation counts and links to details and Admin.
- In the CTSV mission details, expand eligible activities and check the loading skeleton. Verify that the count and list include only linked activities still available for registration, that more than four results scroll inside the section, and that titles open the matching activity.
- On the school rewards page, check the preview, status, award condition and number of grants. Open a reward linked by tag to verify the tag and semester in the details. Confirm that unlimited rewards show “Không giới hạn”.
- For a reward earned by completing a quest, check that its card and detail show the linked quest title. Open the title from the card to verify its destination.
- Check that the Admin action on activity, mission and reward details stays readable on hover and keyboard focus.

## Mức đóng góp

- Kiểm tra tên theo thời lượng và số điểm nền trong đơn hoạt động, hồ sơ tự khai và màn hình xét duyệt. Chọn từng mức để kiểm tra giá trị gửi lên API và điểm tính theo chính sách.

## Recap nội bộ và báo cáo kết thúc

- Chỉ mở Recap trong workspace của CLB tổ chức sau khi hoạt động hoàn thành. Thành viên gửi góp ý, ban quản lý xem và đưa góp ý vào báo cáo.
- Dùng rich text cho Điểm mạnh, Điểm cần cải thiện, Đề xuất, Tổng kết và Đề xuất cải thiện. Giữ định dạng khi đưa góp ý vào bản soạn, xem trước và đọc báo cáo tại Admin.
- Khóa góp ý khi gửi báo cáo cho CTSV. Mở lại khi CTSV yêu cầu chỉnh sửa. CTSV đọc báo cáo đã nộp.

## Chỉnh sửa và tuyển nhân sự cho hoạt động cấp trường

- Trong Admin, lưu mô tả có định dạng, khung đăng ký, ảnh và tài liệu ở các tab tương ứng. Khung đăng ký lưu được trên bản nháp.
- Bật Cuộc thi trước khi công khai. Kiểm tra cả hình thức nộp bài không điểm danh và hình thức có điểm danh với 0 điểm thi mỗi phiên.
- Sau khi tạo hoạt động, lưu bản nháp đợt tuyển trong Admin. Công khai hoạt động rồi đăng tuyển và ứng tuyển từ ClubHub. CTSV duyệt đơn, sau đó sửa công việc trong Vận hành và kiểm tra lại tab Phân công của sinh viên.
