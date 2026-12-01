# Sherpa — n8n Lesson Generation Setup & Testing Guide

This guide explains how to import, configure, execute, and test [`automation/n8n/lesson-generation.json`](../automation/n8n/lesson-generation.json) in **n8n Cloud** without hardcoding credentials.

---

## 1. Import the Workflow in n8n Cloud

1. Open your **n8n Cloud** workspace and click **Add workflow** → **Import from File**.
2. Select `automation/n8n/lesson-generation.json`.
3. Confirm the workflow opens with two triggers (**Webhook Trigger** and **Manual Trigger**) and zero embedded secrets.

---

## 2. Configure Variables & Credentials

### A. Backend Base URL (n8n Variable)
1. In n8n Cloud, go to **Settings → Variables** (or **Workflow Settings**).
2. Create a variable named `SHERPA_API_BASE_URL` and set it to your deployed Sherpa backend URL (for example `https://api.sherpa.example.com`).
   - Do **not** include a trailing slash.
   - If omitted, the workflow defaults to `http://localhost:8787` (useful only for self-hosted local n8n).

### B. Webhook Authentication Credential
1. Open the **Webhook Trigger** node.
2. Under **Credential for Header Auth**, click **Create New Credential**.
3. Set:
   - **Name**: `x-sherpa-automation-key` (or `Authorization`)
   - **Value**: a strong random secret stored only in n8n Credentials.

---

## 3. Workflow Execution Flow

1. **Trigger**: Accepts either an authenticated `POST` request to `/webhook/sherpa-lesson-generate` or a **Manual Trigger**.
2. **Validate & Clean Input**:
   - Enforces `courseTitle`, `topic` (3–300 chars), `educationalText` (>= 20 chars), `source` attribution (`title`, `usage`, optional `https://` `url`, `author`, `licence`).
   - Rejects unimplemented simulators (currently only `onshape-sim` is active in `SIMULATOR_REGISTRY`).
3. **Call Sherpa Bedrock Endpoint**: Calls `POST ${SHERPA_API_BASE_URL}/api/lessons/generate` (`{ tool, topic, difficulty }`).
4. **Validate Generated Lesson**: Checks `schemaVersion === 1`, `tool` match, registered `CAD_TARGET_IDS`, and declarative `completion` objects (never `eval`/strings). Marks `reviewStatus: "pending_educational_review"` and `publishable: false`.
5. **Generate Narration**: Expands each step and calls `POST ${SHERPA_API_BASE_URL}/api/voice/tts` (`{ text, voice: "ecto" }`). If TTS returns `501` or is offline, marks `audioStatus: "unavailable_fallback"` without failing the pipeline.
6. **Assemble Review Package**: Returns `{ status: "pending_educational_review", publishable: false, lessonId, narrationCount, narrationMetadata, lesson }`.

---

## 4. Testing Before the Live Backend Is Ready

You can verify the entire validation and narration-assembly flow before Member 1's AWS Bedrock and ElevenLabs endpoints are live:

1. In n8n Cloud, click **Manual Trigger** → **Edit Output** (or **Pin Data** on **Validate & Clean Input**) and paste the contents of `automation/n8n/fixtures/cad-lesson-request.json`.
2. Right-click **Call Sherpa Bedrock Endpoint** → **Pin Data** and paste the contents of `automation/n8n/fixtures/mock-generated-lesson.json`.
3. Click **Execute Workflow**:
   - **Validate & Clean Input** will pass (`valid: true`).
   - **Validate Generated Lesson** will verify the mock lesson against `CAD_CAPABILITIES` and output `reviewStatus: "pending_educational_review"`.
   - **Generate Narration (ElevenLabs TTS)** will safely fall back (`audioStatus: "unavailable_fallback"`) if `/api/voice/tts` is not yet live.
   - **Assemble Review Package** will output the complete reviewable JSON package.

### Testing via Webhook (Once Live Backend Is Deployed)

```bash
curl -X POST "https://<your-n8n-cloud-host>/webhook/sherpa-lesson-generate" \
  -H "Content-Type: application/json" \
  -H "x-sherpa-automation-key: <YOUR_SECRET>" \
  -d @automation/n8n/fixtures/cad-lesson-request.json
```

---

## 5. Educational Review & Content Rules

- All generated lessons leave the workflow with `publishable: false` and `reviewStatus: "pending_educational_review"`. A human reviewer must inspect and approve the lesson before adding it to `content/lessons/`.
- **Digital Electronics & Logic Design**: Reference-only study modules are provided in `automation/n8n/fixtures/digital-electronics-modules.json` with `interactive: false` and `status: "reference_only"` because no logic-circuit simulator is implemented in `SIMULATOR_REGISTRY` yet.
- **NotebookLM**: Use NotebookLM manually for source organization and attribution gathering, then paste the curated `educationalText` and `source` metadata into the webhook/manual payload.
