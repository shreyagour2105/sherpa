/**
 * Verifies AWS credentials, region, Claude model availability, permissions and a real inference,
 * and prints measured latency. Usage: npm run check:bedrock -w backend
 */
import '../src/env'
import { BedrockClient, ListFoundationModelsCommand, ListInferenceProfilesCommand } from '@aws-sdk/client-bedrock'
import { BedrockLlm } from '../src/services/llm'

const region = process.env.AWS_REGION?.trim()
const modelId = process.env.BEDROCK_MODEL_ID?.trim()
const ok = (m: string) => console.log(`  ✓ ${m}`)
const bad = (m: string) => console.log(`  ✗ ${m}`)

console.log('Sherpa — AWS Bedrock check\n')
if (!region) {
  bad('AWS_REGION is not set in .env')
  process.exit(1)
}
ok(`Region: ${region}`)

const ctl = new BedrockClient({ region })
try {
  const models = await ctl.send(new ListFoundationModelsCommand({ byProvider: 'Anthropic' }))
  const list = models.modelSummaries ?? []
  ok(`Credentials work. ${list.length} Anthropic models listed in ${region}:`)
  for (const m of list) console.log(`      ${m.modelId}  [${(m.inferenceTypesSupported ?? []).join(', ')}]`)
} catch (e) {
  bad(`Could not list models: ${(e as Error).name}: ${(e as Error).message}`)
  console.log('    → Check `aws sts get-caller-identity` and the bedrock:ListFoundationModels permission.')
  process.exit(1)
}

try {
  const profiles = await ctl.send(new ListInferenceProfilesCommand({ maxResults: 100 }))
  const claude = (profiles.inferenceProfileSummaries ?? []).filter((p) => /anthropic|claude/i.test(p.inferenceProfileId ?? ''))
  ok(`${claude.length} Claude inference profiles (newer models usually need one of these ids):`)
  for (const p of claude) console.log(`      ${p.inferenceProfileId}`)
} catch (e) {
  console.log(`  ! Could not list inference profiles (${(e as Error).name}); continuing.`)
}

if (!modelId) {
  bad('BEDROCK_MODEL_ID is not set. Copy an id from the lists above into .env and run again.')
  process.exit(1)
}

const llm = new BedrockLlm(region, modelId, 30_000)
const times: number[] = []
for (let i = 0; i < 3; i++) {
  try {
    const r = await llm.complete({ system: 'Reply with a JSON object only.', user: 'Return {"ok": true, "word": "<one word describing CAD extrusion>"}', maxTokens: 50 })
    times.push(r.latencyMs)
    if (i === 0) ok(`Inference OK with ${modelId}: ${r.text.trim().slice(0, 120)}`)
  } catch (e) {
    bad(`Inference failed with ${modelId}: ${(e as Error).message}`)
    console.log('    → Enable model access in the Bedrock console, use an inference profile id (apac./us. prefix) and allow bedrock:InvokeModel.')
    process.exit(1)
  }
}
times.sort((a, b) => a - b)
ok(`Latency over 3 small calls: min ${times[0]} ms, median ${times[1]} ms, max ${times[2]} ms`)
