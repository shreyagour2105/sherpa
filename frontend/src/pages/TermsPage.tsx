import { Link } from 'react-router-dom'
import { SiteFooter, SiteHeader } from '../components/SiteHeader'

export function TermsPage() {
  return (
    <div className="min-h-screen bg-[var(--paper)] text-[var(--ink)]">
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-6 pb-20 pt-6">
        <p className="text-xs font-semibold uppercase tracking-widest text-[var(--accent)]">Legal</p>
        <h1 className="mt-2 font-serif text-4xl tracking-tight sm:text-5xl">Terms of Service</h1>
        <p className="mt-3 text-sm text-[var(--ink)]/70">Last updated: December 1, 2026</p>
        <p className="mt-5 leading-relaxed text-[var(--ink)]/85">
          By accessing or using Sherpa 2.0 (&ldquo;Sherpa&rdquo;), you agree to these Terms of Service. If you do not
          agree, please discontinue use of the application.
        </p>

        <section className="mt-10 space-y-3" aria-labelledby="service-scope">
          <h2 id="service-scope" className="font-serif text-2xl">
            1. Educational Purpose &amp; Simulators
          </h2>
          <p className="leading-relaxed text-[var(--ink)]/80">
            Sherpa provides interactive technical lessons, practice exercises, challenge labs, projects, and assessments
            across 3D CAD, Digital Electronics, GitHub, Git Fundamentals, and MATLAB/GNU Octave. Practice simulators are
            original educational environments and are not affiliated with Onshape, GitHub, MathWorks, or any third-party
            software vendor.
          </p>
        </section>

        <section className="mt-10 space-y-3" aria-labelledby="accounts-auth">
          <h2 id="accounts-auth" className="font-serif text-2xl">
            2. Accounts, Google Sign-In &amp; Guest Access
          </h2>
          <p className="leading-relaxed text-[var(--ink)]/80">
            You may learn as a guest without signing in or authenticate via Google OAuth or email/password through
            Supabase Auth. You are responsible for maintaining the security of your credentials and for activity under
            your session. You may not attempt to access another user&rsquo;s account, forge authentication tokens, or
            tamper with XP, completions, or assessment records.
          </p>
        </section>

        <section className="mt-10 space-y-3" aria-labelledby="ai-voice-terms">
          <h2 id="ai-voice-terms" className="font-serif text-2xl">
            3. AI Tutoring &amp; Voice Features
          </h2>
          <p className="leading-relaxed text-[var(--ink)]/80">
            Ecto AI tutoring (powered by Google Gemini or optional AWS Bedrock when configured, or reviewed offline
            materials) and ElevenLabs voice narration/transcription are provided as learning aids subject to rate limits,
            request size limits, and daily/hourly usage quotas. AI responses may occasionally be incomplete or inaccurate;
            always verify critical engineering work independently.
          </p>
        </section>

        <section className="mt-10 space-y-3" aria-labelledby="acceptable-use">
          <h2 id="acceptable-use" className="font-serif text-2xl">
            4. Acceptable Use
          </h2>
          <p className="leading-relaxed text-[var(--ink)]/80">
            You agree not to abuse API endpoints, bypass rate limits or authentication controls, upload unlawful or
            oversized audio payloads, or submit prompt-injection attempts intended to subvert assessment restrictions.
          </p>
        </section>

        <section className="mt-10 space-y-3" aria-labelledby="termination-privacy">
          <h2 id="termination-privacy" className="font-serif text-2xl">
            5. Privacy, Termination &amp; Disclaimer
          </h2>
          <p className="leading-relaxed text-[var(--ink)]/80">
            Your use of Sherpa is also governed by our{' '}
            <Link to="/privacy" className="underline">
              Privacy Policy
            </Link>
            . Sherpa is provided &ldquo;as is&rdquo; without warranties of any kind. We may suspend or terminate access
            for violations of these terms, and you may stop using Sherpa or request account deletion at any time.
          </p>
        </section>
      </main>
      <SiteFooter />
    </div>
  )
}
