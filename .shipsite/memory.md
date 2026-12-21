# Site memory

<!-- site-memory/1 -->

What this site's agents (the engineer, its repairs, the designer and the maker) decided and learned, so a mistake fixed once stays fixed.
Every build, repair and design run reads it first. It is your file: edit, add or delete any line, and add sections of your own.
One line per entry: `- date · what — why: reason (from where)`.
An owner decision that relays your words reads `- date · intent — owner's words: "…" — examples, not rules: … — why: …`: your words kept verbatim, the intent in one sentence, and what you named only as an example.

## Owner decisions
- 2026-12-14 · 站长已明确：本站变现按「免费 + 广告」来做（原话："好, 先按免费 + 广告来做"）。后续方案、定价与页面一律按免费+广告执行，不保留收费档位。 — owner's words: "好, 先按免费 + 广告来做" — why: 用于等待中的商务模式确认与后续定价阶段，避免再问一次。 (from dijiang:turn_e4185ddc3d1e40de91e5)

## Never do
_(none yet)_

## Product decisions
_(none yet)_

## Open issues
- 2026-12-21 · open: build check fails only on tool-sample-floor:audio-normalize/normalize ("expected state success, observed working"). Video tool line cleared. aria-disabled fixes in NormalizerTool/VideoNormalizerTool/AudioInvertTool (from run_793923ba-156)

## Lessons
- 2026-12-21 · loudnorm.com home h1 must contain the keyword in search order — "Audio normalization online"; the comp's short h1 "Normalize audio online" is refused by the platform's factory_qa_copy check (h1_missing_keyword) and canno — why: 2026-12-21 design run settled the comp h1 as "Normalize audio online", but the build check blocks a keyword-less h1 (h1_missing_keyword:/, 2026-12-21 run); platform floor outranks the comp drawing. (from run_793923ba-156)
- 2026-12-21 · loudnorm.com design direction settled: cool paper #F0F3F2 + deep-teal instrument card #10323C + amber #E8A23B; h1 exactly "Normalize audio online"; tool node must be a shell-level sibling of the hero; render fixes go in  — why: 2026-12 design run: render 1 measured 8 findings, all fixed document-side; relearning the palette/h1/placement cost a full check round. (from run_0c60db2c-15a-design)
- 2026-12-21 · Render fixes go into visual_recipe.css and components prose via check_design (contrast border #7E939A, hover/pressed fill answers, :active on choose, fluid lufs-scale max-width 560px, header flex-wrap, no hairline rules, — why: Turn-1 render measured overflow, 2.1:1 control borders, hairline design-tells and missing error state; both check_design passes in turn 2 came from document edits only, renders_left stayed 0. (from run_23c26c9d-f09-design)
- 2026-12-17 · 本站首页 h1 必须用完整主关键词词序 "Audio Normalizer Online"，不能只写 "Audio Normalizer"。 — why: 渲染器拒绝缺关键词的 h1，理由是丢失主关键词 audio normalization online 的词序覆盖。 (from run_4c382b9b-50c-design)
- 2026-12-17 · 工具（tool 节点）必须与 hero 节点平级放在 shell children 里，嵌在 hero 的 children 内会被剥离，导致渲染出的页面没有工具。 — why: 2026-12 设计回合：check_design 拒绝 hero children 里的 tool 节点；改为平级后通过。 (from run_4c382b9b-50c-design)
- 2026-12-14 · 首页修复方式：render_draft 额度只有一次，measured_broken 的修复必须写进契约文档（组件标准/visual_recipe.css），不要试图重画首屏。 — why: 2026-12-14 设计回合：渲染后 measured_broken 共 10 条，全部以文档字段修复并通过 check_design；重画会浪费仅有的渲染额度。 (from run_8a2917b6-648-design)
