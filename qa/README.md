# Neverending Doodle — QA Lab

This is a reproducible baseline for 2.3 and an acceptance suite for the independent 3.0 Spatial Memory engine. The original drawing application and earlier versions remain unchanged.

## Run

From the repository root, with Node.js 18+ (no npm packages):

```sh
node qa/run.mjs adaptive23.html
node qa/run.mjs adaptive30.html
node qa/spatial30.mjs adaptive30.html
node qa/run.mjs adaptive31.html
node qa/spatial30.mjs adaptive31.html
node qa/territory31.mjs adaptive31.html
node qa/run.mjs adaptive32.html
node qa/spatial30.mjs adaptive32.html
node qa/territory31.mjs adaptive32.html
```

A future version with the same inline-script/DOM/Canvas interface can be supplied as the argument.
If the application architecture changes, adapt only the harness, not the acceptance criteria.
The command returns exit code 1 if any test fails or errors. That is expected for 2.3.

An optional browser-based report at `qa/index.html` loads the same suite from this repository.
Serve the repository over HTTP (e.g. `python3 -m http.server 8000`) or use GitHub Pages.
This report runs the simulation in the browser; it is **not** an end-to-end browser test.

## What is actually tested

The suite runs the original inline application script, dispatches DOM input/pointer callbacks,
advances animation frames on a deterministic clock and captures the actual paths and opacity
that the code passes to the Canvas 2D context. It does not read or alter the application's
drawing state or target-alpha variables. Color, ordering, and stroke-level opacity are observed
at the rendering boundary. The two test profiles use simulated 1024×768 and 768×1024
tablet layouts; they are not physical-device tests. Decorative live-ink flicker is disabled.

Baseline source: `adaptive23.html`, Git blob `017ce0c0622fb64d5b428b52b511b45a08a821bb`.
Run output: [baseline-2.3.txt](baseline-2.3.txt).

| ID | Acceptance criterion | 2.3 |
|---|---|---|
| D01 | Color and uninterrupted stroke geometry | PASS |
| D02 | Sparse drawing remains even at 10% | PASS |
| D03 | Dense drawing changes meaningfully between 90% and 20% | FAIL |
| D04 | Monotonic, reversible slider on unchanged drawing; 100% restores all | PASS |
| D05 | Oldest drawing fades before newest in a separated fixture | PASS |
| D06 | A thin diagonal cannot erase nearly all previous drawing | FAIL |
| D07 | Slider changes during one active stroke; final state matches same completed geometry | PASS |
| D08 | Undo removes latest entire stroke, restore recovers older strokes | PASS |
| D09 | Settled drawing does not change just because time passes | PASS |
| D10 | Pointer motion across footer boundary stops the drawing | PASS |
| D11 | Clear also removes hidden history | PASS |
| D12 | Fade progresses gradually and settles | PASS |
| D13 | Old/new strokes do not all fade together in separated fixture | PASS |
| D14 | Slider changes during a long thin stroke do not wipe previous drawing | FAIL |

**2.3 result:** 11/14 pass in each profile (22/28 checks). D03: all 35 dense strokes visible at
90%; 34 visible at 20% (mean opacity 0.92). D06: 48 visible circles before a 1px diagonal,
0 afterward. D14: 48 before moving the slider during the diagonal, 0 during and after.
D07 passing does not disprove the reported simultaneous-drawing bug; the geometry matters.

The thresholds in D03 (mean opacity drops by >0.20) and D06/D14 (at least half the previously
visible strokes survive the thin diagonal) are initial UX acceptance criteria, **not** a
claim that the UI slider measures exact pixel coverage. Revisit these with real drawings
before fixing the final density semantics. Opacity >0.1 counts as visible; >0.95 as opaque.

## Spatial Memory 3.0 results

Core regression: **28/28 PASS** ([baseline-3.0.txt](baseline-3.0.txt)).
Additional spatial regression: **16/16 PASS** ([spatial-3.0.txt](spatial-3.0.txt)).

At 20% density, the 1px diagonal leaves 45 of 48 previously visible circles in landscape
and 43 of 46 in portrait, including while changing density during drawing. At 100%, all
retained strokes are restored; a 35,001-point continuous stroke is retained in simulation.
These are simulated input/render-boundary checks, not measured browser/device FPS.

