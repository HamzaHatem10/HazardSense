"""Turn results/comparison.json into an easy-to-read page: results/comparison.html.

Usage:
    .venv\\Scripts\\python report.py        (or double-click report.cmd, which also opens it)

compare.py writes comparison.json and comparison.md and then calls this automatically.
The page is a single self-contained HTML file (no internet needed), so it can be opened from
the folder, attached to an email or screenshotted for the report.

By default the page compares the original model with the newest one (original -> round 2). Set
SHOW = "all" below to show every model side by side (original -> round 1 -> round 2).
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
RESULTS = ROOT / "results"
SRC = RESULTS / "comparison.json"
OUT = RESULTS / "comparison.html"

# Plain-language names and what each class means (same wording as the web app).
CLASS_INFO = {
    "Fall-Detected": ("Fall detected", "A person who has fallen to the ground"),
    "Gloves": ("Gloves", "Worker wearing gloves"),
    "Goggles": ("Goggles", "Worker wearing safety goggles"),
    "Hardhat": ("Helmet", "Worker wearing a hard hat"),
    "Mask": ("Mask", "Worker wearing a face mask"),
    "NO-Gloves": ("No gloves", "Bare hands where gloves are required"),
    "NO-Goggles": ("No goggles", "Eyes without safety goggles"),
    "NO-Hardhat": ("No helmet", "Head without a hard hat (raises an alert in the app)"),
    "NO-Mask": ("No mask", "Face without a mask"),
    "NO-Safety Vest": ("No vest", "Worker without a hi-vis vest (raises an alert in the app)"),
    "No_Harness": ("No harness", "Working at height without a harness"),
    "Person": ("Worker", "A person anywhere in the frame"),
    "Safety Vest": ("Vest", "Worker wearing a hi-vis vest"),
}

TEMPLATE = r"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>HazardSense model results</title>
<style>
/* Series colours: categorical slots 2 (orange), 3 (aqua), 1 (blue) of the validated palette;
   the three pass colour-blind separation as a set in light and dark mode. */
.viz-root {
  color-scheme: light;
  --page: #f9f9f9; --surface-1: #ffffff;
  --text-primary: #191919; --text-secondary: #666666;
  --grid: #e7e7e7; --axis: #c2c2c2; --border: rgba(11,11,11,0.10);
  --m0: #f47230; --m1: #00b894; --m2: #257de0;
  --up: #006c10; --down: #dc3c3d; --wash: rgba(37,125,224,0.07);
}
@media (prefers-color-scheme: dark) {
  :root:where(:not([data-theme="light"])) .viz-root {
    color-scheme: dark;
    --page: #0b0b0b; --surface-1: #191919;
    --text-primary: #efefef; --text-secondary: #9c9c9c;
    --grid: #303030; --axis: #474747; --border: rgba(255,255,255,0.10);
    --m0: #e76624; --m1: #00a888; --m2: #338ced;
    --up: #53c556; --down: #eb6263; --wash: rgba(51,140,237,0.10);
  }
}
:root[data-theme="dark"] .viz-root {
  color-scheme: dark;
  --page: #0b0b0b; --surface-1: #191919;
  --text-primary: #efefef; --text-secondary: #9c9c9c;
  --grid: #303030; --axis: #474747; --border: rgba(255,255,255,0.10);
  --m0: #e76624; --m1: #00a888; --m2: #338ced;
  --up: #53c556; --down: #eb6263; --wash: rgba(51,140,237,0.10);
}
* { box-sizing: border-box; }
body { margin: 0; }
.viz-root { background: var(--page); color: var(--text-primary); min-height: 100vh;
  font: 14px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif; padding: 32px 20px 48px; }
.wrap { max-width: 1040px; margin: 0 auto; display: flex; flex-direction: column; gap: 20px; }
h1 { font-size: 24px; line-height: 1.25; margin: 0; font-weight: 650; }
h2 { font-size: 16px; margin: 0 0 4px; font-weight: 650; }
.sub, .note { color: var(--text-secondary); margin: 4px 0 0; }
.note { font-size: 13px; }
.card { background: var(--surface-1); border: 1px solid var(--border); border-radius: 10px; padding: 18px 20px; }
.toolbar { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }
.seg { display: inline-flex; padding: 3px; border-radius: 8px; border: 1px solid var(--border); background: var(--surface-1); }
.seg button { font: inherit; font-size: 13px; border: 0; background: transparent; color: var(--text-secondary);
  padding: 6px 12px; border-radius: 6px; cursor: pointer; }
.seg button[aria-pressed="true"] { background: var(--text-primary); color: var(--surface-1); font-weight: 600; }
.tiles { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; }
@media (max-width: 760px) { .tiles { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
.tile { background: var(--surface-1); border: 1px solid var(--border); border-radius: 10px; padding: 14px 16px; }
.tile .k { color: var(--text-secondary); font-size: 13px; }
.tile .v { font-size: 30px; font-weight: 650; line-height: 1.2; margin-top: 2px; }
.tile .d { font-size: 13px; margin-top: 2px; }
.tile .steps { margin-top: 8px; display: flex; flex-direction: column; gap: 2px; font-size: 12px; }
.tile .steps div { display: flex; justify-content: space-between; gap: 8px; }
.tile .steps span:first-child { color: var(--text-secondary); display: inline-flex; align-items: center; gap: 6px; }
.tile .x { color: var(--text-secondary); font-size: 12px; margin-top: 6px; }
.up { color: var(--up); font-weight: 600; } .down { color: var(--down); font-weight: 600; } .flat { color: var(--text-secondary); }
.legend { display: flex; gap: 16px; flex-wrap: wrap; color: var(--text-secondary); font-size: 13px; margin: 8px 0 4px; }
.legend span { display: inline-flex; align-items: center; gap: 6px; }
.dot { width: 10px; height: 10px; border-radius: 50%; display: inline-block; flex: none; }
svg text { font-family: system-ui, -apple-system, "Segoe UI", sans-serif; }
.chart { position: relative; }
.tip { position: absolute; pointer-events: none; background: var(--surface-1); color: var(--text-primary);
  border: 1px solid var(--border); border-radius: 8px; padding: 8px 10px; font-size: 13px;
  box-shadow: 0 4px 16px rgba(0,0,0,0.15); min-width: 210px; display: none; z-index: 2; }
.tip b { display: block; margin-bottom: 2px; }
.tip .row { display: flex; justify-content: space-between; gap: 12px; }
.tip .row span:first-child { display: inline-flex; align-items: center; gap: 6px; }
.tip .desc { color: var(--text-secondary); font-size: 12px; margin-top: 4px; }
table { width: 100%; border-collapse: collapse; font-size: 13px; }
th, td { text-align: left; padding: 7px 8px; border-bottom: 1px solid var(--grid); }
th { color: var(--text-secondary); font-weight: 600; }
td.n, th.n { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
details summary { cursor: pointer; font-weight: 600; }
ul { margin: 6px 0 0; padding-left: 20px; } li { margin: 4px 0; }
.callouts { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
@media (max-width: 760px) { .callouts { grid-template-columns: 1fr; } }
@media print { .seg, .tip { display: none !important; } .viz-root { background: #fff; } }
</style>
</head>
<body>
<div class="viz-root"><div class="wrap">

<header>
  <h1 id="title">Safety model results</h1>
  <p class="sub" id="subtitle"></p>
</header>

<div class="toolbar">
  <div class="seg" role="group" aria-label="Which test images" id="splitSeg"></div>
  <span class="note" id="splitNote"></span>
</div>

<section class="tiles" id="tiles" aria-label="Overall scores"></section>

<section class="card">
  <h2>Score for each item the model detects</h2>
  <p class="note">AP@0.5 per class: how well the model finds that item and boxes it correctly (higher is better).
    Hover a row for details. Sorted from best to worst for the newest model.</p>
  <div class="legend" id="legend" aria-hidden="true"></div>
  <div class="chart" id="chart"><div class="tip" id="tip" role="status"></div></div>
  <p class="note" id="missing"></p>
</section>

<section class="callouts" id="callouts"></section>

<section class="card">
  <details>
    <summary>Table view (all numbers)</summary>
    <div style="overflow-x:auto;margin-top:10px"><table id="table"></table></div>
  </details>
</section>

<section class="card">
  <h2>How to read these numbers</h2>
  <ul>
    <li><b>mAP@0.5</b> (the main score): for every class, a detection counts as correct when it has the
      right class and its box overlaps the true box by at least half (IoU &ge; 0.5). Each class gets an
      average-precision score that rewards finding the items <i>and</i> avoiding false alarms; mAP is the
      average over all classes. It is a quality score out of 100, not "percent of guesses right".</li>
    <li><b>mAP@0.5:0.95</b>: the same, but averaged over stricter overlap requirements (50% up to 95%), so
      it rewards tightly fitting boxes. It is always lower.</li>
    <li><b>Precision</b>: when the model says it found something, how often it is right.
      <b>Recall</b>: of everything really there, how much it found.</li>
    <li><b>Change</b> columns: points gained or lost compared with the model before it.</li>
  </ul>
</section>

<section class="card">
  <h2>Caveats</h2>
  <ul id="caveats"></ul>
</section>

</div></div>

<script id="data" type="application/json">__DATA__</script>
<script>
const DATA = JSON.parse(document.getElementById('data').textContent);
const INFO = DATA.classInfo;
const keys = Object.keys(DATA.splits);
const MODELS = DATA.modelNames;                       // oldest first
const LAST = MODELS.length - 1;
const LBL = (m) => DATA.modelShort[m] || m;
// colour follows the model: original = orange, round 1 = aqua, newest = blue
const COLOR = MODELS.length > 2 ? ['var(--m0)', 'var(--m1)', 'var(--m2)'] : ['var(--m0)', 'var(--m2)'];
// Middle models are drawn as rings on top, so they stay visible when their score equals the newest one.
const RING = (i) => i > 0 && i < LAST;
let current = keys[0];

const pct = (v, d = 1) => (v * 100).toFixed(d) + '%';
const pts = (v) => (v >= 0 ? '+' : '−') + Math.abs(v * 100).toFixed(1);
const delta = (v, suffix = ' pts') => {
  if (Math.abs(v) < 0.0005) return '<span class="flat">no change</span>';
  return v > 0 ? `<span class="up">▲ ${pts(v)}${suffix}</span>` : `<span class="down">▼ ${pts(v)}${suffix}</span>`;
};
const nice = (c) => (INFO[c] ? INFO[c][0] : c);
const dot = (i) => RING(i)
  ? `<i class="dot" style="border:2.5px solid ${COLOR[i]};background:transparent"></i>`
  : `<i class="dot" style="background:${COLOR[i]}"></i>`;

document.getElementById('title').textContent =
  'Safety model results: ' + MODELS.map((m) => LBL(m).replace(/^Original$/, 'original').replace(/^Round/, 'round')).join(' → ');
document.title = 'HazardSense model results: ' + MODELS.map(LBL).join(' → ');
document.getElementById('subtitle').textContent = (DATA.rounds >= 3
  ? `Fine-tuned in three rounds: first on two Kaggle PPE datasets, then after adding Ultralytics Construction-PPE ` +
    `for more vest examples, then (${DATA.trainedEpochs} more epochs) after adding two face-mask datasets and a ` +
    `second vest dataset. `
  : DATA.round2
  ? `Fine-tuned in two rounds: first on two Kaggle PPE datasets, then ${DATA.trainedEpochs} more epochs after adding ` +
    `Ultralytics Construction-PPE for more vest examples. `
  : `Fine-tuned for ${DATA.trainedEpochs} epochs on two Kaggle PPE datasets. `) +
  `Evaluated ${DATA.evaluated} on held-out test images that no model trained on.`;
document.getElementById('legend').innerHTML =
  MODELS.map((m, i) => `<span>${dot(i)}${LBL(m)}</span>`).join('');

const seg = document.getElementById('splitSeg');
keys.forEach((k) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = DATA.splits[k].short;
  b.onclick = () => { current = k; render(); };
  seg.appendChild(b);
});

function render() {
  const split = DATA.splits[current];
  [...seg.children].forEach((b, i) => b.setAttribute('aria-pressed', String(keys[i] === current)));
  document.getElementById('splitNote').textContent = `${split.title} · ${split.images.toLocaleString()} images`;
  const ms = MODELS.map((m) => split.models[m]);
  const last = ms[LAST], prev = ms[LAST - 1];

  // ---- headline tiles: newest value big, then every model's value with its step change
  const tiles = [
    ['Overall score (mAP@0.5)', 'mAP50', 'The main detection score'],
    ['Strict score (mAP@0.5:0.95)', 'mAP50_95', 'Rewards tightly fitting boxes'],
    ['Precision', 'precision', 'Detections that were right'],
    ['Recall', 'recall', 'Real items that were found'],
  ];
  document.getElementById('tiles').innerHTML = tiles.map(([k, m, x]) => `
    <div class="tile"><div class="k">${k}</div><div class="v">${pct(last[m])}</div>
    <div class="d">${delta(last[m] - prev[m])} <span class="note">vs ${LBL(MODELS[LAST - 1])}</span></div>
    <div class="steps">${ms.map((s, i) => `<div><span>${dot(i)}${LBL(MODELS[i])}</span><span>${pct(s[m])}${
      i ? ` &nbsp;${delta(s[m] - ms[i - 1][m], '')}` : ''}</span></div>`).join('')}</div>
    <div class="x">${x}</div></div>`).join('');

  // ---- per-class rows (classes every model was scored on)
  const rows = Object.keys(last.per_class_ap50)
    .filter((c) => ms.every((s) => c in s.per_class_ap50))
    .map((c) => ({ c, v: ms.map((s) => s.per_class_ap50[c]) }))
    .sort((p, q) => q.v[LAST] - p.v[LAST]);
  drawChart(rows);

  const miss = Object.keys(INFO).filter((c) => !rows.some((r) => r.c === c)).map(nice);
  document.getElementById('missing').textContent = miss.length
    ? `Not scored on these images (no labelled examples): ${miss.join(', ')}.` : '';

  // ---- callouts
  const li = (r, v) => `<li><b>${nice(r.c)}</b> — ${v}</li>`;
  const path = (r) => r.v.map((x) => pct(x)).join(' → ');
  const best = rows.slice(0, 3);
  const gains = [...rows].sort((p, q) => (q.v[LAST] - q.v[0]) - (p.v[LAST] - p.v[0])).slice(0, 3);
  const below = rows.filter((r) => r.v[LAST] < 0.8).sort((p, q) => p.v[LAST] - q.v[LAST]);
  const weakest = (below.length ? below : rows.slice(-3).reverse()).slice(0, 4);
  document.getElementById('callouts').innerHTML = `
    <div class="card"><h2>Strongest (${LBL(MODELS[LAST])})</h2><ul>${best.map((r) => li(r, pct(r.v[LAST]))).join('')}</ul></div>
    <div class="card"><h2>Biggest gains since the original</h2><ul>${gains.map((r) => li(r, `${path(r)} (${pts(r.v[LAST] - r.v[0])} pts)`)).join('')}</ul></div>
    <div class="card"><h2>${below.length ? 'Still below 80%' : 'Weakest'}</h2><ul>${weakest.map((r) => li(r, path(r))).join('')}</ul></div>`;

  // ---- table: every model, then the change at each step
  const stepHead = MODELS.slice(1).map((m, i) => `<th class="n">${LBL(m)} vs ${LBL(MODELS[i])}</th>`).join('');
  const cells = (vals) => vals.map((v, i) => `<td class="n">${i === LAST ? `<b>${pct(v)}</b>` : pct(v)}</td>`).join('') +
    vals.slice(1).map((v, i) => `<td class="n">${pts(v - vals[i])}</td>`).join('');
  document.getElementById('table').innerHTML =
    `<thead><tr><th>Class</th><th>Meaning</th>${MODELS.map((m) => `<th class="n">${LBL(m)}</th>`).join('')}${stepHead}</tr></thead><tbody>` +
    [['mAP@0.5 (overall)', 'mAP50'], ['mAP@0.5:0.95', 'mAP50_95'], ['Precision', 'precision'], ['Recall', 'recall']]
      .map(([l, m]) => `<tr><td><b>${l}</b></td><td></td>${cells(ms.map((s) => s[m]))}</tr>`).join('') +
    rows.map((r) => `<tr><td>${nice(r.c)}</td><td class="note">${INFO[r.c] ? INFO[r.c][1] : ''}</td>${cells(r.v)}</tr>`).join('') +
    `<tr><td>Speed (ms / image)</td><td class="note">GPU inference time</td>${ms.map((s) => `<td class="n">${s.ms_per_image.toFixed(1)}</td>`).join('')}${MODELS.slice(1).map(() => '<td></td>').join('')}</tr></tbody>`;

  document.getElementById('caveats').innerHTML = DATA.caveats.map((c) => `<li>${c}</li>`).join('');
}

function drawChart(rows) {
  const host = document.getElementById('chart');
  const tip = document.getElementById('tip');
  host.querySelector('svg')?.remove();
  tip.style.display = 'none';
  // Drawn at the panel's real pixel width so text stays at its true size.
  const steps = MODELS.length - 1;
  const W = Math.max(440, Math.round(host.clientWidth)), rowH = 36, top = 30, left = 118;
  const right = 72 + 64 * steps;                     // newest value + one change column per step
  const H = top + rows.length * rowH + 8;
  const x = (v) => left + v * (W - left - right);
  const NS = 'http://www.w3.org/2000/svg';
  const el = (n, a, parent) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); (parent || svg).appendChild(e); return e; };
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.setAttribute('width', W);
  svg.setAttribute('height', H);
  svg.style.display = 'block';
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', `Per-class AP@0.5 for ${MODELS.map(LBL).join(', ')}. The table view below has every value.`);

  // grid + axis ticks (recessive)
  [0, 0.25, 0.5, 0.75, 1].forEach((t) => {
    el('line', { x1: x(t), x2: x(t), y1: top - 6, y2: H - 8, stroke: t === 0 ? 'var(--axis)' : 'var(--grid)', 'stroke-width': 1 });
    const tx = el('text', { x: x(t), y: top - 12, 'text-anchor': 'middle', 'font-size': 11, fill: 'var(--text-secondary)' });
    tx.textContent = `${t * 100}%`;
  });
  const colX = (j) => W - right + 22 + (j === 0 ? 0 : 50 + 64 * (j - 1));  // j=0 value, j>=1 step changes
  const head = (j, t) => { const h = el('text', { x: colX(j), y: top - 12, 'font-size': 11, fill: 'var(--text-secondary)' }); h.textContent = t; };
  const tiny = (m) => LBL(m).replace('Round ', 'R').replace('Original', 'orig').replace('Fine-tuned', 'tuned');
  head(0, LBL(MODELS[LAST]));
  MODELS.slice(1).forEach((m, i) => head(i + 1, steps > 1 ? `${tiny(m)} vs ${tiny(MODELS[i])}` : 'change'));

  rows.forEach((r, i) => {
    const cy = top + i * rowH + rowH / 2;
    const g = el('g', {});
    const hit = el('rect', { x: 0, y: cy - rowH / 2, width: W, height: rowH, fill: 'transparent' }, g);
    const lbl = el('text', { x: left - 12, y: cy + 4, 'text-anchor': 'end', 'font-size': 13, fill: 'var(--text-primary)' }, g);
    lbl.textContent = nice(r.c);
    el('line', { x1: x(Math.min(...r.v)), x2: x(Math.max(...r.v)), y1: cy, y2: cy, stroke: 'var(--axis)', 'stroke-width': 2, 'stroke-linecap': 'round' }, g);
    r.v.forEach((v, j) => { if (!RING(j)) el('circle', { cx: x(v), cy, r: j === LAST ? 6.5 : 5.5, fill: COLOR[j], stroke: 'var(--surface-1)', 'stroke-width': 2 }, g); });
    r.v.forEach((v, j) => { if (RING(j)) el('circle', { cx: x(v), cy, r: 8, fill: 'none', stroke: COLOR[j], 'stroke-width': 2.5 }, g); });
    const val = el('text', { x: colX(0), y: cy + 4, 'font-size': 13, 'font-weight': 600, fill: 'var(--text-primary)' }, g);
    val.textContent = pct(r.v[LAST]);
    r.v.slice(1).forEach((v, j) => {
      const d = v - r.v[j];
      const t = el('text', { x: colX(j + 1), y: cy + 4, 'font-size': 12, fill: Math.abs(d) < 0.0005 ? 'var(--text-secondary)' : d > 0 ? 'var(--up)' : 'var(--down)' }, g);
      t.textContent = Math.abs(d) < 0.0005 ? '±0' : (d > 0 ? '▲' : '▼') + Math.abs(d * 100).toFixed(1);
    });

    const show = (ev) => {
      hit.setAttribute('fill', 'var(--wash)');
      tip.innerHTML = `<b>${nice(r.c)}</b>` +
        r.v.map((v, j) => `<div class="row"><span>${dot(j)} ${LBL(MODELS[j])}</span><span>${j === LAST ? `<b style="display:inline">${pct(v)}</b>` : pct(v)}${
          j ? ` &nbsp;${delta(v - r.v[j - 1], '')}` : ''}</span></div>`).join('') +
        `<div class="desc">${INFO[r.c] ? INFO[r.c][1] : ''} · model class "${r.c}"</div>`;
      tip.style.display = 'block';
      const box = host.getBoundingClientRect();
      const px = ev.clientX - box.left, py = ev.clientY - box.top;
      const tw = tip.offsetWidth;
      tip.style.left = Math.min(Math.max(8, px + 14), box.width - tw - 8) + 'px';
      tip.style.top = (py + 16) + 'px';
    };
    g.addEventListener('mousemove', show);
    g.addEventListener('mouseleave', () => { hit.setAttribute('fill', 'transparent'); tip.style.display = 'none'; });
  });
  host.insertBefore(svg, tip);
}

render();
let resizeTimer;
window.addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(render, 120); });
</script>
</body>
</html>
"""

