# Domain docs

**Layout:** single-context. `GLOSSARY.md` at the repo root, ADRs in `docs/adr/`.

## Reading

- `GLOSSARY.md`: read before naming anything (code identifiers, UI copy, issue titles, specs). Use its terms; each `_Avoid_` list names the words to replace.
- `docs/adr/`: read the ADRs touching an area before changing it. They record decisions that look surprising from the code alone.

## Writing

The `domain-modeling` skill owns both formats. In short:

- Add a term to `GLOSSARY.md` the moment it is resolved. Entries hold definitions only; specs, plans and implementation choices live in `docs/product.md` and `docs/architecture.md`.
- Write an ADR (`docs/adr/NNNN-slug.md`, numbered after the highest existing one) only for a decision that is hard to reverse, surprising without context, and the result of a real trade-off.