3.0 uses incremental newest-stroke ownership of approximately 4 CSS-pixel grid cells
with a 2px working-space margin; footprint is a conservative estimate, not exact painted pixels.
The density budget controls whole strokes in reverse chronological order (one partial
boundary stroke possible). The newest stroke is kept intact even if it exceeds the budget.
Fully overlapping lines do not consume additional spatial area. No semantic grouping or
local focus is implemented yet. Default threshold is 45%, with 100% showing all history.
Brush width/color are captured at stroke start. Old strokes are retained in session memory
until Undo or Clear; history is not persisted across reloads. Long-session memory and hardware
performance still need profiling; there is no silent 30,000-segment truncation anymore.

## Spatial Memory 3.1 — visual territory

The reference observation was a tablet drawing of many separate nested outlines:
at 33% density it looked full but no lines had started fading. Visible ink occupied
about 8% of its pixels and the 3.0 grid footprint was estimated at 30%. The 3.1
brush neighborhood is a smooth width-dependent 4–12 CSS-pixel margin (about 9px
for a 3px brush), still measured along the actual stroke; no bounding-box fill.
The initial density threshold is 55%, rather than 45%, to account for the broader
definition of territory. This is a conservative spatial estimate, not pixel-exact
coverage or a semantic model of objects.

The fresh reference-style fixture uses 51 synthetic strokes in separate nested
loops and connecting curves. It approximates the layout, not the exact drawing
or stroke order. No user screenshot is included in the repository.

- 3.0: at 33% all 51 strokes remain visible in both profiles; reference suite 4/6.
- 3.1: at 33% 34/51 are visible in portrait and 33/51 in landscape; at 65% all
  51 are visible. A thin diagonal leaves 33/34 and 30/33 respectively. Returning
  to 100% restores all 51; repeat at 33% has zero settled alpha difference.
- Core regression: 28/28 ([baseline-3.1.txt](baseline-3.1.txt)).
- Spatial checks: 16/16 ([spatial-3.1.txt](spatial-3.1.txt)).
- Reference-style checks: 6/6 ([territory-3.1.txt](territory-3.1.txt)), compare
  [3.0](territory-3.0.txt).

Total: 50/50 simulated checks. Actual Safari/iPad and user preference calibration
remain necessary. Local focus and grouping are deliberately still out of scope.

## Spatial Memory 3.2 — Uniform Ink

A real iPad screenshot of a fading spiral showed interior opacity around 0.615
and round spots around 0.85, consistent with two passes of source-over coverage
(1 - (1 - 0.615)^2 ≈ 0.852). The screenshot alone does not establish a WebKit bug.

3.2 does not change the density allocator or brush footprint. Transparent strokes
are rasterized at full opacity on a tightly cropped temporary canvas and composited
once at the requested opacity. Separate strokes still overlap normally. Completed
layers are cached within a 24 MiB estimated RGBA budget (6 MiB max per entry),
with a reusable scratch layer for active or uncached strokes. Hidden, undone,
cleared and resized layers are released. Actual browser GPU allocations may differ.

- 50/50 earlier simulated input checks pass again: [core](baseline-3.2.txt),
  [spatial](spatial-3.2.txt), [territory](territory-3.2.txt).
- Real-pixel suite using @napi-rs/canvas (Skia, not Safari): 3.1 7/7 native,
  2/7 with deliberate duplicated joins; 3.2 7/7 native and 7/7 injected.
- At target opacity 0.62, the deliberate duplicate spots in 3.1 reach 0.855;
  3.2 remains at 0.62 across the entire sampled centerline. This demonstrates
  robustness against that failure mechanism; it is not a reproduction of
  Safari's actual implementation.
- Pixel checks include thin and thick live ink, self-crossings, separate
  strokes, bounds/edge geometry, dots, Undo and clearing, and active-to-cached
  transition. [3.1 results](render-3.1.txt) · [3.2 results](render-3.2.txt).

Total: 50 simulated + 14 real-Canvas2D checks = 64/64 passing for 3.2.
Native browser rasterization can be checked directly via [Pixel QA](render.html)
on iPad. It runs the original code with real browser canvases but simulated
input and time. Physical Apple Pencil and Safari performance are still unverified.

