# Production authentication recovery

Sherpa's Render deployment is a single Express service that serves the Vite bundle. The browser now obtains the public Supabase configuration from `GET /api/auth/session` at runtime. Deploy-specific Supabase keys are not baked into Docker/Vite assets.

## Render settings

Set these on the `sherpa` web service and trigger a clean deploy:

```text
SUPABASE_URL=https://ackkdfdwjzvzoukevurp.supabase.co
SUPABASE_ANON_KEY=<one complete public anon key from Supabase Project Settings → API Keys>
```

A modern `sb_publishable_...` key is supported. It may be stored in `SUPABASE_ANON_KEY`, or in `SUPABASE_PUBLISHABLE_KEY` if `SUPABASE_ANON_KEY` is removed. Do not concatenate old and new values. Do not add quotes. Never use the service-role key in either variable.

`VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` remain static-hosting fallbacks, but the Render Docker deployment deliberately does not bake them into the frontend. If retained, they must identify the same project and public key. Runtime `SUPABASE_*` values take precedence.

`SUPABASE_JWT_SECRET` is optional for legacy HS256 projects. It is server-only and must never contain an anon or publishable key. When it is absent, legacy access tokens are verified by the matching project's authenticated `/auth/v1/user` endpoint. Asymmetric tokens are verified against the project's JWKS. Every locally verified token requires the exact issuer, `authenticated` audience, valid signature, and valid expiry.

## Safe checks

`GET /api/auth/session` reports only a status and key type when configuration is invalid; it does not return a rejected key. Expected healthy fields are:

```json
{
  "authenticated": false,
  "guest": true,
  "user": null,
  "supabaseDiagnostic": { "status": "configured", "keyKind": "legacy_anon" },
  "supabaseConfig": { "url": "https://ackkdfdwjzvzoukevurp.supabase.co", "anonKey": "<public browser key>" }
}
```

The public browser key is necessarily delivered to the browser. It must not be copied into tickets, logs, screenshots, or handoff reports.

## Supabase dashboard checks

- Authentication → URL Configuration: site URL `https://sherpa-zjv9.onrender.com`.
- Redirect allow list: `https://sherpa-zjv9.onrender.com/auth/callback`.
- Authentication → Providers → Google: enabled with the existing Google client configuration.
- SQL Editor / migrations: confirm `supabase/migrations/001_user_progress_rls.sql` has been applied. The repository cannot determine remote migration state without database access.
- Confirm RLS remains enabled on `public.user_profiles` and `public.user_progress`, with `auth.uid() = user_id` policies.

## End-to-end acceptance

After the environment value is corrected and Render reports a successful deployment:

1. Open a private browser window and complete Google sign-in.
2. Confirm the callback posts to the project's `/auth/v1/token?grant_type=pkce` endpoint and receives a session.
3. Confirm `GET /api/auth/session` with the user access token returns `authenticated: true`.
4. Complete one lesson, reload, and confirm progress is restored for the same user.
5. Log out and confirm protected `/api/account/*` requests return `401` without a bearer token.
6. Test email/password sign-in and guest access independently.

Do not treat creation of a Supabase user alone as proof of a completed Sherpa session.
