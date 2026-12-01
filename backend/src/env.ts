import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { config } from 'dotenv'

/** Loads backend/.env first, then the repo-root .env (as described in the root .env.example). */
const backendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
config({ path: [path.join(backendDir, '.env'), path.join(backendDir, '..', '.env')], quiet: true })
