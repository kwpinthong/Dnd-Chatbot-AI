# e2e/design: design tests of the Play room

A design test opens a board of `docs/design/ui-v1/html/` (UI-P1, UI-P2, UI-M1, UI-M2, the Core boards) with `file://`,
opens the same region of the app (`/dev/gallery?screen=play-action&scenario=<id>&bare=1` on the mock layer) and compares them
with `compareRegion` of `compare.ts`: it fails when the sizes differ by more than 2 px (`MAX_SIZE_DIFF`) or more than 2 % of
the pixels differ outside the masks (`MAX_DIFF_PCT`). The picture (design | app | diff) is written to
`docs/evidence/shots/<ID>/<name>-compare.png`.

## Run

```
pnpm design                                   # every *.design.ts
pnpm exec playwright test -c e2e/design/playwright.design.config.ts e2e/design/ISK-249   # one file (pnpm design -- <file> does not filter)
```

- The config (`playwright.design.config.ts`) starts only vite with `VITE_MOCK=1` on port 5175: no server and no database.
  Without `VITE_MOCK=1` the gallery has no mock data. Do not run two design runs at once (the port is fixed).
- Wait for the page at `[data-design=screen]` (the root of the bare gallery) and then for the text that shows the room has
  loaded (`เชื่อมต่อแล้ว`, as the tests do); the app has no `data-ready` attribute yet, so `[data-design=screen][data-ready]`
  is not a wait point today. Then wait for the piece you measure: `[data-design=masthead]`, `[data-design=stage]`,
  `[data-design=action-dock]` or `[data-design=skill-dialog]`.
- The Core page is `header.masthead` + `main.stage` + `section.action-dock` (+ `dialog.panel-skills` on UI-P2 / UI-M2).
  The thresholds (2 %, 2 px) and the masks are not to be loosened to make a test pass.

## B-078 tests (ISK-195..205) after the Core board (ISK-254)

The Core board has no party column on the left, no right column and no three-column frame, so the tests of those
parts are removed; the parts that are still on the board kept their test with the selectors of the Core page.

| Old test (file, name) | New test (file, Case) or reason it is removed |
| --- | --- |
| ISK-195.design.ts ISK-195_C3_bare_gallery | kept, same name (ISK-195.design.ts) |
| ISK-195.design.ts ISK-195_C4_self_compare | kept, region is `header.masthead` of UI-P1 (was `header.top`) |
| ISK-195.design.ts ISK-195_C5_size_mismatch_and_masks | kept; the size mismatch is masthead against `dialog.panel-skills`; the mask test hides the NPC on the same board and masks it (UI-P2 dims the whole page, so it can not be the "same page" any more) |
| ISK-195.design.ts ISK-195_C6_selectors_union | kept, union of `header.masthead` and `section.action-dock` (1366x900) |
| ISK-195.design.ts ISK-195_C8_region_outside_viewport | kept, the `section.action-dock` of UI-M1 below a 600 px viewport (the phone frame of the old board is gone) |
| ISK-196.design.ts ISK-196_C3_topbar_compare | ISK-249.design.ts ISK-249_C1_masthead_compare |
| ISK-196.design.ts ISK-196_C4_main_and_columns_boxes | removed: the Core board has no three-column frame; the frame is ISK-250.design.ts ISK-250_C1_stage_compare and ISK-251.design.ts ISK-251_C1_dock_compare_1366 |
| ISK-197.design.ts ISK-197_C3_row_boxes | removed: the Core board has no party column (the party is the cards of the masthead); see ISK-249.design.ts ISK-249_C1_masthead_compare |
| ISK-197.design.ts ISK-197_C4_party_compare | removed: same reason; ISK-249_C1_masthead_compare, and on the phone ISK-253.design.ts ISK-253_C6_party_card_opens_status_sheet |
| ISK-198.design.ts ISK-198_C7_feed_compare | kept in ISK-198.design.ts: `section.log-panel` of UI-P1 against `[data-design=feed]`, no masks; the whole stage is ISK-250.design.ts ISK-250_C1_stage_compare |
| ISK-199.design.ts ISK-199_C5_action_bar_compare | ISK-251.design.ts ISK-251_C1_dock_compare_1366 (the dock of the design-play scenario already holds the board's words) |
| ISK-199.design.ts ISK-199_C8_height_with_chips | kept, on `[data-design=action-dock]`: height 125 with the warning chips, one centre line for the buttons |
| ISK-200.design.ts ISK-200_C5_self_top_compare | removed: the Core board has no right column (no character card); the self HP / Stamina / status are in the masthead, ISK-249.design.ts ISK-249_C1_masthead_compare and ISK-250 C1 |
| ISK-200.design.ts ISK-200_C6_self_status_compare | removed: no status list column; the status opens from the masthead, ISK-249.design.ts ISK-249_C3_status_button_card |
| ISK-200.design.ts ISK-200_C7_skills_compare | removed: no skill grid on the page; the skills are the dialog, ISK-252.design.ts ISK-252_C1_dialog_compare_1366 |
| ISK-201.design.ts ISK-201_C3_skill_dialog_compare | kept, against `dialog.panel-skills` of UI-P2 (640x658 at x 363, y 121), button is [ใช้สกิล] of the dock; the picked-row version is ISK-252.design.ts ISK-252_C1_dialog_compare_1366 |
| ISK-202.design.ts ISK-202_C5_sizes_no_overflow | kept, on the Core phone: frame 390x844, no sideways scroll, dock 116 high (UI-M1); button sizes are ISK-251.design.ts ISK-251_C7_phone_buttons_size and ISK-253.design.ts ISK-253_C3_measure |
| ISK-202.design.ts ISK-202_C6_play_compare | ISK-253.design.ts ISK-253_C1_masthead_compare + ISK-253_C2_stage_compare and ISK-251.design.ts ISK-251_C2_dock_compare_390 |
| ISK-202.design.ts ISK-202_C7_skill_sheet_compare | ISK-252.design.ts ISK-252_C2_dialog_compare_390 (the skill sheet is the skill dialog now) |
| ISK-202.design.ts ISK-202_C8_status_sheet_compare | removed: UI-M2 of the Core board has no status sheet board; opening it is ISK-253.design.ts ISK-253_C6_party_card_opens_status_sheet |
| ISK-205.design.ts ISK-205_C1_bar_at_column_bottom | removed: the send bar at the foot of the middle column does not exist, the dock is full width under the stage; ISK-251.design.ts ISK-251_C1_dock_compare_1366 |
| ISK-205.design.ts ISK-205_C2_bar_top_offset | removed: same reason; ISK-251.design.ts ISK-251_C1_dock_compare_1366 |
| ISK-205.design.ts ISK-205_C3_use_button_in_view_and_focused | kept, opens the dialog from the dock button [ใช้สกิล] |

ISK-196, ISK-197 and ISK-200 have no test left: their files only carry a header that says where each test went
(ISK-197 and ISK-200 because the Core board has no such column: ISK-249 C1 / ISK-250 C1).

## Other e2e that named the old layout

| File | Change |
| --- | --- |
| e2e/isk-177-action-bar.e2e.ts | the kind is picked on the dock (`[data-design=action-dock]` button [ค้นหาเบาะแส], the text starts with its word สืบค้น); the [ประเภท] menu is the phone's |
| e2e/design/ISK-248.design.ts | ISK-248_C1 reads the box as `[data-design=action-dock] textarea.dock-input` (was `textarea.chat-input`) |
| e2e/isk-161-astral-hidden.e2e.ts | [เดินทาง] is opened from the place tab of the info sheet (masthead bag button) instead of `.play-place__travel` |
