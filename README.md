# Atlas · 模型能力观测站

**Benchmark Atlas** 是一个用 **Rust（Axum）** 编写的基准榜单聚合与可视化项目：后端主动并行抓取全球公开模型评测榜单，统一模型身份、分数与成本口径并保存为本地快照；前端用 **React + Tailwind CSS + shadcn/ui** 把这些数据持续汇总、主动可视化。

**GitHub**：<https://github.com/Rick8108/benchmark-atlas> · **License**：MIT（代码）· 榜单数据归各发布方所有（见文末）

它不生产跑分，也不人工录入任何成绩——页面上看到的每一个数字，都来自公开来源的实时抓取。

---

## 为什么做 Atlas：当榜单不再中立，而 benchmark 还是得看

**痛点很直接：Artificial Analysis 当下已全面倒向闭源阵营，在开源与闭源模型之间丧失了中立性与公信力；但 benchmark 还是得看。**

问题从来不是「看不看榜」，而是「看谁的榜、数据能不能追溯、口径是不是只服务于单一叙事」。Atlas 因此不去做另一张黑盒总榜，而是：

- **回到一手来源**：直接抓取 Epoch AI、LiveBench、ARC Prize、Vals AI、DualEntry、DesignArena、AI Coding Daily、OpenCode 等公开原始页面，不转载二手结论；
- **开源与闭源同一把尺**：同一套模型身份归一、成本字段、开放权重标注与排名规则，不把两者混成一个不可审计的总分；
- **口径透明**：ECI、百分制、总分、Elo 分开展示；成本区分单题 / 单 Prompt / 整套；来源、授权、原始链接逐项可见；
- **连代码、配置、快照和二进制一起开源**：任何人都可以审计、复现、替换数据源或自建部署，不再只依赖某一家商业榜单给出的「结论」。

> **English**: Artificial Analysis has tilted toward the closed-source camp and lost credibility as a neutral benchmark between open and closed models — yet benchmarks still matter. Atlas is an open-source, self-hostable observatory that goes back to primary public sources (Epoch AI, LiveBench, ARC Prize, Vals AI, DualEntry, DesignArena, AI Coding Daily, OpenCode), applies the same model-identity, cost and provenance rules to open and closed models, and keeps every score auditable.

| 总览 · 浅色 | 总览 · 深色 |
| --- | --- |
| ![总览浅色](docs/screenshots/overview-light.png) | ![总览深色](docs/screenshots/overview-dark.png) |

| 榜单库 | 模型对比 |
| --- | --- |
| ![榜单库](docs/screenshots/leaderboards.png) | ![模型对比](docs/screenshots/compare.png) |

| 模型库 | 数据源与抓取日志 |
| --- | --- |
| ![模型库](docs/screenshots/models.png) | ![数据源](docs/screenshots/sources.png) |

> 截图使用当前快照渲染（1600 × 1000 视口）。项目内置的 [data/store.json](data/store.json) 是最近一次基线快照，并会在服务启动后按计划自动刷新。

---

## 下载与安装

本仓库同时托管源码、Windows 可执行文件与 Ubuntu 24.04 安装包，GitHub Releases 页也会附带同样的构建产物。

| 平台 | 文件 | 说明 |
| --- | --- | --- |
| **Ubuntu 24.04 (amd64)** | [dist/benchmark-atlas_1.0.0_amd64.deb](dist/benchmark-atlas_1.0.0_amd64.deb) | 静态 musl 后端 + 预构建前端 + 配置 + 基线快照 + 启动器 + 可选 systemd 服务 |
| **Windows x64** | [bin/benchmark-atlas.exe](bin/benchmark-atlas.exe) | 绿色单文件后端，配合仓库内 `frontend/dist` 启动 |
| **全部源码** | 整个仓库 | Rust（Axum）后端 + React / Tailwind / shadcn 前端 + 配置 + 打包脚本 |

### Ubuntu 24.04 安装 `.deb`

```bash
sudo apt install ./benchmark-atlas_1.0.0_amd64.deb
benchmark-atlas --open          # 启动服务并打开 http://127.0.0.1:8080
```