CAVEATS = [
    "Most test images come from the Roboflow <i>PPE Combined</i> dataset. An earlier version of it was used to "
    "train the original SafetyVision model, and it shares a source with the fine-tuning data, so scores on the "
    "whole test split are in-domain and likely higher than on real site footage.",
    "The “new source only” view (aiotthien dataset) is the fairer check of real-world behaviour, but it is "
    "small (185 images) and only labels some classes.",
    "<i>No harness</i> has no examples in either dataset, so it is never scored.",
    "Colour bias: vests in the training photos are mostly orange/red, so bright red or orange clothing can be "
    "mistaken for a vest (seen in webcam testing).",
]
NO_VEST_CAVEAT = (
    "<i>No vest</i> on the whole test split stays low partly because of the test labels: the fine-tuned models "
    "find most labelled no-vest workers (round 2: 77%), but they also mark people as no-vest that the labels don't "
    "include. Spot checks showed some of those are real mistakes and some are unvested people the labels missed."
)
CPPE_CAVEAT = (
    "The “Construction-PPE” view uses that dataset's 200 validation images, which round 2 never trained on. "
    "It is the only new-source view with vest-missing labels, but it is small, some of its images are "
    "AI-generated, and it has no mask, fall or harness labels. Round 2 trained on the rest of Construction-PPE, "
    "so this view is closer to its training data than to the original model's."
)

