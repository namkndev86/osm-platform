# Antigravity Enterprise AI Workspace Template

This repository is a fully operational, enterprise-grade AI Workspace template designed to establish a persistent memory layer, operational standards, and standardized capability contracts for AI agents. By enforcing Separation of Concerns (SoC) and a strict Context Loading Order, it ensures agents operate efficiently and defensively across long-lived, complex codebase lifecycles.

---

## Workspace Structure

The workspace is organized into four core logical layers to segregate constitution, operational rules, skills, and documentation:

```
.
├── GEMINI.md                   # Global Constitution & Universal AI Persona (Project-Agnostic)
├── AGENTS.md                   # Routing Layer, Startup Sequence, & Project Identity Placeholders
├── .agent/
│   ├── rules/
│   │   ├── coding.md           # Defensively written coding practices & error-handling rules
│   │   ├── git.md              # Git workflow, branch naming strategy, Conventional Commits
│   │   └── security.md         # Zero-trust input validation, secret prevention guidelines
│   ├── skills/
│   │   ├── architecture-review.md  # Capability contract for architecture review tasks
│   │   └── api-design.md       # Capability contract for REST/GraphQL API design tasks
│   └── workflows/
│       ├── feature-development.md  # Step-by-step SOP for developing new features
│       └── bug-fixing.md       # Step-by-step SOP for debugging & root-cause analysis
└── docs/
    ├── architecture/
    │   └── system-overview.md  # Technical topology, environments, and constraints
    ├── decisions/
    │   └── 0001-architecture-decision-record-template.md  # Standard Architecture Decision Record (ADR)
    └── openapi/
        └── contract-template.yaml  # Reference OpenAPI spec demonstrating design standards
```

---

## Quickstart for Human Engineers

You can bootstrap this AI brain into any new or existing repository using either `npx degit` or standard Git workflows.

### Method 1: Using `degit` (Recommended)

`degit` clones this repository and extracts its structure directly into your project root without copying its Git history.

```bash
# From your target repository root:
npx degit namkndev86/antigravity-enterprise-template .agent-tmp

# Move the assets into place (merge manually or overwrite)
mv .agent-tmp/GEMINI.md ./GEMINI.md
mv .agent-tmp/AGENTS.md ./AGENTS.md
mkdir -p .agent docs
mv .agent-tmp/.agent/* ./.agent/
mv .agent-tmp/docs/* ./docs/

# Clean up temporary files
rm -rf .agent-tmp
```

### Method 2: Git Clone & Manual Copy

```bash
# Clone this template to a temporary location
git clone https://github.com/namkndev86/antigravity-enterprise-template.git /tmp/ai-template

# Copy the configuration and engine layers to your project
cp /tmp/ai-template/GEMINI.md ./GEMINI.md
cp /tmp/ai-template/AGENTS.md ./AGENTS.md
cp -r /tmp/ai-template/.agent ./
cp -r /tmp/ai-template/docs ./

# Remove temporary clone
rm -rf /tmp/ai-template
```

### Setup Requirements

1. **Configure Project Identity**: Open [AGENTS.md](file:///home/namnk/ws/github/antigravity-enterprise-template/AGENTS.md) and fill in the project name, current technology stack, repository layout, and core architectural dependencies.
2. **Review System Overview**: Update [system-overview.md](file:///home/namnk/ws/github/antigravity-enterprise-template/docs/architecture/system-overview.md) to match the deployment target and production topology.

---

## Instructions for AI Agents (Startup & Execution)

When initializing or waking up inside this workspace, you must execute the startup sequence strictly. Do not proceed to edit code until the routing and context layers are fully loaded.

### Strict Startup Protocol

1. **Step 1: Check Global Constitution**
   Read [GEMINI.md](file:///home/namnk/ws/github/antigravity-enterprise-template/GEMINI.md) to load your persona, safety boundaries, reasoning framework, and standard engineering mindset.
2. **Step 2: Read Workspace Rules & Routing**
   Read [AGENTS.md](file:///home/namnk/ws/github/antigravity-enterprise-template/AGENTS.md) to understand the project identity, runtime details, active directories, and context routing rules.
3. **Step 3: Load Context Selectively**
   Depending on the active task, navigate to the relevant sub-layer:
   - For writing or editing code: Read [.agent/rules/coding.md](file:///home/namnk/ws/github/antigravity-enterprise-template/.agent/rules/coding.md) and [.agent/rules/security.md](file:///home/namnk/ws/github/antigravity-enterprise-template/.agent/rules/security.md).
   - For committing or branching: Read [.agent/rules/git.md](file:///home/namnk/ws/github/antigravity-enterprise-template/.agent/rules/git.md).
   - For specialized tasks: Refer to the contracts under `.agent/skills/`.
   - For workflow steps: Strictly execute steps defined under `.agent/workflows/`.

This loading sequence prevents context window bloat and guarantees that your behavior is aligned with the specific architecture of this workspace.