Optional Node real-pixel suite (requires @napi-rs/canvas):
```sh
npm install @napi-rs/canvas
node qa/render32-node.mjs adaptive31.html  # expected failures with injected overdraw
node qa/render32-node.mjs adaptive32.html
```

## Spatial Memory 4.0 — experimental Creative Focus

4.0 is a separate application page; 3.2 remains unchanged. It opens in Creative
Focus by default, with the original Spatial Memory mode selectable in the same
menu. The global allocator, rendering fix, and existing controls remain.

Local pressure is estimated using four staggered grids of overlapping windows
(each about 23% of the shorter canvas dimension). The same brush footprint as
3.2 is used, but marginal costs and chronological priority are local to each
window. The two most recent meaningful strokes per window define a focus;
older contours with substantial actual footprint contact can be refreshed.
No objects or bounding-box groups are inferred, and protection is not transitive.
Protection lasts while the corresponding local seed is current (not by wall
clock). It can temporarily exceed local pressure quotas. Whole strokes retain
one uniform alpha, calculated from an area-weighted combination of local budgets.

A contour must be logically visible (target alpha >= 0.12) when the interacting
gesture starts to qualify for contact refresh. The eligibility is frozen during
the gesture to avoid promoting hidden strokes merely because a new path touches
them. After release only contacted peer IDs are kept. Consequently, the same
geometry drawn from different starting visibility may receive different focus
protection: this is a deliberate user-visibility tradeoff, not pure geometric
determinism. Fixed drawing history and interaction state still give reversible,
monotonic slider targets. All history is restored by 100%. Independent regions
have no remote pressure in the reference checks; long strokes spanning several
regions can still couple those regions because opacity is per whole stroke.

Test results:
- Existing Spatial Memory compatibility: 50/50 ([core](baseline-4.0.txt),
  [spatial](spatial-4.0.txt), [territory](territory-4.0.txt)).
- Existing graphics: 14/14 ([pixel tests](render-4.0.txt)).
- Creative Focus: 18/18 ([local report](focus-4.0.txt)).
  An old flower in a sparse area stays fully visible; in the portrait crowded
  area 39/54 strokes remain visible at 36% (mean opacity 0.43). Drawing in a
  remote empty region changes prior crowded-region opacity by 0. The eye
  contours remain at 1.0 when shading from a visible starting state. An
  already-erased contour stays invisible when new ink is drawn over it.
- 300-stroke session: 1/1 ([stress report](focus-stress-4.0.txt)); all 301
  strokes restored after rapid slider changes during active ink.

Total: 83/83 checks (simulated input plus native rasterization). Local planning
is still more expensive than the global allocator: in one Node stress run the
first plan took 186ms, active frames max 6ms after deferring plan rebuilding, and
pen-up 88ms. These are mock-frame wall-clock diagnostics, not iPad FPS.
For histories over 120 strokes, the local geometry plan is rebuilt on pen-up
rather than during active drawing if a previous plan exists; slider changes
can use that cached plan while the pen moves. Immediate first-time planning or
pen-up may still be noticeable on real hardware. Physical-device testing is
required before promoting this experimental mode.

```sh
node qa/run.mjs adaptive40.html
node qa/spatial30.mjs adaptive40.html
node qa/territory31.mjs adaptive40.html
node qa/render32-node.mjs adaptive40.html
node qa/focus40.mjs adaptive40.html
node qa/focus-stress.mjs adaptive40.html
```

[Browser Creative Focus QA](focus.html) runs the deterministic local suite.

## 4.1 — New Space (experimental)

[Open 4.1](../adaptive41.html) · [Browser zone QA](renew.html)

- New default mode opens one older crowded pocket when the measured occupied
  footprint crosses the density threshold, on pen-up only. The two newest
  strokes are excluded, and pockets with substantial recent ink are avoided.
  No automatic renewal at 100%; sparse regions are intentionally not erased.
- Manual "Освободи зона": tap a center for the default radius, or drag
  outward to choose the radius. Click the button again to cancel. Feathered
  circular masks apply at the historical stroke cutoff, so newer ink survives.
