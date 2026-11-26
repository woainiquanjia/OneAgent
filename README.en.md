<div align="center">

# OneAgent

**An AI agent workspace for individuals and teams.**

Chat, planning, tasks, multi-agent collaboration, skills, tools, and observable long-running execution.

[Quick Start](#quick-start) · [Project Structure](#project-structure) · [Development](#development) · [License](#license) · [中文](README.md)

</div>

---

## Overview

OneAgent is a workspace for sustained agent execution. Beyond chat, it brings task planning, decomposition, execution, recovery, and delivery into one interface.

Repository:

```text
https://github.com/woainiquanjia/OneAgent
```

## Capabilities

- **AI chat**: model configuration, streaming conversations, context management, and session workspaces.
- **Plans and long-running tasks**: Plan and Goal workflows, task decomposition, background execution, and progress tracking.
- **Multi-agent collaboration**: roles, task handoffs, approvals, and execution records.
- **Skills and tools**: skill loading, MCP integration, knowledge bases, code indexing, and workspace file operations.
- **Desktop workspace**: a Tauri-based desktop application with startup screens, system tray integration, and local services.
- **Voice interaction**: speech input, speech output, and local voice extensions.
- **Observability and administration**: task status, tool calls, runtime logs, and system health.

## Quick Start

### Clone

```bash
git clone https://github.com/woainiquanjia/OneAgent.git
cd OneAgent
```

### Requirements

- Git
- Python 3.12+
- Node.js 22+
- pnpm 9+
- uv
- Rust and platform build tools for desktop builds on Windows

### Local configuration

```bash
cp config.example.yaml config.yaml
```

Windows PowerShell:

```powershell
Copy-Item config.example.yaml config.yaml
```

Do not commit `.env`, `config.yaml`, API keys, account credentials, or local runtime data to a public repository.

### Development environment

With the required dependencies installed:

```bash
make check
make install
make dev
```

Windows development script:

```powershell
.\scripts\windows\dev-stack-isolated.bat
```

Local launchers are also included:

```text
start-aigant.bat
start-aigant.ps1
start-aigant.vbs
```

After startup, configure a model provider and API key in the interface, then verify chat and task execution.

## Project Structure

```text
OneAgent/
├── backend/          Python backend, agent runtime, tasks, and channel services
├── evopanel/         Frontend, desktop application, and Tauri integration
├── skills/           Skills and related resources
├── docs/             User and developer documentation
├── scripts/          Development, build, and maintenance scripts
├── tools/            Supporting utilities
└── config.example.yaml
```

## Development

Install frontend dependencies and start the development server:

```bash
cd evopanel
pnpm install
pnpm dev
```

Create a production frontend build:

```bash
pnpm build
```

For desktop builds, use the scripts in `evopanel/package.json` after preparing Rust, Tauri, Node.js, and the required platform dependencies.

## Local Files and Version Control

The following remain local and are not uploaded:

- `.env`, private keys, tokens, API keys, and local account configuration
- `node_modules/`, `.venv/`, and other dependency directories
- Databases, logs, caches, and runtime state
- Build output and temporary files

Regular updates:

```bash
git add .
git commit -m "Describe your changes"
git push
```

Check `git status` before committing to avoid exposing sensitive information.

## License

This project contains modifications and extensions to existing code. Original copyrights, third-party rights, and license obligations remain effective regardless of product naming or repository location.

Read the applicable terms before use:

- [LICENSE](LICENSE)
- [NOTICE](NOTICE)
- [AUTHORS.md](AUTHORS.md)

The current license is the source-available **PolyForm Noncommercial License 1.0.0**. Personal, research, and non-commercial use is permitted; commercial use requires written authorization from the applicable rights holders. This is not an OSI open-source license.

## Acknowledgements

The project uses or draws on technologies and ecosystems including ZCode, LangGraph, LangChain, Model Context Protocol, Tauri, and OpenAI Codex. See [NOTICE](NOTICE) and the relevant component licenses for copyright and third-party terms.

---

<div align="center">
<strong>OneAgent</strong> · Current project source and resources
</div>
