# 4.7 — Real Space

Observed user report: at 71% density an otherwise spacious portrait composition
lost a central multi-stroke motif and long vertical lines; at 83% the missing
ink returned. 4.6 was using coarse room tiles (about 36 CSS px at this tablet
size) as fully occupied even if a contour only touched a corner.

Offline screenshot measurement (gold stroke mask, excluding the title;
crop to drawable area, 1668 x 1810 physical pixels): the high-density
screenshot had about 6.5% actual colored pixels, 51.6% area within 12 CSS px
of the visible ink, and approximately 79–81% occupied tiles using the old
coarse-grid proxy. These are estimates based on raster screenshots, not the
original pointer history. The screenshot itself is not included in the repository.

4.7 computes the same deterministic newest-first budget as 4.6 using the
existing fine stroke-footprint grid. Each grid cell is owned by the newest
unit covering it, so summing marginal cost backwards equals the union area
of the visible chronological suffix. No extra per-frame grid pass or coarse
round-up. The brush-aware margin is still a heuristic: "density" is an
estimated visual footprint percentage, not exact colored pixel percentage.
Coarse room tiles are retained only for nearby fade-wave grouping.
Protected newest four units can still exceed the budget.

P01 compares a synthetic spacious portrait composition (not a tracing) at
100%, 83%, 71%, 25%, and 100%. 4.6 changed 10,857 alpha pixels at 71%;
4.7 changed none. At 25%, 4.7 did remove old ink, and full restoration
was pixel-exact. Dense hatching at 71% still fades. See the before/after
reports and regression results. The legacy W05 local-only renewal
expectation remains a known failure as in earlier chronological versions.
Actual iPad drawing feel remains to be verified by the user.