- Increasing density reversibly reveals previously masked ink. At 100% a
  manually requested opening is an explicit exception until the next density
  change or Show all. Undo reverses the most recent mark or manual zone.
- "Изглаждане" (0–100%, default 25%) affects new strokes only; each gesture
  freezes its own setting. Zero preserves sampled coordinates, stronger
  filtering reduces jitter with bounded lag and retains the endpoints.
- The previous modes remain selectable; switching modes suspends local masks.

Results: 93/93 simulated checks, including 22 pixel checks using native Canvas
rasterization (14 existing graphics, 8 new zone checks), plus 2 smoothing
geometry checks. In N03, native Skia's destination-out operation produces a
nonlinear intermediate alpha (0.749 at half mask strength); this test requires
monotonic reversible restoration and exact endpoints, not identical midpoint
alpha across raster engines. N05 cleared a bounded 153 × 152.5 CSS-pixel
pocket, retained new ink, and restored the original pixel image with Undo.
N07 synthetic jitter RMS fell from 6.827 to 1.464 at 85% smoothing with exact
endpoints. This is not a physical Apple Pencil or Safari test.

Run the new suite:
```sh
node qa/renew41-node.mjs adaptive41.html
```
See [new QA report](renew-4.1.txt) and [combined regression report](regression-4.1.txt).
Prior compatibility checks use zero smoothing in the simulated harness. Real
iPad layout, input feel, and long-session mask rendering performance remain
unverified.

## 4.2 — Whole Strokes (experimental)

[Open 4.2](../adaptive42.html) · [Browser whole-stroke QA](whole.html)

User feedback: circular cutouts in 4.1 fragmented the drawing, the manual zone
button was difficult to locate, and smoothing was not noticeable. 4.2 removes
the pixel-mask algorithm from the new mode entirely. Predominantly local,
complete strokes are grouped and faded uniformly; long gestures crossing
the selected area are retained rather than cut. This is geometric grouping,
not recognition of semantic objects. If one long gesture spans the entire
drawing, a local whole-stroke selection may intentionally leave that gesture.

Manual zone action is the first, gold-colored button on its own action row;
the armed state explains tap/drag and allows cancellation. Automatic selection
considers occupied cells, ages, recent ink, whole-stroke containment and
whether selected marks actually free the region. Only one automatic group
may be opened per fading interval. Density/Show all and Undo reverse groups.
Smoothing uses uniform 2.5 CSS-pixel arc-length samples and a two-pass
low-pass filter at adjustable strength (0–100%, default 35%); zero preserves
input geometry, and the final pen position is preserved.

Results: 94/94 checks (83 existing, 11 new). W05 eliminated six complete
strokes in one of four dense local clusters; all samples of the crossing
line remained opaque and Undo returned the original pixels. W09 at 100%
reduced synthetic positional jitter RMS from 6.94 to 0.53 at 3px input spacing,
and 6.725 to 0.953 at 14px spacing. W11 retained a 100px-radius circle with
mean radius 98.715px. These are synthetic inputs, not claims about physical
Apple Pencil performance. Browser/UI and iPad input still require device QA.

```sh
node qa/whole42-node.mjs adaptive42.html
```
[Whole-stroke results](whole-4.2.txt) · [Regression results](regression-4.2.txt).

## 4.3 — Space Budget (experimental)

[Open 4.3](../adaptive43.html) · [Browser density QA](budget.html)

4.2 failed the user's 23% density feedback on broad waves and ovals. It only
created automatic zones on pen-up and could refuse all long strokes. 4.3 uses
a separate coarse occupied-space grid (20–40 CSS-pixel tiles, tied to the
short screen dimension; it measures the room around actual geometry, not
colored pixels or stroke bounding rectangles). The slider selects a spatial
budget, not a fraction of the stroke count. New auto groups are chosen on
slider changes as well as pen-up; each group fades as a whole, one wave at a
time. A stable prefix of groups is hidden at lower settings and restored on
raising the setting. If no local group can release meaningful space, the
oldest eligible complete gesture is the fallback. The two newest gestures
remain protected even if that makes the requested budget unattainable.
Auto planning is deferred during an active pen gesture (100% restores
immediately); the next fade wave begins after the prior fade finishes.

