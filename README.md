# Benchmark Atlas

**把公开的模型评测收进一个桌面应用。看原始成绩，也可以自己定总榜的算法。**

我做 Atlas，是因为我已经不再信任 Artificial Analysis。在我看来，它如今全面倒向了闭源阵营，在开源和闭源模型之间做比较时，已经失去了作为中立评测方的公信力。

但 benchmark 还是得看。

要是我另做一张总榜，替所有人决定数学占多少、编程占多少、没参加的测试算几分，你还是得先相信我。于是 Atlas 把这些选择放到了第一次启动的窗口里。你可以直接用推荐配比，也可以改完再看排名。每一项都能回到原榜核对。

[Windows 安装版](dist/Atlas_1.0.0_x64-setup.exe) · [Windows 便携版](dist/Atlas-1.0.0-win64-portable.zip) · [Ubuntu 24.04](dist/benchmark-atlas_1.0.0_amd64.deb) · [安装说明](#安装) · [评测来源](#评测来源) · [从源码构建](#从源码构建) · [MIT](LICENSE)

![Atlas 总览：综合排名、各榜成绩与覆盖情况](docs/screenshots/overview-light.png)

## 一项成绩都没变，为什么从第 16 掉到了第 22？

在随包的 [2026 年 12 月 15 日快照（UTC）](data/store.json)里，DeepSeek V4.1 Flash 1214 有四项成绩：LiveBench 2.0、AI Coding Daily、Terminal-Bench 4.1 和 DesignArena。它们合计占推荐权重的 65%。另外三项，GPQA Diamond、FrontierMath 和 ARC-AGI-2，还没有这个版本的记录。

保持同一份快照、同一套权重、同一种计分方式，只改「缺失成绩处理」，两个版本的先后顺序就会变：

| 缺失成绩处理 | Flash 1214（4/7 项） | Flash 1017（7/7 项） |
| --- | ---: | ---: |
| 按已覆盖权重折算（推荐） | 71.3 分 · 第 16 | 60.9 分 · 第 19 |
| 缺失记 0 分 | 46.3 分 · 第 22 | 60.9 分 · 第 15 |
| 缺失按固定分计入，这里用 40 分 | 60.3 分 · 第 18 | 60.9 分 · 第 17 |
| 仅完整覆盖模型入榜 | 不入榜 | 60.9 分 · 第 9 |

`1214` 的四项成绩按推荐权重加起来，给总分贡献了约 46.3 分。只看测过的部分，就用未舍入的加权和除以 65%；缺项记零，就保留这 46.3 分；每项补 40 分，缺掉的 35% 权重就再贡献 14 分。

`1017` 七项都测过，**分数一次都没变，名次却变了四次**。最后一行只剩 11 个模型参加排名，前三行有 31 个。所以我看总榜时，先看两个模型共同参加了哪些测试，再看相差几分。

## Atlas Analysis 怎么算

第一次打开 Atlas，点「保存并开始」即可采用推荐设置。以后在「设置 → 综合指数公式」里修改，保存后总览会立即重算，不用重新抓取数据。想回到默认值，点「恢复推荐配置」，再点「保存设置」。

![综合指数设置：计分方式、缺失成绩、七项权重和入榜门槛](docs/screenshots/settings.png)

| 榜单 | 测什么 | 推荐权重 |
| --- | --- | ---: |
| LiveBench 2.0 | 面对定期更新的题目，跨领域完成推理、编程等任务 | 15% |
| GPQA Diamond | 回答研究生水平的物理、化学和生物问题 | 10% |
| FrontierMath | 完成研究级数学推导 | 13% |
| ARC-AGI-2 | 从少量示例归纳规则，再用到新题上 | 12% |
| AI Coding Daily | 在真实项目中写代码、找问题、完成迭代 | 20% |
| Vals Terminal-Bench 4.1 | 在终端里调用工具，完成配置、编译和排错 | 15% |
| DesignArena · HTML 游戏开发 | 让用户盲选两个 HTML 游戏，比较实现和交互体验 | 15% |

**先算单榜。** 同一模型在一张榜有多种配置时，取原始分最高的一条。默认用「名次百分位」：按每个模型的最佳原始分重新排名，再算 `100 ×（模型数 − 名次）÷（模型数 − 1）`。同分并列，只有一个模型时记 100 分。这里数的是模型，不是原榜的成绩行。例如 DesignArena 原榜按 Elo 排序，Atlas 的综合指数用的是盲测胜率。

百分位告诉你排在什么位置，不保留原始分差。如果你更关心离最高分有多远，可以切到「相对榜首分」：`100 × 模型原始分 ÷ 该榜最高分`。

**再算总榜。** 默认至少覆盖 4 张榜，且覆盖权重不低于 65%，两项都满足才入榜。推荐公式是 `Σ（单榜得分 × 权重）÷ 已覆盖权重`。这样不会把没测过当成答错，但如果缺的恰好是弱项，综合分就可能偏高。只想比较测过同一套题的模型，可以选「仅完整覆盖模型入榜」。

七项权重和两道门槛都能改。权重填 `0` 就不计那一项，保存时其余权重按比例换算到合计 100%。总览里可以筛选「开放权重」和「完整覆盖」。往下滚动，还能看到每张榜测了什么、为什么推荐这个权重。ECI 等已经汇总过多项测试的指数留在榜单库，不再加进总分。

[推荐配置](config/atlas.json) · [计算代码与测试](backend/src/analysis.rs) · [设置界面](frontend/src/components/settings/analysis-settings-editor.tsx)

## 真要选模型，得看你用的是哪一行

比如我想知道一个开放权重模型能不能替掉手上的闭源模型。平常我用 OpenCode，推理强度开 High。那我该拿哪条成绩来比？

同一份快照里，DeepSeek V4.1 Flash 1214 在 [AI Coding Daily](https://aicodingdaily.com/leaderboard) 上有四条记录：

| 原榜名次 | 运行工具（Harness） | 推理强度 | 得分 | 每次提示的费用 |
| ---: | --- | --- | ---: | ---: |
| 19 | OpenCode | Max | 81.39 | $0.02 |
| 23 | DeepSeek Harness | Max | 79.34 | $0.03 |
| 30 | OpenCode Go | Max | 75.87 | $0.03 |
| 39 | OpenCode | High | 72.56 | $0.02 |

第一行和最后一行，模型版本相同，工具相同，榜上列出的费用也一样。推理强度一个是 Max，一个是 High，成绩差了 **8.83 分**。总榜取的是第 19 名那条，我自己更该看第 39 名。

- **查自己的配置**：打开「榜单库」，选 AI Coding Daily，在排名表里搜 `1214`。点「查看原始榜单」可以回到发布方的网站。
- **挑几个模型试用**：打开「模型库」，点卡片右上角的 `+`，最多选四个，再点「对比所选」。对比页每张榜只取各模型的最好成绩，具体配置还得回单榜看。
- **核对模型版本**：打开 `1214` 的模型档案。即使 ARC-AGI-2 有 `1017` 的记录，Atlas 也不会把旧版本的分数借给新版。

![模型对比：并排查看各模型的覆盖范围、分数与名次](docs/screenshots/compare.png)

[榜单库](docs/screenshots/leaderboards.png) · [模型库](docs/screenshots/models.png) · [抓取日志](docs/screenshots/sources.png) · [深色外观](docs/screenshots/overview-dark.png)

## 安装

Windows 和 Ubuntu 的安装包都带有界面、Rust 后端和初始快照。打开应用就能看榜，不需要另开浏览器、安装开发工具或配置数据库。联网后可以刷新，关闭窗口时随应用启动的后端也会退出。

### Windows 10 / 11 x64

- **[安装版](dist/Atlas_1.0.0_x64-setup.exe)**：双击安装，从开始菜单打开 Atlas。无边框窗口可拖动顶栏移动，右上角可以最小化、最大化或关闭。
- **[便携版](dist/Atlas-1.0.0-win64-portable.zip)**：先完整解压，再双击 `Atlas.exe`。请把 `WebView2Loader.dll` 留在同一目录，单独复制 EXE 会导致启动失败。

如果系统缺少 WebView2 Runtime，请安装微软的 [Evergreen Runtime](https://developer.microsoft.com/microsoft-edge/webview2/)。它和便携包里的 DLL 是两回事。

两种版本都在 `%APPDATA%\com.rick8108.atlas\data\` 保存快照 `store.json` 和个人设置 `analysis-settings.json`，升级时保留。桌面版每次启动都会从程序内恢复 `config/atlas.json`，长期调整抓取规则请用源码或命令行后端。

### Ubuntu 24.04 amd64

下载 [DEB 安装包](dist/benchmark-atlas_1.0.0_amd64.deb) 和 [SHA-256 校验文件](dist/benchmark-atlas_1.0.0_amd64.deb.sha256)，在下载目录运行：

```bash
sha256sum -c benchmark-atlas_1.0.0_amd64.deb.sha256
sudo apt install ./benchmark-atlas_1.0.0_amd64.deb
```

在应用菜单打开 **Atlas**，或运行 `atlas-desktop`。APT 会安装 GTK 3、WebKit2GTK 4.1 和 Python 绑定。快照、个人设置和 `desktop-backend.log` 默认放在 `~/.local/share/benchmark-atlas/`。卸载用 `sudo apt remove benchmark-atlas`。

> **网络访问**：Windows 桌面版只监听 `127.0.0.1` 的随机端口。Ubuntu 桌面版使用随机端口，但启动的后端监听所有 IPv4 网卡；命令行后端和 systemd 服务默认监听 `0.0.0.0:8080`。API 不要求登录，能连上端口的人可以读取数据、触发同步和修改综合指数设置。请用防火墙限制入站访问，不要直接暴露到公网。

<details>
<summary>可选：单独运行网页服务或 API</summary>

Windows 在仓库根目录运行 `bin\benchmark-atlas.exe`。这个文件只启动后端，需要仓库中的 `config/atlas.json` 和 `frontend/dist/`，与便携包里的 `Atlas.exe` 不同。

Ubuntu 安装 DEB 后可以选用以下任一方式：

```bash
benchmark-atlas          # 前台运行，访问 http://127.0.0.1:8080
benchmark-atlas --open   # 启动并尝试用默认浏览器打开
sudo systemctl enable --now benchmark-atlas  # 常驻服务
```

Ubuntu 的桌面应用与当前用户运行的命令行服务共用数据目录，不要让两个实例同时写入。systemd 使用独立的 `/var/lib/benchmark-atlas/`，首次启动若没有快照会自行抓取。三者都读 `/etc/benchmark-atlas/atlas.json`。

</details>

## 评测来源

Atlas 不自己跑评测。v1.0.0 随包快照收录了 **24 张榜单、628 个模型、2,378 条成绩**，其中 174 个模型标为开放权重。同步后，数量和排名都会变化。

| 来源 | 收录内容 |
| --- | --- |
| [Epoch Capabilities Index](https://epoch.ai/eci) | ECI 能力指数、95% 置信区间、权重开放情况 |
| [Epoch Benchmarking Hub](https://epoch.ai/benchmarks) | GPQA Diamond、FrontierMath、HLE、SimpleBench、SWE-bench Verified、CursorBench、SciCode、MirrorCode、Terminal-Bench、OSWorld 2.0、DeepResearch Bench、GDPval |
| [LiveBench 2.0](https://livebench.ai/) | 分项成绩、按发布方权重计算的综合分、整套测试费用 |
| [ARC Prize](https://arcprize.org/leaderboard) | ARC-AGI-1、2 和 3 Standard 的模型成绩，排除人类参照组 |
| [Vals AI](https://www.vals.ai/benchmarks) | Terminal-Bench 4.1、ProgramBench、金融指数、法律指数 |
| [DesignArena](https://intelligence.ai/leaderboard/code/game-dev) | HTML 游戏开发盲测的 Elo、胜率与对战次数 |
| [DualEntry](https://www.dualentry.com/benchmark) | 会计实操准确率、一致性、单题和整轮费用 |
| [AI Coding Daily](https://aicodingdaily.com/leaderboard) | 编程任务得分、运行工具、推理强度、费用与耗时 |

第九个来源是 [OpenCode 的 DeepSeek V4.1 Flash 用量页](https://opencode.ai/data/deepseek/deepseek-v4-1-flash)。随包快照包含 76 天的记录，单独画成趋势图，不计入能力排名。

**数据有多新？** 程序运行时默认每 6 小时同步一次。启动时发现快照缺失或过期，也会触发同步。某个来源抓取失败时，保留它上次成功的数据，其他来源照常更新。「数据源 → 抓取日志」里能检查每个来源最近一次是否成功，也能单独刷新。抓取时间和发布方更新时间可能不同。

**费用能直接比吗？** LiveBench 报的是整套评测的费用，Vals AI 报的是单题费用，AI Coding Daily 则按每次提示计费。切到「成本」或「耗时」时，图中条形的长度会变，名次不变。

**模型档案里的均分为什么和总榜不同？** 档案对有成绩的榜取相对分的平均值，对比页雷达图取每类里的最高相对分。只有总览的 Atlas Analysis 使用你在设置里确认的综合公式。

## 导出数据

要引用一次排名，**把当时的数据、设置和计算结果一起存下来**。`/api/export` 只导出快照，不含个人公式。`store.json` 保留当前快照和最近 80 次同步的日志，不是 80 份历史榜单。

以下命令用于单独启动的命令行后端。桌面应用使用随机端口，日常看榜不需要运行这些命令。

```bash
curl -fsS http://127.0.0.1:8080/api/export -o atlas-snapshot.json
curl -fsS http://127.0.0.1:8080/api/settings/analysis -o atlas-settings.json
curl -fsS http://127.0.0.1:8080/api/overview -o atlas-overview.json
curl -fsS http://127.0.0.1:8080/api/benchmarks/aicodingdaily-coding -o coding.json
```

<details>
<summary>如何核对两条成绩是否属于同一个模型</summary>

在 `coding.json` 的 `rows` 中，`raw_id` 是来源里的写法，`model_id` 是 Atlas 用来跨榜匹配的名称。例如 `DeepSeek-V4.1-Flash-1214 (Max)` 归到 `deepseek 4 1 flash 1214`，`Max` 单独记在 `effort` 里。DesignArena 的 `grogu` 按别名规则归到 `Grok 4.6`。

同一张榜上，`model_id`、`effort` 和 `harness` 三项都相同时，只保留最高分。与上次快照比较时也用这三个字段匹配。`delta` 是本次分数减去上次分数，`rank_delta` 为正表示名次上升。

模型归并依赖[名称规则](backend/src/util.rs)和[配置](config/atlas.json)，可能误合并或漏合并。发现问题时，请在 Issue 里附上来源网址、原始名称、模型版本和对应的成绩行。开放权重标记不等于允许商用或再分发，具体权限请查模型发布方的许可证。

</details>

<details>
<summary>HTTP API 一览</summary>

| 方法 | 路径 | 用途 |
| --- | --- | --- |
| GET | `/api/health`、`/api/status` | 进程健康、数据是否就绪、同步进度与下次运行时间 |
| GET | `/api/meta`、`/api/overview` | 站点配置、分类、总览数据；`analysis` 包含公式、逐项得分与排名 |
| GET | `/api/benchmarks`、`/api/benchmarks/{id}` | 榜单摘要、单榜完整成绩 |
| GET | `/api/models`、`/api/models/{id}` | 模型档案与逐榜最好成绩 |
| GET | `/api/sources` | 来源状态和抓取日志 |
| GET | `/api/export` | 当前快照，不含运行日志和个人设置 |
| GET | `/api/settings/analysis` | 推荐配置、当前设置与可调榜单 |
| PUT | `/api/settings/analysis` | 提交与 GET 返回值中 `current` 同结构的设置对象 |
| POST | `/api/sync` | 触发全量同步 |
| POST | `/api/sources/{id}/sync` | 触发单源同步，例如 `/api/sources/aicodingdaily/sync` |

同步请求返回 `202` 表示已受理，完成情况查 `/api/status`。同一时间只运行一个同步任务，重复请求返回 `409`。单源同步结束后也会重新计算下一次全量同步的时间。

[路由定义](backend/src/api.rs) · [返回字段](backend/src/models.rs)

</details>

## 从源码构建

准备 Rust stable、Node.js 22.12+ 和 npm。在项目根目录运行：

```bash
npm --prefix frontend ci
npm --prefix frontend run build
cargo test --locked --manifest-path backend/Cargo.toml
cargo run --release --locked --manifest-path backend/Cargo.toml
```

Rust 后端用 Axum 和 Tokio 提供 API，同时托管 `frontend/dist/`。开发前端时，保持后端运行，另开终端执行 `npm --prefix frontend run dev`。Vite 默认将 `/api` 转发到 `127.0.0.1:8080`。

### Windows 桌面版

先构建前端，安装 [Tauri 2 的 Windows 构建依赖](https://v2.tauri.app/start/prerequisites/)，然后运行：

```powershell
npm --prefix desktop ci
npm --prefix desktop run build      # 生成 NSIS 安装包
# 只需要可执行文件时，改用 npm --prefix desktop run build:exe
```

[Windows 桌面壳](desktop/src-tauri/src/main.rs)在编译时嵌入前端、配置和 `data/store.json`。使用 MinGW/GNU 工具链时，便携包需包含 `WebView2Loader.dll`。如果项目路径含中文且 `dlltool` 报错，可先在 PowerShell 设置 `$env:CARGO_TARGET_DIR = 'C:\atlas-desktop-target'`。

### Ubuntu 24.04 amd64

构建好前端后，在项目根目录运行：

```bash
cargo build --release --locked --manifest-path backend/Cargo.toml
python3 scripts/build_deb.py --binary backend/target/release/benchmark-atlas
python3 scripts/verify_deb.py dist/benchmark-atlas_1.0.0_amd64.deb
```

[打包脚本](scripts/build_deb.py)将 Rust 后端、[GTK 窗口](packaging/linux/desktop.py)和前端装到 `/opt/benchmark-atlas/`，同时打包启动器、菜单项、systemd 单元和初始快照。发布包使用 `x86_64-unknown-linux-musl` 目标，本机原生构建的校验值可能不同。

<details>
<summary>配置、环境变量与源码入口</summary>

| 想改什么 | 从这里开始 |
| --- | --- |
| 调整数据版本、子榜和模型别名 | [config/atlas.json](config/atlas.json) 的 `sources[].settings` 和 `model_rules`。修改后重启服务，刷新相关来源。 |
| 修改推荐权重、计分方式或榜单说明 | 同一文件里的 `analysis`。个人设置单独保存在数据目录的 `analysis-settings.json`。 |
| 接入新网站或适配改版 | [抓取适配器](backend/src/adapters/)解析各站数据，[聚合层](backend/src/aggregate.rs)负责去重、排名和模型档案。 |
| 修改刷新和存储方式 | [state.rs](backend/src/state.rs) 管理调度、逐源进度和快照写入。 |
| 调整界面 | [React 组件](frontend/src/components/)使用 [shadcn/ui](frontend/src/components/ui/) 基础控件。Tailwind 主题、明暗配色和阴影在 [index.css](frontend/src/index.css)。 |
| 了解打包过程 | [Ubuntu 和 Windows 构建流程](.github/workflows/ci.yml) |

下表为从仓库根目录运行命令行后端时的默认值。桌面应用、Ubuntu 启动器和 systemd 服务会另外指定目录或端口。

| 环境变量 | 默认值 | 用途 |
| --- | --- | --- |
| `ATLAS_PORT` | `8080` | 监听端口，未设置时也可用 `PORT` |
| `ATLAS_CONFIG_DIR` | `config` | `atlas.json` 所在目录 |
| `ATLAS_DATA_DIR` | `data` | 快照、设置和同步日志目录 |
| `ATLAS_STATIC_DIR` | `frontend/dist` | 网页构建目录 |
| `ATLAS_REFRESH_MINUTES` | `360` | 覆盖配置中的 `refresh_minutes` |
| `RUST_LOG` | `benchmark_atlas=info,tower_http=warn` | 日志级别 |

</details>

## 许可与署名

代码采用 [MIT 许可](LICENSE)。这份许可不涵盖第三方榜单数据和商标。

Epoch AI 的 [Epoch Capabilities Index](https://epoch.ai/eci) 和 [Capabilities & benchmarking](https://epoch.ai/benchmarks) 数据采用 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。Atlas 对数据做了名称归并、去重和分数换算。其他数据与商标归各发布方所有，引用或再分发时请遵守相应来源的条款。
