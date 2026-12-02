# Practical-scene vocabulary coverage

This complements (does not replace) the JMdict common-entry audit. The curated scene manifest is independent of JMdict's common flag, uses exact display+reading pairs, and is not an official JLPT list or a complete dictionary. Source references in the catalog guide topic selection; they do not individually certify all entries or license copying definitions.

Run from repository root:

- `node tools/audit_practical_vocab_coverage.js` — report to stdout, no writes.
- `node tools/audit_practical_vocab_coverage.js --write` — refresh the committed report after vocabulary/catalog edits.
- `node tools/audit_practical_vocab_coverage.js --check` — detect a stale committed report.
- `node tests/practical-vocab.test.js` — verify all manifest-approved entries retain exact forms, meaning, manual POS, group 3 conjugation and merge deduplication.

Coverage outcomes: exact; explicitly listed variant; reading_review (surface exists but requested reading differs); missing; phrase_only (productive scene expression retained for conversation practice, not a missing lexical entry). Only exact/variant count as covered. Candidate list is review-only; do not automatically publish missing entries. Review spelling, reading, sense, Traditional Chinese meaning, full POS and verb group, and label any inferred JLPT level as estimated. Use stable entry IDs for additions and preserve existing rows. For future supplemental releases, extend approvedBatch and version the corresponding tests. No audio gate for text, no NAS write, no third-party scraping. Audio availability is a separate inventory and is not measured by this audit.

The audit reads the checked-in core overlay and additive sources rather than a historical TSV. It is a source-inventory check, not a browser deployment test, upstream CSV verification, or NAS health check. CI may run the commands independently of the existing common dictionary rebuild.
