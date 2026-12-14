// ISK-200 (B-078): the right column (the last aside of UI-P1) against the app's self-top / self-status / skills-content.
// ISK-254: all three tests are retired because the Core board has no right column (no character card, status list or skill grid on the page):
//   ISK-200_C5_self_top_compare     -> removed: no character card; the HP / Stamina / status of self are in the masthead, see ISK-249.design.ts ISK-249_C1_masthead_compare (and ISK-250 C1 for the stage)
//   ISK-200_C6_self_status_compare  -> removed: no status list column; the status opens from the masthead, see ISK-249.design.ts ISK-249_C3_status_button_card
//   ISK-200_C7_skills_compare       -> removed: no skill grid; the skills are the dialog, see ISK-252.design.ts ISK-252_C1_dialog_compare_1366
// Replacements: ISK-250 C1 (ISK-250.design.ts ISK-250_C1_stage_compare) and ISK-249 C1. The absence of the old column is checked by ISK-250.test.tsx. The full table is in e2e/design/README.md.
export {};
