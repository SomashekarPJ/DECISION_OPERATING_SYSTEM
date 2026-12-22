## Summary

Describe what this pull request changes and why.

## Scope & Checklist

- [ ] No hardcoded API keys, tokens, or `.env` files added (`GEMINI_API_KEY`, `GROQ_API_KEY`, etc.)
- [ ] Preserves deterministic math vs. advisory LLM boundary (no raw dataset rows sent to LLMs; official scores/contracts remain deterministic)
- [ ] UI layout and visual tokens preserved without unintended regressions (unless explicitly scoped)
- [ ] Passed `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build` locally
- [ ] Updated documentation (`README.md`, `docs/`, or `KNOWN_LIMITATIONS.md`) if behavior or API contracts changed

## Verification Evidence

Paste local command outputs (`npm test`, `npm run build`, screenshots if UI touched):