或者作为常驻系统服务运行（可选）：

```bash
sudo systemctl enable --now benchmark-atlas
# 浏览器打开 http://<服务器地址>:8080
sudo systemctl status benchmark-atlas
```

包内文件与行为：

| 路径 | 说明 |
| --- | --- |
| `/usr/bin/benchmark-atlas` | 启动器：准备数据目录、写入默认环境变量并启动后端；支持 `--open` / `--help` |
| `/usr/lib/benchmark-atlas/benchmark-atlas` | 静态链接的 x86-64 musl 后端（约 9.6 MB，**不依赖 OpenSSL / glibc**） |
| `/usr/lib/benchmark-atlas/frontend/dist/` | 预构建的前端静态资源 |
| `/etc/benchmark-atlas/atlas.json` | 注册表与模型规则配置（Debian conffile，升级时保留你的修改） |
| `/usr/share/benchmark-atlas/seed/store.json` | 首次启动的基线快照 |
| `/lib/systemd/system/benchmark-atlas.service` | 可选 systemd 服务（`DynamicUser` + `StateDirectory`，数据写入 `/var/lib/benchmark-atlas`） |
| `/usr/share/doc/benchmark-atlas/` | `README.md`、`LICENSE`、`copyright` |

普通用户运行 `benchmark-atlas` 时，快照与日志保存在 `${XDG_DATA_HOME:-~/.local/share}/benchmark-atlas/`；systemd 服务模式保存在 `/var/lib/benchmark-atlas/`。可用 `ATLAS_PORT=9090 benchmark-atlas` 改端口。

卸载：`sudo apt remove benchmark-atlas`（systemd 数据目录 `/var/lib/benchmark-atlas` 保留；彻底清理可再手动删除）。

> `.deb` 由仓库内 [scripts/build_deb.py](scripts/build_deb.py) 生成，不依赖 `dpkg-deb`；GitHub Actions 会在原生 `ubuntu-24.04` runner 上重新构建并执行安装冒烟测试。
>
> 本地交叉构建 Linux 二进制（Windows 上）：安装 `x86_64-unknown-linux-musl` target 与 `zig` / `cargo-zigbuild` 后运行
> `cargo zigbuild --release --target x86_64-unknown-linux-musl --manifest-path backend/Cargo.toml`，再执行
> `python3 scripts/build_deb.py --binary backend/target/x86_64-unknown-linux-musl/release/benchmark-atlas`。

---

## 当前收录（随实时抓取变化）

| 维度 | 数值 |
| --- | --- |
| 启用数据源 | **9 个**（8 个榜单来源 + 1 个真实用量来源） |
| 追踪榜单 | **24 个**（6 条能力线） |
| 规范化模型 | **630 个**（174 个开放权重模型） |
| 成绩行数 | **2,375 行** + OpenCode 76 天用量序列 |
| 自动同步 | 每 6 小时一次，支持全量 / 单源手动触发 |

最近一次基线抓取中，`DeepSeek V4.1 Flash 1214` 已出现在 **LiveBench 2.0**、**DualEntry 会计实操基准**、**AI Coding Daily**、**DesignArena** 四个来源中；`ARC-AGI-2`、ECI、Vals AI 等来源当时仍停在 `1017` 版，这与各来源自身更新节奏一致，Atlas 不做推测补全。

---

## 架构总览

```
config/atlas.json   （唯一数据源注册表：来源 / 适配器 / 选录基准 / 模型规则 / 展示配置）
        │
        ▼
Rust backend · Axum 0.8
  ├─ 调度器：启动补抓 + 每 6h 定时 + 手动全量 / 单源
  ├─ 9 个实时适配器 → reqwest 抓取 → 解析 → SourcePayload
  ├─ 聚合层
  │    ├─ 模型身份归一（别名、effort 去除、日期剥离、去重）
  │    ├─ 排名 / 归一化 / 与上次快照的 delta
  │    ├─ Epoch 开放权重 / 机构补全 + 机构别名归并
  │    └─ 24 个榜单、630 个模型档案、6 条能力线
  ├─ 原子快照：data/store.json（失败来源保留旧数据）
  └─ REST API：/api/overview · /benchmarks · /models · /sources · /sync · /export
        │
        ▼
React 19 + Vite 8 + Tailwind CSS v4 + shadcn/ui
  ├─ Apple HIG 层级 + 新拟态材质 + Vercel 式排版与网格
  ├─ 6 个视图：总览 / 榜单库 / 模型库 / 模型档案 / 模型对比 / 数据源
  └─ 深浅色主题、⌘K 命令面板、移动端抽屉导航
```

