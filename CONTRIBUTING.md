# Contributing to tradgers

Thanks for considering a contribution. `tradgers` is a multi-provider LLM harness for portfolio-construction agents; contributions that broaden provider coverage, add tools, or sharpen agents are especially welcome.

## Quick Start

```bash
git clone https://github.com/11adyy/tradgers.git
cd tradgers
bun install
cp .env.example .env  # fill provider keys you plan to use
bun run typecheck
bun test
```

Run the CLI locally:

```bash
bun run tradgers -- --help
```

## Requirements

- **Bun** >= 1.1.0 (primary runtime + test runner)
- **Node** 20+ (for tooling parity)
- API keys only for providers/tools you touch — most tests mock external calls

## Project Layout

| Path | What lives here |
|---|---|
| `src/cli/` | CLI entry (`tradgers` binary) |
| `src/data/` | Provider clients + domain services (Alpaca, Yahoo, FRED, Tavily) |
| `src/tools/` | Inline tool registry — `listTools` / `callTool` |
| `src/tools/definitions/` | Individual tool definitions grouped by domain |
| `src/harness/providers/` | LLM provider adapters + shared tool-calling loop |
| `src/harness/agents/` | Specialist agents (screener, fundamental, ...) |
| `src/harness/pipeline/` | Stage orchestration |
| `scripts/` | One-off scripts (`smoke-tools.ts` etc.) |

## What to Work On

Open issues labeled `good first issue` and `help wanted` are the easiest entry points. Common contribution shapes:

1. **Add a new LLM provider** — implement `BaseProvider` in `src/harness/providers/`, register in `index.ts`, add tool-adapter tests
2. **Add a new tool** — drop a Zod schema + handler in `src/tools/definitions/<group>/`, export through the registry
3. **Add or refine an analyst agent** — extend `BaseAgent`, define prompt + output schema, plug into pipeline
4. **Improve scoring/weights** — composite scoring lives in `orchestrator-agent.ts`; back changes with data
5. **Docs and examples** — sample artifacts, CLI usage walkthroughs, README clarifications

If your idea doesn't fit above, open an issue describing the problem before opening a PR.

## Workflow

1. Fork + branch off `main`: `git checkout -b feat/<short-name>`
2. Keep diffs small — one logical change per PR
3. Run before pushing:
   ```bash
   bun run typecheck
   bun test
   ```
4. For provider/tool changes, run `bun scripts/smoke-tools.ts` against at least one live key
5. Open a PR referencing any related issue

## Coding Conventions

- **TypeScript strict** — no `any` without justification; prefer `unknown` + narrowing
- **Zod schemas** are source of truth for tool I/O — derive types via `z.infer`
- **No HTTP transport between agent and tool** — tool calls stay in-process; new tools register through `InlineToolRegistry`
- **Pure handlers where possible** — push side effects (Alpaca orders, file writes) to the CLI/execute layer
- **Two-stage rule** — `run` produces artifacts only; `execute` is the single path that places orders. Don't blur this line.
- **Naming** — files `kebab-case.ts`, types `PascalCase`, functions/vars `camelCase`
- Match surrounding style; no formatter is enforced, but keep diffs clean

## Testing

- Co-locate tests next to source: `foo.ts` + `foo.test.ts`
- Use `bun test` — Bun's runner is the only supported one
- Mock external API calls; tests must run offline
- New tools require:
  - registry round-trip test
  - schema validation test (good + bad input)
- New providers require:
  - tool-adapter test (converting Zod → provider-native tool format)
  - tool-loop integration test against a recorded fixture

Aim for tests that cover behavior at the seam you're changing — not 100% line coverage for its own sake.

## Adding a Provider — Checklist

- [ ] Class extends `BaseProvider` or `OpenAICompatibleBase` if applicable
- [ ] Implements `chat` + tool-calling loop semantics matching `tool-loop.ts`
- [ ] Tool-format adapter (Zod → provider tool spec)
- [ ] Retry + error mapping through `loop-retry.ts`
- [ ] Registered in `src/harness/providers/index.ts`
- [ ] Model IDs documented in README provider table
- [ ] `.env.example` updated with required keys
- [ ] Tests: tool-adapter + at least one tool-loop fixture

## Adding a Tool — Checklist

- [ ] Zod input + output schemas in `src/tools/definitions/<group>/<name>.ts`
- [ ] Handler is a typed async function — no `this`, no class state
- [ ] Exported through group `index.ts` and registry
- [ ] Tests: schema validation + handler with mocked service
- [ ] If it hits a new external API, add a service in `src/data/services/`

## Commit Messages

Conventional Commits:

```
feat(providers): add Mistral provider
fix(tools): handle empty options chains
refactor(pipeline): split orchestrator scoring
docs: clarify run vs execute semantics
test(agents): cover constructor 40% cap edge case
```

Keep subject ≤ 72 chars. Body explains *why*, not *what*.

## Pull Requests

PR description should include:

- **What** — one-line summary
- **Why** — motivation, linked issue
- **How** — design notes, alternatives considered
- **Test plan** — commands run, manual checks

CI must pass: `typecheck` + `test`. Reviewers may request smoke runs for provider/tool changes.

## Security

Never commit keys, `.env`, or recorded responses containing PII or account IDs. If you find a security issue, see `SECURITY.md` (or email the maintainer) — do not open a public issue.

## Licensing

By contributing, you agree your contributions are licensed under the MIT License covering this repo.

## Code of Conduct

Be respectful. Critique code, not people. Maintainers may close issues/PRs that derail discussion.

---

Questions? Open a discussion in the Tradgers repository.
