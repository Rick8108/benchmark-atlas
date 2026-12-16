<div align="center">

# Benchmark Atlas

**Every public model evaluation in one desktop app. Read the raw scores — or define the composite ranking yourself.**

[![Release](https://img.shields.io/github/v/release/Rick8108/benchmark-atlas?style=for-the-badge&label=release&color=0f172a&logo=github&logoColor=white)](https://github.com/Rick8108/benchmark-atlas/releases)
[![License](https://img.shields.io/github/license/Rick8108/benchmark-atlas?style=for-the-badge&color=22c55e&logo=opensourceinitiative&logoColor=white)](LICENSE)
[![Platform](https://img.shields.io/badge/platform-Windows%20%7C%20Ubuntu%2024.04-0ea5e9?style=for-the-badge&logo=linux&logoColor=white)](#install)
[![Stack](https://img.shields.io/badge/stack-Rust%20%C2%B7%20Tauri%202%20%C2%B7%20React%2019-dea584?style=for-the-badge&logo=rust&logoColor=white)](#build-from-source)
[![i18n](https://img.shields.io/badge/i18n-English%20%7C%20%E7%AE%80%E4%BD%93%E4%B8%AD%E6%96%87-8b5cf6?style=for-the-badge)](#bilingual-interface)

[简体中文](README.md) · **English**

</div>

I built Atlas because I no longer trust Artificial Analysis. As I see it, it has tilted wholesale toward the closed-source camp and lost its credibility as a neutral referee between open and closed models.

But benchmarks still matter.

If I just published another leaderboard and decided for everyone how much math counts, how much coding counts, and what an untaken test is worth, you would have to trust me instead. So Atlas puts those choices in a first-run dialog. Take the recommended weights, or change them and watch the ranking update. Every number traces back to the original leaderboard.

[Windows installer](https://github.com/Rick8108/benchmark-atlas/releases/download/v1.2.0/Atlas_1.2.0_x64-setup.exe) · [Windows portable](https://github.com/Rick8108/benchmark-atlas/releases/download/v1.2.0/Atlas-1.2.0-win64-portable.zip) · [Ubuntu 24.04](https://github.com/Rick8108/benchmark-atlas/releases/download/v1.2.0/benchmark-atlas_1.2.0_amd64.deb) · [Install guide](#install) · [Sources](#evaluation-sources) · [Build from source](#build-from-source) · [MIT](LICENSE)

![Atlas overview: composite ranking, benchmark results and coverage](docs/screenshots/en/overview-light.png)

## One snapshot, five rankings

In the bundled [December 15, 2026 snapshot (UTC)](data/store.json), DeepSeek V4.1 Flash 1214 has four scores: LiveBench 2.0, AI Coding Daily, Terminal-Bench 4.1 and DesignArena. Together they account for 65% of the recommended weight. The other three — GPQA Diamond, FrontierMath and ARC-AGI-2 — have no record for this version yet.

Keep the same snapshot, the same weights and the same per-benchmark scoring, and change only how missing scores are handled. The scores and the order both move:

| Missing-score handling | Flash 1214 (4/7) | Flash 1017 (7/7) | Qualified models |
| --- | ---: | ---: | ---: |
| Empirical-Bayes shrinkage (recommended) | 54.9 · #16 | 52.4 · #20 | 31 |
| Renormalize by covered weight | 57.2 · #16 | 53.2 · #20 | 31 |
| Fixed score for missing, 40 here | 51.2 · #19 | 53.2 · #17 | 31 |
| Count missing as zero | 37.2 · #26 | 53.2 · #14 | 31 |
| Full coverage only | Not qualified | 53.2 · #10 | 11 |

Under the recommended empirical-Bayes shrinkage, `1214` is not handed an arbitrary score for its three missing tests. Atlas computes a weighted observed mean from what the model has taken, then shrinks it toward the cross-benchmark median baseline with prior weight 30: less coverage means more shrinkage, and below 65% coverage a quadratic penalty applies to the gap. `1017` covers all seven tests, so its score stays at the observed mean.

That is why I read a leaderboard in two steps: first check which tests two models both took, then check how far apart they are.

## How Atlas Analysis works

On first launch, click "Save and start" to accept the recommended settings. You can change them later in Settings → Composite Index Formula; saving recalculates the overview immediately without refetching data. To go back to defaults, click "Restore recommended defaults" and then "Save settings". The "Equal weights" button next to the weights sets all seven benchmarks to the same weight.

![Composite index settings: scoring mode, missing scores, seven weights and qualification thresholds](docs/screenshots/en/settings.png)

| Benchmark | What it measures | Recommended weight |
| --- | --- | ---: |
| LiveBench 2.0 | Reasoning, coding and other tasks across a regularly refreshed question set | 15% |
| GPQA Diamond | Graduate-level physics, chemistry and biology questions | 10% |
| FrontierMath | Research-level mathematical reasoning | 13% |
| ARC-AGI-2 | Inducing rules from a few examples and applying them to new tasks | 12% |
| AI Coding Daily | Writing code, finding bugs and iterating in real repositories | 20% |
| Vals Terminal-Bench 4.1 | Using tools in a terminal to configure, compile and debug | 15% |
| DesignArena · HTML Game Dev | Blind pairwise comparison of HTML game implementation and feel | 15% |

**Per-benchmark score first.** When one model has several configurations on a leaderboard, Atlas takes the row with the highest raw score. The default is the robust standard score:

1. Sort every scored model on that leaderboard in the higher-is-better direction and use the median as the center.
2. Measure spread with median absolute deviation: `scale = 1.4826 × MAD`. If MAD is 0, fall back to `IQR ÷ 1.349`, then to the population standard deviation; if it is still 0 (everyone tied), assign 50 points to all.
3. `z = clip((score − median) ÷ scale, −3, 3)`, and the benchmark score = `clip(50 + 15 × z, 0, 100)`. 50 is the leaderboard median; 15 points above or below is roughly one robust standard deviation.

This keeps outliers from flattening the top of the scale and stops the absolute units of the leaderboard from dominating. DesignArena, for example, ranks by Elo, while Atlas's robust score uses the blind win rate. You can also switch to "rank percentile" or "score relative to leader".

**Then the composite.** By default a model needs at least 4 benchmarks and at least 65% of the total weight to qualify. Each benchmark contributes only the model's best raw-scoring row; ties share a rank. The recommended formula is:

`Σ(benchmark score × weight) ÷ covered weight` (renormalized by covered weight)

or, with empirical-Bayes shrinkage:

`(Σ(benchmark score × weight) + 30 × median baseline) ÷ (covered weight + 30) − low-coverage penalty`

where the low-coverage penalty = `18 × max(0, (65% − weight coverage) ÷ 65%)²`. Above 65% coverage the penalty is 0, but scores still shrink toward the median baseline by the prior weight. Hovering a score in the overview shows the observed mean, prior mean, confidence and actual penalty — missing-score handling always leaves a trace.

The other missing-score modes remain available: `renormalize by covered weight` (no imputation, not counted in the denominator), `count missing as zero`, `fixed score for missing` (default 40), and `full coverage only`. All seven weights are editable; a weight of `0` drops that benchmark, and on save the remaining weights are rescaled to total 100%.

**Tie bands and shared-benchmark dominance.** The recommended settings treat models within 1.5 composite points as tied. Within a tie band, look at shared benchmarks first: if A is strictly higher than B on every benchmark they both took, A ranks ahead; otherwise order by composite score, coverage, shared-benchmark net wins and name. Setting the tie tolerance to 0 disables the rule and only exactly equal scores tie. Setting "ordering within tie bands" to "composite score and coverage first" orders only by score and coverage. Because of within-band reordering, a model with a score up to 1 point lower may appear ahead; the table tooltip explains which tie band it belongs to. For a strict score ordering, set the tolerance to 0.

The overview can filter for "open weights" and "full coverage". Scroll down to see what each benchmark measures and why it has its recommended weight. The "Shared-benchmark head-to-head" panel on the Compare page only counts benchmarks both models took, tallying wins per benchmark; with no shared benchmarks it does not force a comparison.

Under the bundled snapshot and default settings (robust standard score + empirical-Bayes missing scores + 1.5-point tie tolerance), 31 models qualify (11 with full coverage, 10 with open weights). GPT-6.3 Astra leads at 66.4 (6/7, 88% weight); Claude Fable 5.2 is second at 65.7 with full 7/7 coverage; GPT-6.2 Astra is third at 65.2 (7/7); GPT-6 Astra is fourth at 64.2 (5/7, 65% weight). Among open-weight models, Kimi K3.1 Pro ranks #12 (57.9, 6/7); DeepSeek V4.1 Flash 1214 ranks #16 (54.9, 4/7); DeepSeek V4.1 Flash 1017 ranks #20 (52.4, 7/7); Grok 4.6 ranks #21 (51.7, 6/7); GPT-6 Luna ranks #26 (51.1, 6/7). These numbers change with syncs and user settings; trust the live data on the overview page.

### Where the scoring logic comes from

Three parts of Atlas's own MIT-licensed code adapt scoring mechanics from open-source projects:

| Mechanism | Source project | License |
| --- | --- | --- |
| Median / MAD robust standard score, ±3 clipping, 1.5-point tie tolerance, shared-benchmark dominance layers, pairwise net wins, equal weights | [781316853/llm-benchmark](https://github.com/781316853/llm-benchmark) | MIT |
| Empirical-Bayes shrinkage, prior weight 30, 65% confidence threshold, sparse penalty 18, coverage-threshold idea | [sungurerdim/aicodermap](https://github.com/sungurerdim/aicodermap) | MIT |

The MIT copyright notices and full license texts for both projects are in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). The methods and implementation are independently adapted to Atlas's data model and UI, not copied wholesale from another project.

### Picking a model means picking the right row

Suppose I want to know whether an open-weight model can replace the closed model I use. I usually use OpenCode with reasoning effort set to High. Which score should I compare?

In the same snapshot, DeepSeek V4.1 Flash 1214 has four rows on [AI Coding Daily](https://aicodingdaily.com/leaderboard):

| Original rank | Harness | Reasoning effort | Score | Cost per prompt |
| ---: | --- | --- | ---: | ---: |
| 19 | OpenCode | Max | 81.39 | $0.02 |
| 23 | DeepSeek Harness | Max | 79.34 | $0.03 |
| 30 | OpenCode Go | Max | 75.87 | $0.03 |
| 39 | OpenCode | High | 72.56 | $0.02 |

The first and last rows use the same model version, the same harness, and even the same listed cost. One runs at Max effort and the other at High, and the scores differ by **8.83 points**. The composite uses row 19; I should be looking at row 39.

- **Check your own configuration**: open Leaderboards, pick AI Coding Daily, and search for `1214` in the table. "View original leaderboard" takes you back to the publisher.
- **Shortlist models**: open Models, click `+` on up to four cards, then "Compare selected". The Compare page takes each model's best score per benchmark; check the benchmark page for the exact configuration.
- **Verify model versions**: open the profile for `1214`. Even if ARC-AGI-2 has a record for `1017`, Atlas will not lend an older version's score to a newer one.

![Compare models: coverage, scores and ranks side by side](docs/screenshots/en/compare.png)

[Leaderboards](docs/screenshots/en/leaderboards.png) · [Models](docs/screenshots/en/models.png) · [Sync log](docs/screenshots/en/sources.png) · [Dark theme](docs/screenshots/en/overview-dark.png) · [中文截图](docs/screenshots/overview-light.png)

## Bilingual interface

Since v1.2.0, the desktop and web apps support both Simplified Chinese and English:

- First launch follows the system language (`zh-*` shows Chinese, everything else shows English), and the choice is stored locally.
- Switch at any time from the language menu in the top bar or the `中文 / EN` segmented toggle at the bottom of the sidebar. Menus, pages, chart labels, tooltips and backend-supplied explanations update together without a restart.
- The backend API honors `Accept-Language`: with `en` it returns English benchmark descriptions, scoring explanations, notices and error messages; without the header it stays in Chinese.
- Latin text uses Geist Variable and Chinese uses Noto Sans SC Variable, both bundled with the app with no network font dependency. Body and heading weights are heavier throughout so thin strokes do not look harsh on large displays.

## Install

The Windows and Ubuntu packages bundle the UI, the Rust backend and the initial snapshot. Open the app and the leaderboards are there — no browser tab, no developer tooling, no database to configure. Refresh when online; the backend that the desktop shell starts exits with the window.

### Windows 10 / 11 x64

- **[Installer](https://github.com/Rick8108/benchmark-atlas/releases/download/v1.2.0/Atlas_1.2.0_x64-setup.exe)**: double-click to install, then open Atlas from the Start menu. The frameless window moves by dragging the top bar; minimize, maximize and close are at the top right.
- **[Portable](https://github.com/Rick8108/benchmark-atlas/releases/download/v1.2.0/Atlas-1.2.0-win64-portable.zip)**: extract the whole archive, then double-click `Atlas.exe`. Keep `WebView2Loader.dll` in the same folder; copying the EXE alone will fail to start.

If the system lacks the WebView2 Runtime, install Microsoft's [Evergreen Runtime](https://developer.microsoft.com/microsoft-edge/webview2/). It is separate from the DLL shipped in the portable ZIP.

Both builds keep the snapshot `store.json` and personal settings `analysis-settings.json` in `%APPDATA%\com.rick8108.atlas\data\`, preserved across upgrades. The desktop app restores `config/atlas.json` from its embedded copy on every launch; for long-term fetch-rule changes, use the source build or the CLI backend.

### Ubuntu 24.04 amd64

Download the [DEB package](https://github.com/Rick8108/benchmark-atlas/releases/download/v1.2.0/benchmark-atlas_1.2.0_amd64.deb) and the [SHA-256 checksum](https://github.com/Rick8108/benchmark-atlas/releases/download/v1.2.0/benchmark-atlas_1.2.0_amd64.deb.sha256), then run in the download directory:

```bash
sha256sum -c benchmark-atlas_1.2.0_amd64.deb.sha256
sudo apt install ./benchmark-atlas_1.2.0_amd64.deb
```

Open **Atlas** from the applications menu, or run `atlas-desktop`. APT installs GTK 3, WebKit2GTK 4.1 and the Python bindings. The snapshot, personal settings and `desktop-backend.log` live in `~/.local/share/benchmark-atlas/` by default. Uninstall with `sudo apt remove benchmark-atlas`.

> **Network exposure**: the Windows desktop app listens only on a random port on `127.0.0.1`. The Ubuntu desktop app uses a random port, but its backend listens on all IPv4 interfaces; the CLI backend and systemd service default to `0.0.0.0:8080`. The API requires no login: anyone who can reach the port can read data, trigger a sync and change composite settings. Restrict inbound access with a firewall and do not expose it to the public internet.

<details>
<summary>Optional: run the web server or API on its own</summary>

On Windows, build `frontend/dist/` as described in [Build from source](#build-from-source), then run `cargo run --release --locked --manifest-path backend/Cargo.toml` from the repository root. It serves only the web app and API and needs `config/atlas.json`; it is not the `Atlas.exe` in the portable ZIP.

After installing the Ubuntu DEB, pick one of these:

```bash
benchmark-atlas          # foreground, http://127.0.0.1:8080
benchmark-atlas --open   # start and try to open the default browser
sudo systemctl enable --now benchmark-atlas  # persistent service
```

The Ubuntu desktop app and a per-user CLI service share the same data directory; do not let both write at once. systemd uses a separate `/var/lib/benchmark-atlas/` and fetches its own snapshot on first start if missing. All three read `/etc/benchmark-atlas/atlas.json`.

</details>

## Evaluation sources

Atlas does not run evaluations itself. The bundled snapshot covers **24 leaderboards, 628 models and 2,378 score rows**, with 174 models marked open-weight. Counts and rankings change after a sync.

| Source | What it contributes |
| --- | --- |
| [Epoch Capabilities Index](https://epoch.ai/eci) | ECI capability index, 95% confidence intervals, open-weight status |
| [Epoch Benchmarking Hub](https://epoch.ai/benchmarks) | GPQA Diamond, FrontierMath, HLE, SimpleBench, SWE-bench Verified, CursorBench, SciCode, MirrorCode, Terminal-Bench, OSWorld 2.0, DeepResearch Bench, GDPval |
| [LiveBench 2.0](https://livebench.ai/) | Per-category scores, publisher-weighted composite, full-suite cost |
| [ARC Prize](https://arcprize.org/leaderboard) | ARC-AGI-1, 2 and 3 Standard model scores, excluding human reference entries |
| [Vals AI](https://www.vals.ai/benchmarks) | Terminal-Bench 4.1, ProgramBench, finance and legal indices |
| [DesignArena](https://intelligence.ai/leaderboard/code/game-dev) | Blind HTML game-dev Elo, win rate and battle count |
| [DualEntry](https://www.dualentry.com/benchmark) | Accounting task accuracy, consistency, per-task and per-run cost |
| [AI Coding Daily](https://aicodingdaily.com/leaderboard) | Coding task score, harness, reasoning effort, cost and duration |

The ninth source is [OpenCode's DeepSeek V4.1 Flash usage page](https://opencode.ai/data/deepseek/deepseek-v4-1-flash). The bundled snapshot holds 76 days of records, charted separately and excluded from capability rankings.

**How fresh is the data?** By default the app syncs every 6 hours while running. If the snapshot is missing or stale at startup, a sync starts too. When one source fails, its last successful data stays in place while the others update normally. Sources → Sync log shows whether each source last succeeded and lets you refresh it individually. Fetch time can differ from the publisher's update time.

**Can costs be compared directly?** LiveBench reports full-suite cost, Vals AI reports per-task cost, and AI Coding Daily bills per prompt. Switching to "cost" or "duration" changes bar lengths but not rankings.

**Why does a model profile's average differ from the composite?** The profile averages relative scores over the benchmarks it has; the Compare radar uses the best relative score within each category. Only the Atlas Analysis on the overview uses the composite formula you confirm in Settings.

## Exporting data

To cite a ranking, **save the data, settings and computed result together**. `/api/export` exports only the snapshot, without personal settings. `store.json` keeps the current snapshot and the log of the last 80 syncs, not 80 historical leaderboards.

These commands target a standalone CLI backend. The desktop app uses a random port; you do not need them for everyday use.

```bash
curl -fsS http://127.0.0.1:8080/api/export -o atlas-snapshot.json
curl -fsS http://127.0.0.1:8080/api/settings/analysis -o atlas-settings.json
curl -fsS http://127.0.0.1:8080/api/overview -o atlas-overview.json
curl -fsS http://127.0.0.1:8080/api/benchmarks/aicodingdaily-coding -o coding.json
```

Add `-H 'Accept-Language: en'` for English payloads.

<details>
<summary>How to verify that two score rows belong to the same model</summary>

In `coding.json`, each row in `rows` has `raw_id` (the source's spelling) and `model_id` (the name Atlas matches across benchmarks). For example, `DeepSeek-V4.1-Flash-1214 (Max)` maps to `deepseek 4 1 flash 1214`, with `Max` stored separately in `effort`. DesignArena's `grogu` maps to `Grok 4.6` via alias rules.

On a single benchmark, when `model_id`, `effort` and `harness` all match, only the highest score is kept. The same three fields are used to match against the previous snapshot. `delta` is this score minus the previous one; a positive `rank_delta` means the rank improved.

Model merging relies on [name rules](backend/src/util.rs) and [configuration](config/atlas.json), so false merges and misses are possible. If you find one, open an issue with the source URL, raw name, model version and the affected score rows. An open-weight tag does not imply commercial or redistribution rights; check the model publisher's license.

</details>

<details>
<summary>HTTP API reference</summary>

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/health`, `/api/status` | Process health, data readiness, sync progress and next run time |
| GET | `/api/meta`, `/api/overview` | Site config, categories and overview data; `analysis` includes formula, per-benchmark scores, tie-band and Bayes diagnostics |
| GET | `/api/benchmarks`, `/api/benchmarks/{id}` | Benchmark summaries and full per-benchmark rows |
| GET | `/api/models`, `/api/models/{id}` | Model profiles and best score per benchmark |
| GET | `/api/sources` | Source status and sync logs |
| GET | `/api/export` | Current snapshot, without run logs or personal settings |
| GET | `/api/settings/analysis` | Recommended defaults, current settings and tunable benchmarks |
| PUT | `/api/settings/analysis` | Submit a settings object shaped like `current` from the GET response |
| POST | `/api/sync` | Trigger a full sync |
| POST | `/api/sources/{id}/sync` | Trigger a single-source sync, e.g. `/api/sources/aicodingdaily/sync` |

Every response supports `Accept-Language: zh` or `en`. Tunable `PUT /api/settings/analysis` fields include `weights`, `scoring` (`robust` / `percentile` / `relative`), `missing_strategy` (`bayes` / `renormalize` / `zero` / `fixed` / `exclude`), `missing_score`, `bayes_prior_weight`, `bayes_conf_threshold`, `bayes_penalty_max`, `tie_tolerance`, `dominance_tiebreak`, `min_benchmarks` and `min_weight_pct`. Invalid weights or out-of-range values return `400`.

A sync request returns `202` when accepted; poll `/api/status` for completion. Only one sync runs at a time; a duplicate request returns `409`. A single-source sync also reschedules the next full sync.

[Route definitions](backend/src/api.rs) · [Response fields](backend/src/models.rs)

</details>

## Build from source

Prepare Rust stable, Node.js 22.12+ and npm. From the repository root:

```bash
npm --prefix frontend ci
npm --prefix frontend run build
cargo test --locked --manifest-path backend/Cargo.toml
cargo run --release --locked --manifest-path backend/Cargo.toml
```

The Rust backend serves the API with Axum and Tokio and hosts `frontend/dist/`. For frontend development, keep the backend running and run `npm --prefix frontend run dev` in another terminal. Vite proxies `/api` to `127.0.0.1:8080` by default.

Frontend fonts are bundled locally through `@fontsource-variable` (Geist Variable and Noto Sans SC Variable); builds do not contact Google Fonts.

### Windows desktop

Build the frontend first, install the [Tauri 2 Windows prerequisites](https://v2.tauri.app/start/prerequisites/), then run:

```powershell
npm --prefix desktop ci
npm --prefix desktop run build      # NSIS installer
# for the executable only, use npm --prefix desktop run build:exe
```

The [Windows desktop shell](desktop/src-tauri/src/main.rs) embeds the frontend, config and `data/store.json` at compile time. With the MinGW/GNU toolchain, the portable package needs `WebView2Loader.dll`. If the project path contains non-ASCII characters and `dlltool` fails, set `$env:CARGO_TARGET_DIR = 'D:\cargo-target'` (or another ASCII-only path) to move Cargo output off the system drive.

### Ubuntu 24.04 amd64

After building the frontend, run from the repository root:

```bash
cargo build --release --locked --manifest-path backend/Cargo.toml
python3 scripts/build_deb.py --binary backend/target/release/benchmark-atlas
python3 scripts/verify_deb.py dist/benchmark-atlas_1.2.0_amd64.deb
```

The [packaging script](scripts/build_deb.py) installs the Rust backend, the [GTK window](packaging/linux/desktop.py) and the frontend into `/opt/benchmark-atlas/`, along with the launcher, menu entry, systemd unit, initial snapshot and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). Release builds use the `x86_64-unknown-linux-musl` target; checksums from a native local build may differ.

<details>
<summary>Configuration, environment variables and source map</summary>

| To change | Start here |
| --- | --- |
| Data versions, sub-benchmarks and model aliases | `sources[].settings` and `model_rules` in [config/atlas.json](config/atlas.json). Restart the service and refresh the affected source. |
| Recommended weights, scoring mode, Bayes parameters or tie tolerance | `analysis` in the same file (`default_scoring`, `default_missing_strategy`, `default_bayes_*`, `default_tie_tolerance`, `default_dominance_tiebreak`). Personal settings live in `analysis-settings.json` in the data directory. |
| English copy | The top-level `en` block in the same file (app copy, categories, benchmark and source names, descriptions and tags). |
| Algorithms and unit tests | [backend/src/analysis.rs](backend/src/analysis.rs): robust standard score, Bayes missing scores, shared-benchmark dominance and tie-band ordering. |
| New sites or site redesigns | [Fetch adapters](backend/src/adapters/) parse each site; the [aggregation layer](backend/src/aggregate.rs) handles dedupe, ranking and profiles. |
| Refresh scheduling and storage | [state.rs](backend/src/state.rs) manages scheduling, per-source progress and snapshot writes. |
| UI | [React components](frontend/src/components/) use [shadcn/ui](frontend/src/components/ui/) primitives. Tailwind theme, light/dark colors and shadows are in [index.css](frontend/src/index.css); bilingual copy and switching are in [i18n.tsx](frontend/src/lib/i18n.tsx); backend payload localization is in [i18n.rs](backend/src/i18n.rs). |
| Packaging | [Ubuntu and Windows workflows](.github/workflows/ci.yml) |

Defaults below apply when running the CLI backend from the repository root. The desktop app, Ubuntu launcher and systemd service override directories or ports.

| Environment variable | Default | Purpose |
| --- | --- | --- |
| `ATLAS_PORT` | `8080` | Listen port; `PORT` is also honored when unset |
| `ATLAS_CONFIG_DIR` | `config` | Directory containing `atlas.json` |
| `ATLAS_DATA_DIR` | `data` | Snapshot, settings and sync log directory |
| `ATLAS_STATIC_DIR` | `frontend/dist` | Web build directory |
| `ATLAS_REFRESH_MINUTES` | `360` | Overrides `refresh_minutes` in config |
| `RUST_LOG` | `benchmark_atlas=info,tower_http=warn` | Log level |

</details>

## License and attribution

Atlas's own code is under the [MIT License](LICENSE). Copyright notices for the MIT projects whose scoring logic was adapted are in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). This license does not cover third-party leaderboard data or trademarks.

Epoch AI's [Epoch Capabilities Index](https://epoch.ai/eci) and [Capabilities & benchmarking](https://epoch.ai/benchmarks) data are under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Atlas applies name merging, deduplication and score conversion to the data. Other data and trademarks belong to their respective publishers; follow each source's terms when citing or redistributing.