后端默认监听 `8080`，同时托管 `frontend/dist` 中的单页应用；开发时 Vite 将 `/api` 代理到 `8080`。

---

## 数据源（全部实时抓取）

| 来源 | 适配器 | 抓取内容 | 同步到的榜单 / 信号 |
| --- | --- | --- | --- |
| **Epoch AI — ECI** | `epoch_eci` | `epoch.ai/data/eci_scores.csv` | Epoch Capabilities Index（含 95% CI、开放属性） |
| **Epoch AI Benchmarking Hub** | `epoch_hub` | `epoch.ai/data/benchmark_data.zip` 内 12 份 CSV | GPQA Diamond、FrontierMath Tiers 1–3、HLE、SimpleBench、SWE-bench Verified、CursorBench、SciCode、MirrorCode、Terminal-Bench (Epoch)、OSWorld 2.0、DeepResearch Bench、GDPval |
| **LiveBench 2.0** | `livebench` | `livebench.ai/data/20261106/{table,cost,llm_time}.csv` + `categories.json` | LiveBench 2.0 加权综合分（按官方权重计算，含 7 维得分与整套成本） |
| **ARC Prize** | `arc_prize` | `arcprize.org/leaderboard` 服务端渲染表格 | ARC-AGI-1 / ARC-AGI-2 / ARC-AGI-3 · Standard（自动排除 Human Panel 基准行） |
| **Vals AI** | `vals` | 4 个榜单页面 HTML 表格 | Terminal-Bench 4.1、ProgramBench、Vals Finance Index、Vals Legal Index（含单题成本、Token、耗时、Harness） |
| **DualEntry** | `dualentry` | `dualentry.com/benchmark` 内嵌数据 | 会计实操基准（101 题、一致性、单题/整轮成本） |
| **DesignArena → Intelligence.ai** | `designarena` | `intelligence.ai/leaderboard/code/game-dev` 页面数据 | HTML 游戏开发盲测（213 条、Elo 排序、胜率作主指标） |
| **AI Coding Daily** | `aicodingdaily` | `aicodingdaily.com/leaderboard` HTML 表格 | LLM Coding Leaderboard（模型 × effort × Harness，75 行，含成本/耗时/子项分） |
| **OpenCode Usage** | `opencode_usage` | `opencode.ai/data/deepseek/deepseek-v4-1-flash` 内嵌数据 | 真实用量：Token 份额、周留存、独立用户、76 天每日序列（不参与能力排名） |

来源的接口地址、选录的 Epoch 子数据集、Vals 子榜、ARC 分榜、说明文案、标签、优先级和许可全部写在 [config/atlas.json](config/atlas.json) 中。**增删一个 Epoch 子数据集或 Vals 子榜只需改配置，不改 Rust 代码。**

---

## 前端与设计系统

### 风格：Apple HIG × 新拟态 × Vercel

- **Apple HIG**：清晰的信息层级、大标题、克制的语义色、分组表面、分段控件、完整的焦点与按压反馈、`prefers-reduced-motion` 降级。
- **新拟态**：整块冷灰画布 `#e9ecf1`，卡片与画布同色系，通过 `--elevation-2`（外投影 + 白色内高光 + 发丝描边）形成柔和凸起；控件底槽、输入框、索引选中项用 `--elevation-inset` 表现「按下」；深色主题改为低对比暗影 + 细微白色边缘光。
- **Vercel**：近黑 `#0b0d12` 主按钮与 **Ink Panel**（焦点模型卡片）、等宽 eyebrow 标签、紧凑字距的大标题、发丝网格与细边框、Geist / Geist Mono 字体（本地打包，不依赖外网字体）。

