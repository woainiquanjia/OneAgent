<div align="center">

# OneAgent

**面向个人与团队的智能体工作台。**

对话、计划、任务、多智能体协作、技能与工具扩展，以及可观测的长任务执行。

[快速开始](#快速开始) · [项目结构](#项目结构) · [开发与构建](#开发与构建) · [授权说明](#授权说明)

</div>

---

## 项目简介

OneAgent 是一个可持续执行任务的智能体工作台。它不只提供聊天窗口，还把任务规划、拆解、执行、恢复与交付整合到统一界面中。

本仓库是 `D:\aigant` 当前项目源码与资源的独立快照，仓库地址为：

```text
https://github.com/woainiquanjia/OneAgent
```

## 主要能力

- **智能对话**：模型配置、流式对话、上下文管理与会话工作区。
- **计划与长任务**：支持 Plan、Goal、任务拆解、后台执行和进度跟踪。
- **多智能体协作**：岗位、分工、任务交接、审批与执行记录。
- **技能与工具**：技能加载、MCP 扩展、知识库、代码索引和工作区文件操作。
- **桌面工作台**：基于 Tauri 的桌面端，提供启动页、系统托盘和本地服务集成。
- **语音与交互**：语音输入、语音输出及本地语音能力扩展。
- **可观测与治理**：任务状态、工具调用、运行日志和系统状态查看。

## 快速开始

### 获取源码

```bash
git clone https://github.com/woainiquanjia/OneAgent.git
cd OneAgent
```

### 环境要求

- Git
- Python 3.12+
- Node.js 22+
- pnpm 9+
- uv
- Windows 桌面构建还需要 Rust 与对应构建工具

### 准备本地配置

```bash
cp config.example.yaml config.yaml
```

Windows PowerShell：

```powershell
Copy-Item config.example.yaml config.yaml
```

`.env`、`config.yaml`、API Key、账号凭据和本地运行数据不应提交到公开仓库。

### 启动开发环境

在项目提供完整依赖的环境中，可使用：

```bash
make check
make install
make dev
```

Windows 开发脚本：

```powershell
.\scripts\windows\dev-stack-isolated.bat
```

本仓库还提供本地启动入口：

```text
start-aigant.bat
start-aigant.ps1
start-aigant.vbs
```

启动后请在界面中配置模型服务商和 API Key，再验证对话与任务执行。

## 项目结构

```text
OneAgent/
├── backend/          Python 后端、Agent Runtime、任务与渠道服务
├── evopanel/         前端、桌面端与 Tauri 集成
├── skills/           技能及相关资源
├── docs/             使用与开发文档
├── scripts/          开发、构建和运维脚本
├── tools/            辅助工具
└── config.example.yaml
```

## 开发与构建

前端依赖安装和开发：

```bash
cd evopanel
pnpm install
pnpm dev
```

前端生产构建：

```bash
pnpm build
```

桌面端构建请使用 `evopanel/package.json` 中提供的构建脚本，并先准备 Rust、Tauri、Node.js 及平台依赖。

## 本地文件与版本管理

以下内容保留在本机，不上传到 GitHub：

- `.env`、私钥、Token、API Key 和本地账号配置
- `node_modules/`、`.venv/` 等依赖目录
- 数据库、日志、缓存与运行时状态
- 构建输出和临时文件

日常提交更新：

```bash
git add .
git commit -m "本次修改说明"
git push
```

提交前应检查 `git status`，避免误提交敏感信息。

## 授权说明

本项目包含基于原有 EvoFlow/EvovexAI 代码的修改与扩展。原始版权、第三方组件权利及许可证不因产品名称或仓库地址变化而消失。

使用前请阅读：

- [LICENSE](LICENSE)
- [NOTICE](NOTICE)
- [AUTHORS.md](AUTHORS.md)

当前许可证为源码可见的 **PolyForm Noncommercial License 1.0.0**，允许个人学习、研究与非商业使用；商业使用须取得相应权利人的书面授权。它并非 OSI 定义的开源许可证。

## 技术致谢

项目使用或参考了 EvoFlow、ZCode、LangGraph、LangChain、Model Context Protocol、Tauri、OpenAI Codex 等项目的技术与生态。具体版权和第三方许可信息以 [NOTICE](NOTICE) 及对应组件许可证为准。

---

<div align="center">
<strong>OneAgent</strong> · 当前项目源码与资源
</div>
