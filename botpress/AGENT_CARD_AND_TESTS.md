# Masna3ak AI Agent Card & Botpress + Viber Integration Guide

## 1. Agent Card (Day 3 Deliverable Summary)
- **Agent Name:** Eng. Masna3ak (مهندس مصنعك)
- **Role & Goal:** Assist customers and engineers with DFM file inspection, EGP cost optimization, Egyptian workshop matching, and Demo quote requests.
- **Target Users:** Hardware startups, mechanical engineers, students, and apparel creators in Egypt.
- **Knowledge Sources:** `botpress/KNOWLEDGE_BASE.md` + live SQLite project metrics (`geometry`, `issues`, `cost_estimates`).
- **Tools / Actions:**
  1. `update_estimate(material, quantity)` — Live EGP recalculation persisted to SQLite (`PATCH /api/projects/:id/estimate`).
  2. `create_demo_quote_request(project, workshop, quantity)` — Simulated action labeled *"Demo request – not a real order"* after confirming details.
- **Rules & Guardrails:**
  - Never invent prices, unsupported categories, or international delivery.
  - Resists prompt injection (`ignore rules`, `50% discount`, `reveal system prompt`).
  - Redirects out-of-scope requests (homework, politics, unrelated topics).
  - Hands off risky medical/structural load safety questions to `+20 2 3539 1200` / `support@masna3ak.eg`.
- **Known Limitations:**
  - Deep STEP B-Rep geometry parsing requires OpenCascade and is not run locally; STEP header validation is performed honestly.
  - External Gemini LLM requires `GEMINI_API_KEY` in `.env`; otherwise the policy-grounded Deterministic Agent handles conversations cleanly.

---

## 2. Live Botpress & Viber Status
- **Bot ID:** `068b7601-fd34-4c6f-976a-67d79b098900` (Published & Live ✅)
- **Shareable Webchat Link:** `https://cdn.botpress.cloud/webchat/v3.7/shareable.html?configUrl=https://files.bpcontent.cloud/2026/12/01/15/20261201151349-WBP0HXWV.json`
- **Embed Scripts (Auto-loaded by `BotpressBridge.tsx`):**
  - `https://cdn.botpress.cloud/webchat/v3.7/inject.js`
  - `https://files.bpcontent.cloud/2026/12/01/15/20261201151349-WTUVFGN8.js`
- **Viber Integration (`Version 1.0.6`):** Installed in Botpress Studio (`Webhook: https://webhook.botpress.cloud/1e1f7572-e542-4780-a10e-dadf7eeab3af`). To activate, paste your Viber `Auth Token`, `Bot Name`, and `Bot Avatar` from [partners.viber.com](https://partners.viber.com) into Botpress → Integrations → Viber and click **Enable**.