所有颜色、圆角、阴影、图表色板都在 [frontend/src/index.css](frontend/src/index.css) 的 CSS 变量中，浅色 / 深色 / 跟随系统三档外观由 `ThemeProvider` 管理并持久化。

### 严格只使用 shadcn/ui

- `frontend/src/components/ui/` 是手写的 shadcn（new-york 风格，Tailwind v4）组件：`button`、`card`、`badge`、`input`、`table`、`tabs`、`toggle-group`、`select`、`dropdown-menu`、`dialog`、`sheet`、`tooltip`、`scroll-area`、`progress`、`command`、`separator`、`skeleton`、`chart`。
- **没有引入任何其他组件库**。依赖中除 React / React Router / 工具库外，只有 shadcn 自身的底座：Radix Primitives、`cmdk`（shadcn Command）、`recharts`（shadcn Chart）、`lucide-react`（shadcn 默认图标库）、`class-variance-authority`、`clsx`、`tailwind-merge`、`tw-animate-css`。
- [frontend/components.json](frontend/components.json) 标明 shadcn 配置，方便后续直接 `npx shadcn add ...` 扩展。

### 组件分层（页面不重复造组件）

```
components/
  ui/           shadcn 原子组件（唯一 UI 库来源）
  layout/       AppShell、Sidebar、Topbar、CommandPalette、BootScreen、Brand、ThemeToggle
  charts/       RankingBars、UsageArea、ModelRadar、CompareBars（全部基于 shadcn Chart）
  shared/       PageHeader、SectionHeading、StatCard、MetricBar、ModelAvatar、ModelCard、
                LeaderboardTable、Sync 按钮、Badge 族、Empty/Error/Skeleton 状态
  overview/     总览页的组合区块：CapabilityPulse、SpotlightPanel、CategoryBoard、UsagePulse、
                RecentBoard、SourceRadar
pages/          只负责取数、URL 状态与组合区块
config/         导航 / 页面文案 / 图标映射 / 字段标签字典
lib/            API 客户端、类型、格式化、benchmark→chart 适配、分类与主题
```

### 不硬编码数据

- 前端没有任何写死的榜单、模型、分数、来源或分类：全部来自 `/api/meta`、`/api/overview`、`/api/benchmarks`、`/api/models`、`/api/sources`。
- 总览页「能力前沿」的切换标签来自后端 `hero_benchmark_ids`；「焦点模型」来自服务端按配置解析的 `spotlight`；模型对比默认选中项来自 `compare_defaults`；导航计数来自 `/api/status` 的 `counts`。
- 分类颜色与图标名、字段中文字典（成本口径、额外指标）是配置表，不是页面内的散落常量。
- 饼图 / 柱状图 / 雷达图 / 面积图的指标选项由数据是否包含成本、耗时字段动态生成。

---

## 配置驱动：`config/atlas.json`

一个文件管理所有可变业务配置：

| 配置块 | 作用 |
| --- | --- |
| `app` | 站点名、副标题、版本、署名说明 |
| `refresh_minutes` | 自动全量抓取周期（默认 360 分钟；环境变量 `ATLAS_REFRESH_MINUTES` 可覆盖） |
| `categories` | 6 条能力线的 id、名称、描述、主题色、图标名 |
| `model_rules` | 模型身份归一规则：effort / 噪声词、厂商前缀、别名（`opus` → `claude opus`）、品牌大小写、连字符品牌、机构别名、实体 → 机构 / 默认开源属性 |
| `overview` | 总览「能力前沿」默认榜单、焦点模型、模型对比默认组合 |
| `sources[]` | 每个来源的 id、名称、发布方、描述、主页、抓取 URL、适配器、类别、kind（`benchmarks` / `usage`）、许可、标签、优先级、`settings`（Epoch 子数据集、Vals 子榜、ARC 分榜、LiveBench 版本等） |

### 模型身份如何统一

跨来源名称差异很大（`deepseek-v4.1-flash-1214`、`DeepSeek-V4.1-Flash (1214)`、`DeepSeek V4.1 Flash 1214 (Max)`、`gpt-6.3-astra_max`、`Opus 5.5 (High)`）。聚合层会：