Reproduction with simulated 27 broad waves, ovals, and hatches:
- 4.2 at 23%, after lowering the slider without drawing again: **0 hidden**.
- 4.3 at 23%: **23 hidden**, 65%: 8 hidden, 100%: all restored; 100 -> 23
  reproduced the identical visible set. This is a synthetic analogue, not
  the exact input history of the user's screenshot.
- W05 from 4.2 deliberately expected no further idle fading after one pen-up
  and Undo to override a low density setting. It is superseded by B03 and B08
  (sequential waves toward the new budget, Undo plus Show all). The other
  ten 4.2 tests passed; the 83 older tests passed and the nine new tests
  passed. See the regression report including W05's actual failure.

```sh
node qa/budget43-node.mjs adaptive43.html
```

[Density QA report](budget-4.3.txt) · [Regression results](regression-4.3.txt).
Actual iPad drawing feel and perceived spatial density remain device QA.

## 4.4 — Smart Strokes (experimental)

[Open 4.4](../adaptive44.html) · [Browser hybrid QA](hybrid.html)

The user's single long serpentine exposed the limit of whole-gesture
protection. The new default "Умни линии" mode gives broad long gestures
arc-length memory units, without clipping any raster circles. The first
split requires path length at least 90% of the short screen side and spatial
extent at least 58%; subsequent units are approximately 42% of the short
side. Compact spirals remain whole even if the path is very long. The
automatic planner makes the oldest available segment of a split gesture
eligible first; the newest two memory units are protected. New plans can
run at segment boundaries and between completed fade waves while the pen
is still down. The manual zone can choose a local section instead. The
older "Цели линии" mode keeps newly drawn gestures whole; previously split
gestures retain their memory units. Undo is always per original pen gesture.

Adjacent equal-opacity units are rendered as one continuous stroke with a
shared live-ink phase. Differently faded adjacent runs have butt joins and
exposed ends remain round. Smoothing state is retained across unit boundaries.
At 100% the segmentation is visually seamless; H02 did observe a small
rasterization difference (16 alpha pixels above a 35-level difference out
of 58,012 ink pixels) when comparing to a completely unsplit version, but
all sampled centerlines stayed opaque. H03 restored the original 4.4 pixel
image exactly after lowering density; H04 Undo preserved the prior pixels.
H01 demonstrated fading during a single never-lifted stroke, while the
end stayed fully visible; H05 showed a compact 10-turn spiral stayed whole.

New tests: 11/11. Prior: 83/83 baseline, 9/9 4.3 density, 10/11 4.2 (W05
intentionally superseded by the sequential budget behavior in 4.3, as above).
Physical iPad Pencil behavior and prolonged session performance remain to verify.
```sh
node qa/hybrid44-node.mjs adaptive44.html
```
[Hybrid QA report](hybrid-4.4.txt) · [Regression results](regression-4.4.txt).

## Stage 1 engine contract

1. Measure the actual spatial footprint of a brush with a resolution-aware occupancy map;
   do not allocate by a stroke's bounding rectangle.
2. Keep the unmodified stroke history separate from visibility. Undo/clear act on history;
   changing density only changes visibility. Raising density recovers eligible older strokes.
3. Recompute visibility deterministically from the current drawing and slider. Active ink stays
   visible. A density change must not mutate history or make an interrupted path discontinuous.
4. Fade in/out by animating towards stable target opacity. Never repeatedly penalize the
   same stroke merely because another animation frame ran.
5. First pass the agreed baseline checks; only then add local creative focus and activity memory.

## Still to verify

- Real Safari/iPad pointer capture, Apple Pencil, two simultaneous touch inputs
  (one drawing and one moving the slider), drag over footer vs. page scrolling,
  safe-area layout, and rotation.
- Perceived density in complex drawings, including filling an eye's nearby region with shading.
  Local focus and semantic grouping are later experimental stages; do not silently implement them
  as part of the baseline.
- Long sessions and memory pressure: 2.3 had a 30,000-segment limit; 3.0 removes that truncation.
  Real-device memory pressure and reload persistence/export are not covered.
- Rendering smoothness, antialiasing and performance on hardware. The test clock and canvas mock
  cannot establish actual FPS, browser layout, or GPU behavior.

Do not mark 3.0 ready only because these simulated tests turn green; device QA remains required.