SHORT = {"all": "Whole test split", "aiot": "New source only", "cppe": "Construction-PPE",
         "ndomalau": "ndomalau PPE", "masks": "Face masks"}
MODEL_SHORT = {
    "Original SafetyVision v2": "Original",
    "Fine-tuned (HazardSense)": "Fine-tuned",
    "Fine-tuned round 1": "Round 1",
    "Fine-tuned round 2": "Round 2",
    "Fine-tuned round 3": "Round 3",
}
NEW_VIEWS_CAVEAT = (
    "The “ndomalau PPE” and “Face masks” views are held-out parts of datasets that round 3 trained on "
    "(the other parts), so they favour round 3 over the earlier models. The face-mask photos only label "
    "faces, not workers, helmets or vests."
)


# Which models the page shows. "first_last": the original and the newest model only (round 1 stays
# in comparison.json / comparison.md). "all": every model, original -> round 1 -> round 2.
SHOW = "first_last"


def build(src: Path = SRC, out: Path = OUT, show: str = SHOW) -> Path:
    data = json.loads(src.read_text(encoding="utf-8-sig"))  # -sig: tolerate a BOM from Windows editors
    first = next(iter(data["splits"].values()))
    names = list(first["models"])
    round2 = "Fine-tuned round 2" in names
    data["rounds"] = len(names) - 1
    if show == "first_last" and len(names) > 2:
        names = [names[0], names[-1]]
        for split in data["splits"].values():
            split["models"] = {n: split["models"][n] for n in names}
    data["modelNames"] = names
    data["modelShort"] = MODEL_SHORT
    data["classInfo"] = CLASS_INFO
    data["round2"] = round2
    data["caveats"] = (CAVEATS + ([NO_VEST_CAVEAT] if round2 else []) + ([CPPE_CAVEAT] if "cppe" in data["splits"] else [])
                       + ([NEW_VIEWS_CAVEAT] if {"ndomalau", "masks"} & set(data["splits"]) else []))
    data.setdefault("evaluated", _evaluated_date())
    for key, split in data["splits"].items():
        split["short"] = SHORT.get(key, split["title"])
    payload = json.dumps(data).replace("</", "<\\/")
    out.write_text(TEMPLATE.replace("__DATA__", payload), encoding="utf-8")
    return out


def _evaluated_date() -> str:
    """The evaluation date written in comparison.md ("Evaluated 2026-12-05 20:12 ...")."""
    md = RESULTS / "comparison.md"
    try:
        for line in md.read_text(encoding="utf-8").splitlines():
            if line.startswith("Evaluated "):
                return " ".join(line.split()[1:3])
    except OSError:
        pass
    return "(date unknown)"


if __name__ == "__main__":
    if not SRC.exists():
        sys.exit(f"{SRC} not found: run compare.cmd first")
    print(f"wrote {build()}")