1. 小写化、去除 `provider/` 前缀、剥离 ISO / 8 位日期戳。
2. 按配置剥离厂商前缀与品牌别名（`Opus 5.5 (High)` → `claude opus 5 5`）。
3. 拆分字母与数字边界（`qwen3.8` 与 `Qwen 3.8` → `qwen 3 8`），移除 effort / 噪声词（`max`、`high`、`xhigh`、`unknown`、`_none`…），丢弃独立 `v`。
4. 同榜内若多条记录归并到同一 `(model, effort, harness)`，保留最高分的一条，避免重复行与 delta 抖动。
5. 展示名采用按来源优先级与「可读性」加权的投票结果；机构名经 `organization_aliases` 归并后，用模型级机构统一覆盖到每一行。
6. 用 Epoch ECI 的 `Accessibility group` 与 Epoch/设计/AI Coding/DualEntry 的显式字段补全开放权重属性，实体规则仅作缺失时的兜底。

新模型名称无法自动对齐时，只需在 `model_rules.prefix_aliases` / `organization_aliases` 中补一条配置，无需改代码。

---

## 抓取、调度与可靠性

- **启动即主动**：服务启动时若没有快照或快照已过期，立即在后台并行抓取全部启用来源；API 同时可用，首次建立基线期间前端展示带逐源进度的 Boot 界面。
- **并发与超时**：9 个来源并发执行；单请求 60s 超时，来源级 180s 兜底；同一时刻只允许一个抓取任务（409 保护）。
- **优雅降级**：任一来源失败时保留它上一份榜单 / 用量数据，只更新成功来源；同步日志标记 `partial` 并在对应来源卡片上显示错误。
- **原子快照**：新快照先在内存中重建完整聚合视图，再写入临时文件并替换 `data/store.json`；不会写出半成品。
- **调度**：后台循环每 20s 检查是否到期；全量同步后顺延 6 小时；单源手动同步成功后也会顺延下次全量周期。
- **增量与变化**：再次同步时按 `(canonical model, effort, harness)` 与旧快照匹配，写入 `delta`、`rank_delta`、`is_new`；无变化时为 0 / 持平，不会产生虚假波动。
- **日志与导出**：保留最近 80 次运行与逐源结果；`/api/export` 下载完整聚合快照 JSON；数据源页可展开任意一次日志查看 9 个来源各自的耗时、行数与错误。
- **缓存策略**：静态 HTML、API 与哈希资源统一返回 `Cache-Control: no-cache`，重建前端后无需强制刷新即可拿到新版本。

---

## 快速开始

### 方式 A：Ubuntu 24.04 `.deb`

见上方 **下载与安装**：`sudo apt install ./benchmark-atlas_1.0.0_amd64.deb && benchmark-atlas --open`。

### 方式 B：Windows x64 免安装运行

仓库自带 `bin/benchmark-atlas.exe`（Rust 1.96 release，仅依赖 Windows 系统 DLL）与已构建的 `frontend/dist`。

```powershell
# PowerShell
.\scripts\start.ps1
```

```bash
# Git Bash / macOS / Linux（有预编译二进制时直接启动；否则回退到 cargo run）
./scripts/start.sh
```

或直接双击 / 运行：

```powershell
.\bin\benchmark-atlas.exe
```

然后打开 **http://localhost:8080**。

可选环境变量：

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `ATLAS_PORT`（或 `PORT`） | `8080` | 后端监听端口 |
| `ATLAS_CONFIG_DIR` | `config` | 配置目录（含 `atlas.json`） |
| `ATLAS_DATA_DIR` | `data` | 快照与日志目录（`store.json`） |
| `ATLAS_STATIC_DIR` | `frontend/dist` | 前端构建产物目录 |
| `ATLAS_REFRESH_MINUTES` | 配置值 `360` | 覆盖自动刷新周期（分钟） |
| `RUST_LOG` | `benchmark_atlas=info,tower_http=warn` | 日志级别 |

### 方式 C：从源码构建

