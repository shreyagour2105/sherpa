import { Link } from 'react-router-dom'
import { SiteFooter, SiteHeader } from '../components/SiteHeader'

export function PrivacyPage() {
  return (
    <div className="min-h-screen bg-[var(--paper)] text-[var(--ink)]">
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-6 pb-20 pt-6">
        <p className="text-xs font-semibold uppercase tracking-widest text-[var(--accent)]">Legal</p>
        <h1 className="mt-2 font-serif text-4xl tracking-tight sm:text-5xl">Privacy Policy</h1>
        <p className="mt-3 text-sm text-[var(--ink)]/70">Last updated: December 1, 2026</p>
        <p className="mt-5 leading-relaxed text-[var(--ink)]/85">
          Sherpa 2.0 (&ldquo;Sherpa&rdquo;, accessible at{' '}
          <span className="font-mono text-sm">https://sherpa-zjv9.onrender.com</span>) is an interactive technical
          education platform. This Privacy Policy describes only the data practices actually implemented in Sherpa.
        </p>

        <section className="mt-10 space-y-3" aria-labelledby="auth-data">
          <h2 id="auth-data" className="font-serif text-2xl">
            1. Google Authentication &amp; Account Information
          </h2>
          <p className="leading-relaxed text-[var(--ink)]/80">
            You may use Sherpa&rsquo;s courses, simulators, and labs as a <strong>guest</strong> without creating an
            account. In guest mode, learning progress and preferences are stored only in your browser&rsquo;s{' '}
            <code className="text-xs">localStorage</code>.
          </p>
          <p className="leading-relaxed text-[var(--ink)]/80">
            If you choose to sign in with <strong>Google</strong> or email/password via <strong>Supabase Auth</strong>,
            Sherpa receives and stores only your account identifier (<code className="text-xs">sub</code>), email
            address, display name, profile avatar URL (when provided by Google), and authentication provider
            (<code className="text-xs">google</code> or <code className="text-xs">email</code>). Sherpa does not request
            access to your Google Drive, Gmail, Contacts, or Calendar.
          </p>
        </section>

        <section className="mt-10 space-y-3" aria-labelledby="supabase-storage">
          <h2 id="supabase-storage" className="font-serif text-2xl">
            2. Supabase Storage &amp; Learning Progress
          </h2>
          <p className="leading-relaxed text-[var(--ink)]/80">
            When you sign in, your profile metadata and verified learning progress (completed lesson, lab, project,
            practice, and assessment item IDs, XP, and completion timestamps) are stored in Supabase PostgreSQL tables
            (<code className="text-xs">user_profiles</code> and <code className="text-xs">user_progress</code>) protected
            by Row-Level Security (<code className="text-xs">auth.uid() = user_id</code>). When you sign in for the
            first time on a browser with existing guest progress, Sherpa migrates those completed lesson records to your
            account.
          </p>
        </section>

        <section className="mt-10 space-y-3" aria-labelledby="ai-tutoring">
          <h2 id="ai-tutoring" className="font-serif text-2xl">
            3. Gemini AI &amp; Optional Bedrock Tutoring
          </h2>
          <p className="leading-relaxed text-[var(--ink)]/80">
            When you ask Ecto a question, Sherpa sends your question, bounded recent tutor turns (up to 8 turns), and
            current lesson/simulator context to the Sherpa API. When live AI is configured, the backend forwards that
            request to Google <strong>Gemini</strong> (default <code className="text-xs">gemini-3.1-flash-lite</code>) or
            an optional configured AWS Bedrock provider. Server request logs record only HTTP method, path, status code,
            and latency—never request bodies, prompts, learner questions, or API keys. When live AI is not configured or
            unavailable, Sherpa answers from reviewed offline educational content on the server/browser.
          </p>
        </section>

        <section className="mt-10 space-y-3" aria-labelledby="voice-processing">
          <h2 id="voice-processing" className="font-serif text-2xl">
            4. ElevenLabs Voice Processing
          </h2>
          <p className="leading-relaxed text-[var(--ink)]/80">
            Voice features are optional. When ElevenLabs is configured and you click play or use microphone input,
            narration text is sent to ElevenLabs for text-to-speech synthesis, and recorded microphone audio (limited to
            2 MB per upload) is sent to ElevenLabs for speech-to-text transcription. Sherpa does not permanently archive
            your microphone recordings. When ElevenLabs is not configured, Sherpa operates in captions-only mode.
          </p>
        </section>

        <section className="mt-10 space-y-3" aria-labelledby="data-usage">
          <h2 id="data-usage" className="font-serif text-2xl">
            5. How We Use Data &amp; Security Controls
          </h2>
          <p className="leading-relaxed text-[var(--ink)]/80">
            We use your data solely to authenticate your session, prevent cross-account access and XP tampering, sync your
            learning progress, and deliver AI tutoring or voice responses you explicitly request. Sherpa does not sell
            your personal data or serve third-party advertising trackers. All API routes enforce rate limiting, strict
            CORS, security headers, and JWT verification.
          </p>
        </section>

        <section className="mt-10 space-y-3" aria-labelledby="rights-deletion">
          <h2 id="rights-deletion" className="font-serif text-2xl">
            6. Your Rights &amp; Account Deletion
          </h2>
          <p className="leading-relaxed text-[var(--ink)]/80">
            You can view your synced profile and progress on the <Link to="/account" className="underline">Account</Link>{' '}
            page, sign out at any time, and clear all browser-stored guest progress and preferences from{' '}
            <Link to="/settings" className="underline">Settings</Link>. To permanently delete your Supabase account and
            associated <code className="text-xs">user_profiles</code> / <code className="text-xs">user_progress</code>{' '}
            records (which cascade-delete when the auth user is removed), contact the Sherpa maintainers via the{' '}
            <a href="https://github.com/uvcederulo-json/sherpa/issues" className="underline">
              Sherpa GitHub repository
            </a>{' '}
            from your registered account or email, and we will remove your account record.
          </p>
        </section>
      </main>
      <SiteFooter />
    </div>
  )
}
