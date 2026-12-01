import { mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { sha256 } from '../lib/text'

/**
 * File-based narration cache. File name = optional stable key + content hash, so editing
 * narration (or changing voice/model) produces a new file instead of serving stale audio.
 */
export class AudioCache {
  readonly dir: string

  constructor(dir: string) {
    this.dir = dir
  }

  static textHash(text: string, voiceId: string, model: string): string {
    return sha256(`${voiceId}\n${model}\n${text}`).slice(0, 16)
  }

  fileName(text: string, voiceId: string, model: string, key?: string): string {
    const stem = key ? key.replace(/[^a-z0-9-]+/gi, '_') : 'tts'
    return `${stem}-${AudioCache.textHash(text, voiceId, model)}.mp3`
  }

  async read(file: string): Promise<Buffer | null> {
    try {
      const p = path.join(this.dir, file)
      if ((await stat(p)).size === 0) return null
      return await readFile(p)
    } catch {
      return null
    }
  }

  async write(file: string, data: Buffer): Promise<void> {
    await mkdir(this.dir, { recursive: true })
    const tmp = path.join(this.dir, `.${file}.${process.pid}.tmp`)
    await writeFile(tmp, data)
    await rename(tmp, path.join(this.dir, file))
  }
}