前置：Rust stable（已在 Rust 1.96 上验证，MSVC 或 GNU 工具链均可）、Node.js 22+（已在 Node 22.19 / Vite 8 上验证）。

```bash
# 1) 构建前端
cd frontend
npm install
npm run build

# 2) 构建并运行后端（在项目根目录）
cargo build --release --manifest-path backend/Cargo.toml
./backend/target/release/benchmark-atlas        # Windows: benchmark-atlas.exe
```

或使用一键脚本（会同时刷新 `bin/benchmark-atlas.exe`）：

```bash
./scripts/build.sh
```

> 如果你的环境需要指定工具链或 target 目录，可写 `ATLAS_CARGO`，例如：
> `ATLAS_CARGO="$HOME/.cargo/bin/cargo +1.96.0-x86_64-pc-windows-gnu" CARGO_TARGET_DIR=C:/atlas-target ./scripts/build.sh`

### 前端开发模式

```bash
# 终端 A：后端（8080）
cargo run --manifest-path backend/Cargo.toml

# 终端 B：Vite 开发服务器（5173，/api 自动代理到 8080）
cd frontend && npm run dev
```

打开 http://127.0.0.1:5173。

### 重新打包 Ubuntu `.deb`

在 Ubuntu 24.04 上原生构建（推荐，GitHub Actions 也是同一流程）：

```bash
# 1) 构建静态 Linux 后端
cargo build --release --manifest-path backend/Cargo.toml

# 2) 构建前端（若尚未构建）
(cd frontend && npm ci && npm run build)

# 3) 生成 .deb 与 .sha256
python3 scripts/build_deb.py --binary backend/target/release/benchmark-atlas

# 4) 本机安装验证（可选）
sudo apt install ./dist/benchmark-atlas_1.0.0_amd64.deb
benchmark-atlas --help
```

### 运行测试

```bash
# 后端单元测试（模型归一、名称清洗等）
cargo test --manifest-path backend/Cargo.toml

# 前端类型检查 + 生产构建
cd frontend && npm run build

# 校验 Debian 包结构与校验和
python3 scripts/verify_deb.py dist/benchmark-atlas_1.0.0_amd64.deb
```

---

## REST API

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/health` | 健康检查、版本、运行时长 |
| GET | `/api/meta` | 站点配置、分类、刷新周期、总览配置 |
| GET | `/api/status` | `ready` / `syncing`、当前进度、下次运行时间、计数 |
| GET | `/api/overview` | 总览：统计、分类、榜单摘要、焦点模型、用量、来源健康 |
| GET | `/api/benchmarks` | 全部榜单摘要（含 Top 3 预览） |
| GET | `/api/benchmarks/{id}` | 单个榜单完整信息与全部成绩行 |
| GET | `/api/models` | 全部模型档案（含逐榜成绩，供模型库 / 对比使用） |
| GET | `/api/models/{id}` | 单个模型档案（支持 canonical id 或兼容写法） |
| GET | `/api/sources` | 数据源配置 + 运行状态 + 同步日志 |
| POST | `/api/sync` | 触发全量抓取；已有任务时返回 409 |
| POST | `/api/sources/{id}/sync` | 触发单个来源抓取；已有任务时返回 409 |
| GET | `/api/export` | 下载完整 `Snapshot` JSON（`atlas-snapshot.json`） |

`ScoreRow` 的统一字段包括：`rank`、`model_id`、`model_name`、`organization`、`score`、`normalized`（相对榜首 0–100）、`delta`、`rank_delta`、`is_new`、`cost_usd`、`cost_unit`、`tokens`、`duration_seconds`、`harness`、`effort`、`release_date`、`is_open`、`extra`（来源特有指标：CI、Elo、一致性、子项分等）。

成本单位在 `cost_unit` 中显式区分：`per_task`、`per_test`、`per_prompt`、`per_generation`、`full_suite`、`total`，前端全部通过同一字典渲染为中文口径，避免把「单题成本」和「整套成本」混为一谈。

---

## 目录结构

```
.
├── bin/benchmark-atlas.exe     # 预编译 release 后端（Windows x64，便捷启动）
├── dist/                       # Ubuntu 24.04 .deb 安装包与 SHA-256
├── config/atlas.json           # 全部数据源、适配器参数、模型规则与展示配置
├── data/store.json             # 本地原子快照（初始基线，随运行更新）
├── docs/screenshots/           # README 截图
├── packaging/linux/            # .deb 使用的启动器、systemd unit、copyright
├── scripts/                    # start.sh / start.ps1 / build.sh / build_deb.py / verify_deb.py
├── .github/workflows/          # Ubuntu 24.04 原生打包、安装冒烟测试与 Release 附件
├── backend/
│   ├── Cargo.toml
│   └── src/
│       ├── main.rs             # 启动、静态托管、调度与路由装配
│       ├── api.rs              # Axum 处理器
│       ├── state.rs            # 状态、持久化、并发抓取、日志与调度
│       ├── aggregate.rs        # 归一、去重、排名、delta、模型档案、总览投影
│       ├── config.rs           # 配置结构
│       ├── models.rs           # 领域模型与 API 载荷
│       ├── util.rs             # HTTP、数字/时间解析、模型身份与名称清洗
│       └── adapters/           # 9 个来源适配器 + 注册表
└── frontend/
    ├── components.json         # shadcn 配置（new-york / Tailwind v4 / lucide）
    ├── src/components/ui/      # shadcn 原子组件（唯一 UI 库）
    ├── src/components/{layout,charts,shared,overview}/
    ├── src/pages/              # 6 个视图
    ├── src/lib/                # API、类型、格式化、主题、分类、图表适配
    ├── src/config/             # 导航、页面文案、图标、字段标签字典
    └── src/hooks/              # useApiData（快照版本驱动自动刷新）、useTheme
