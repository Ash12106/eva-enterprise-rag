# Eva design notes (skills applied)
Design read: trust-first B2B product UI for faculty/executives + students,
restrained motion, medium density. Variance 4 / Motion 3 / Density 5.
- ui-ux-pro-max: accessibility first (contrast, focus, 44px targets),
  forms with visible labels, errors near action, charts labelled not color-only.
- hallmark: honest copy, no invented metrics, locked tokens, mobile 320-768
  verified, no italic display type, structural variety (hero login vs chat
  vs dark admin vs profile).
- refactoring-ui: spacing/type from scale, hierarchy by weight+color,
  depth via layered shadows.
- apple-design + emil: press feedback scale .97, ease-out, typing indicator,
  reduced-motion respected.
- heuristic-evaluation: system status pills, recognition over recall
  (chips, checklist), error recovery messages, user control (logout, delete).
- accessibility-audit: skip link, aria-live chat, role=alert errors,
  semantic nav/main/header, focus-visible rings.
Eva mechanism (DESIGN.md): tenant isolation, guardrail gate before
retrieval, senior-admin dashboard, approval-gated actions, audit log,
one server many organisations. UI surfaces each mechanism visibly.

Round 2 skills: animate, mobile-native, color-expert, design-motion,
impeccable (Operate mode), landing-page-design (one action: login),
uncodixfy (normal radii, quiet chrome), unslop (one bright element: hero),
security-and-hardening (headers, login rate limit 8 tries/5 min, scrypt,
session cookie), performance (no new deps, CSS only motion),
ponytail (no toast library, CSS), humanizer (copy).
Skipped with reason: gsap/scroll-world/three-js (demo tool, motion would
hurt trust), animate-expo (not React Native), shadcn/radix (no need,
native components), liquid-glass/canvas-ui (slop risk for admin tool),
job/resume/career skills (unrelated), apk/scrcpy (unrelated).
Smoke test: node smoke-test.mjs against fresh server.
