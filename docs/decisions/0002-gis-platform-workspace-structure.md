# ADR-0002: GIS Platform Workspace Structure & Monorepo Configuration

*   **Status**: `Approved`
*   **Date**: 2026-07-06
*   **Deciders**: Antigravity, USER
*   **Consulted**: USER

---

## 1. Context

We are constructing a production-grade, enterprise GIS platform based entirely on OpenStreetMap (OSM).
The workspace must serve two critical functions:
1.  Provide a structured, step-by-step curriculum detailing the underlying GIS concepts, equations, standards, and performance dynamics.
2.  Maintain clean, decoupled, production-ready, testable modules (e.g., coordinate conversion engines, database schemas, APIs, tileservers, frontend web mapping layers).

Combining curriculum and source code in a single generic package creates coupling, decreases testing reliability, and pollutes imports. We need a clear workspace architecture that permits isolated code development while organizing lessons linearly.

---

## 2. Options Considered

### Option A: Monolithic Single-Package Structure
*   **Summary**: Keep all source code, tests, and documentation files within a single nested directories list in the root workspace.
*   **Pros**: Simple layout; zero package workspace configuration overhead.
*   **Cons**: Lacks separation of concerns. Makes importing core TS engines in multiple apps (like NestJS API, worker processes, or Next.js web application) difficult. Harder to isolate unit tests.

### Option B: Monorepo Workspaces Layout (Selected)
*   **Summary**: Use standard npm workspaces. Organize code into domain packages under `packages/*` and education content under `docs/curriculum/`.
*   **Pros**:
    *   Strict modularity; compiles with absolute packages mapping.
    *   Code built during Phase 1 (such as CRS projections and distance calculations) becomes a reusable enterprise library (`@osm-platform/core-gis-math`) importable by other apps in future phases.
    *   Separate package boundaries facilitate distinct testing pipelines (e.g., Vitest).
*   **Cons**: Requires configuration of paths and tsconfig reference mappings.

---

## 3. Decision

We selected **Option B (Monorepo Workspaces)** using npm workspaces and TypeScript project paths mapping. This choice directly aligns with the Separations of Concerns (SoC) principles in the Global Constitution (`GEMINI.md`) and routing guidelines (`AGENTS.md`).

Scope of implementation:
1.  Root `package.json` configures `packages/*` workspaces.
2.  Root `tsconfig.json` defines absolute paths for package exports.
3.  Each phase's lessons are authored in `docs/curriculum/phase-[N]-[name]`.
4.  Reusable code packages are created inside `packages/`.

---

## 4. Consequences

*   **Positive Consequences**:
    *   Enforces Single Responsibility Principle at the package boundary.
    *   Enables creation of a reusable GIS math package (`@osm-platform/core-gis-math`) with 100% test coverage.
    *   Allows adding backend, frontend, and database services in later phases without affecting the learning docs.
*   **Negative Consequences (Trade-offs)**:
    *   Requires configuring TypeScript path mappings and using workspace flag execution commands (`-w`).
*   **Neutral Consequences / Tasks**:
    *   Developer must initialize workspaces with their own `package.json` files.

---

## 5. Security & Verification Impact

*   **Security Assessment**: Shared math libraries must contain zero credentials or external dependencies. Keeping it pure TypeScript reduces the supply-chain security surface area.
*   **Testing Strategy**: Use **Vitest** for fast testing execution and native ES Module support. Define unit tests for all mathematical conversions and GeoJSON validation routines.