```

---

## 设计取舍与已知边界

- **能力指数不混算**：ECI（IRT 标尺）、百分制、总分、Elo 的量纲不同，Atlas 不在后端把它们加成一个「万能总分」。跨榜比较只在模型详情 / 对比页使用**各榜以榜首为 100 的相对强度**，并在界面上明确标注。
- **官方名次优先**：DesignArena 按 Elo 排位，主分数是胜率；因此保留其官方名次顺序，不按胜率重排（排名图也按官方名次排列，只把条形长度映射到所选指标）。
- **成本 / 耗时口径**：不同来源的 `cost_unit` 不同，切换成本或耗时视图时名次仍沿用官方排名，界面会提示这一点。
- **未知不编造**：来源没有提供的字段（例如 1214 的发布日期、部分模型的开放属性）保持为空 / 未知，不用推测填充。
- **实时页面的脆弱性**：适配器依赖各站点的公开 HTML / CSV / JSON 结构；来源改版时会返回明确的错误并保留上一份快照，修复适配器即可恢复。所有解析失败都会记录在「数据源 → 抓取日志」中，不会被静默吞掉。
- **本地工具定位**：默认无鉴权、监听所有网卡，适合个人或内网本地运行；如需暴露到公网，请自行加反向代理与访问控制。
- **预编译二进制**：`bin/benchmark-atlas.exe` 使用 Rust 1.96 GNU 工具链构建，静态链接 Rust 标准库，仅依赖 Windows 10/11 自带系统 DLL；`dist/benchmark-atlas_1.0.0_amd64.deb` 内的 Linux 后端使用 `x86_64-unknown-linux-musl` 静态构建，不依赖 glibc 或 OpenSSL，适用于 Ubuntu 24.04 及更新版本的 x86-64 系统。两者均使用 `rustls + webpki-roots`，不依赖系统 TLS 库。

---

## 数据署名与许可

- **Epoch AI**（ECI、Benchmarking Hub 数据集）：Creative Commons Attribution 4.0（CC BY 4.0）。引用：*Epoch AI, “Capabilities & benchmarking”, https://epoch.ai/benchmarks*。
- 其余来源（LiveBench、ARC Prize、Vals AI、DualEntry、DesignArena / Intelligence.ai、AI Coding Daily、OpenCode 公开数据页）均为各发布方公开页面；Atlas 仅做抓取、归一与展示，**原始数据与榜单商标归各发布方所有**，不声称任何官方关联或背书。
