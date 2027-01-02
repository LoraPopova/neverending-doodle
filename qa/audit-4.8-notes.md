# Neverending Doodle 4.8 — reliability audit

The 4.7 source was verified against its repository blob. 4.7 remains unchanged.
Run locally with Node.js and `npm install @napi-rs/canvas` if needed.

- `node qa/audit48-node.mjs adaptive47.html`: 6/9.
- `node qa/audit48-node.mjs adaptive48.html`: 9/9.
- Previous suites (stability46, recent45, hybrid44, budget43, space47, whole42, render32, run, focus40, spatial30, territory31, focus-stress): 129/130 checks passed; W05 is the unchanged old expectation of automatic local-only removal, superseded by chronological automatic removal in later versions. Manual local removal still passes.
- Seeded mixed-action simulation: 700 actions, 35 sampled index checks, 514 units restored, clear left zero.
- `node qa/audit48-benchmark.mjs adaptive47.html adaptive48.html` measured synchronous Undo calls after 350 simulated strokes, median 35.30 ms vs 0.88 ms with intact ownership. This is diagnostic Node timing, not iPad performance.

## Changes and rationale

1. A manual zone now releases its automatic density budget. Reverse union excludes manually selected units, not their previously owned cells. Five distant marks stayed visible; 4.7 lost three.
2. An overlapping Pencil pointer supersedes an unfinished touch gesture. Its cancelled touch units and Undo action are removed. Completed finger drawings are retained.
3. Process coalesced events before clipping the first boundary-crossing segment; keep coordinates inside the drawable area. No new stroke begins on the toolbar.
4. Undo (and touch cancellation) restores ownership from cached cell footprints rather than resampling the geometry of every remaining stroke.

## Explicit limitations

A manual zone can reappear partly as the density slider increases: its restored ink is an independent overlay and can exceed the geometric budget. Excluding fixed zone IDs prevents unrelated marks from disappearing when the slider is raised. The newest-four-unit protection can also exceed the budget intentionally. Manual selection works on complete memory units, not circular pixel masks. The history is not bounded (restoring older marks requires keeping geometry); extreme sessions still need device profiling. No physical Pencil/iPad, layout, or Safari GPU performance was verified by the Node tests. The older experimental local and time modes retain their existing semantics.
