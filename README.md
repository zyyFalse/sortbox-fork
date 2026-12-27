# 分拣匣 2.0（Sortbox）

> 基于 **Electron 30 + React 18 + TypeScript + SQLite** 的本地 AI 文件整理工作台。  
> **本地受控内容摘要 → AI 全局批量规划 → 可视化审核微调 → 安全事务执行与一键撤销 → 个人习惯自学习**

当前版本：**`v2.0.0`**

---

## 为什么做 2.0？

传统按扩展名机械分类的工具无法理解文件语义，常把同一门课程或项目的课件、PDF、代码拆散到不同文件夹；而直接让通用对话 Agent 执行脚本搬运，又缺乏高密度可视化审核与一键事务回滚。

**分拣匣 2.0** 专门补齐这两块短板：既能通过本地轻量探针读懂文档前段摘要、按主题智能聚合并兼顾常规类型归档，又把每次磁盘移动锁在可预览、可微调、可一键撤销的安全事务闸门内，同时从你的每次修改中自动沉淀「整理习惯记忆」。

---

## 核心功能

- **本地受控内容理解（含隐私开关）**：按字节上限安全提取 PDF（元信息与文本流）、DOCX / PPTX / XLSX（标题与正文片段）、TXT / Markdown / 常见源码前段摘要以及 ZIP 目录条目；对于安装包、图片、音视频等无文本文件自动按文件类型归档；可在设置页随时关闭正文读取或调节摘要字符上限。
- **AI 全局批量规划与可视化审核（Human-in-the-loop）**：结合磁盘真实归档目录（含示例文件）、已启用习惯与可选自然语言指令，批量生成结构化「分拣方案」。在审核页可逐条查看 AI 摘要/标签/分类依据、内联修改归宿目录、一键合并重复新建目录、勾选或关闭智能重命名建议（默认仅针对无意义/乱码文件名建议）。
- **事务级安全移动闸门与一键撤销（Undo）**：所有磁盘文件操作统一经由 `MoveGate` 与 `move.ts` 执行，校验归档根边界、过滤 Windows 非法字符、同名自动追加 `_2` 不覆盖、支持跨盘校验复制；任意一轮正式整理均支持**一键撤销回原路径**并自动清理变为空的新建目录。
- **整理习惯自学习记忆**：根据你在方案审核中的微调与确认自动提炼个人偏好，也支持一键「扫描现有归档目录自动学习」；在「整理习惯」页可随时查看来源、生效次数并编辑、停用或删除。
- **通用 OpenAI 兼容模型接入**：默认首选 **阿里云百炼通义千问（Qwen：`qwen-plus` / `qwen-turbo` / `qwen-max` / `qwen3-32b`）**，同时内置 DeepSeek、OpenAI、硅基流动、本机 Ollama 及自定义 Base URL / Model ID，内置一键测试连通性。密钥仅保存在本机 SQLite 数据库中，**绝不写入代码库，也不向渲染进程暴露明文**。
- **多工作区 & 本地内容资料库**：支持在多个待整理目录间切换；资料库自动沉淀 AI 摘要与标签，支持按关键词、状态、归档目录多维即时搜索，并可一键在系统资源管理器中定位文件。

---

## 界面预览

| 工作台 | 分拣方案审核（含重命名 Diff 与目录合并） |
| :---: | :---: |
| ![工作台](docs/screenshots/dashboard.png) | ![分拣方案审核](docs/screenshots/plan-review.png) |

| 整理习惯记忆 | 通用模型与隐私设置（默认通义千问 Qwen） |
| :---: | :---: |
| ![整理习惯](docs/screenshots/habits.png) | ![设置页](docs/screenshots/settings.png) |

---

## 技术架构

项目采用 **共享业务库（`src/shared`）+ UI 壳层（`src/renderer`）+ 平台与 IO 后端（`src/main`）** 三层工程结构，严格落地 MVVM 与依赖倒置：

- **面向接口的 8 + 3 服务抽象**：`IWorkspaceService`、`IPlanService`、`IArchiveService`、`ILibraryService`、`IHabitService`、`IModelConfigService`、`IWatchService`、`IAlertService` 及三层导航服务 `IRootNavigationService` / `IMenuNavigationService` / `IContentNavigationService`。
- **组合根与动态解析**：`ServiceLocator` 统一注册并解析全部服务与 14 个视图模型（均继承 `ViewModelBase`）；`ViewLocator` 按 12 个 `PAGE_KEYS` 动态解析渲染视图。
- **三层导航与返回栈**：`MainViewModel` 维护真实 `contentStack`（支持多层详情下钻与逐层返回），统一通过 `ViewModelBase.setParameter(param)` 注入页面参数。
- **自动化架构边界检查**：`scripts/check-boundaries.mjs` 强制校验共享层零 React/Node 依赖、View 层零 `fs`/`ipcRenderer` 依赖以及文件变更集中于 `move.ts`。

---

## 快速开始

### 环境要求

- Node.js 20+（已兼容 Node 25）
- pnpm 9+

### 安装与运行

```bash
git clone https://github.com/zyyFalse/sortbox-fork.git
cd sortbox-fork
pnpm install
pnpm dev
```

> 说明：`pnpm dev` 会先执行 `scripts/ensure-electron-sqlite.mjs` 自动检测并拉取 Electron 30 对应的 `better-sqlite3` 预编译二进制，无需在 Windows 上安装 Visual Studio C++ 构建工具。

### 配置模型密钥（本地隐私，不提交仓库）

启动应用后，可在「初次引导向导」或「设置」页填入你的 API 密钥（如阿里云百炼 `DASHSCOPE_API_KEY`），或通过本机环境变量 / `.env` 文件（已在 `.gitignore` 中忽略）注入：

```bash
# 示例（请勿将真实密钥提交到 Git）
DASHSCOPE_API_KEY=your_qwen_api_key_here
```

### 质量检查与构建

```bash
pnpm check   # 类型检查 + 零警告 ESLint + Vitest 覆盖率测试 + 架构边界扫描
pnpm build   # 构建 Electron 主进程、预加载与渲染进程生产产物
```

---

## 版本记录

- **`v2.0.0`**：全面重构为交互式 AI 文件整理工作台；新增本地受控内容探针、全局批量规划与方案审核、智能重命名建议、事务级一键撤销、个人习惯自学习记忆、多工作区、通用 OpenAI 兼容模型接入（首选通义千问 Qwen）、现代桌面 UI 及完整 8+3 服务 MVVM 架构。
- **`v1.0.0`**：初版文件夹复用与定时静默归档实现。
