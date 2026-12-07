# Crypta — Secure Cryptography Workspace

A React + TypeScript + Vite starter for browser-side file/message encryption, Supabase authentication, and private activity history.

## Included

- Supabase email/password registration, login, email confirmation, password reset and sign out.
- Supabase Auth email uniqueness (one account identity per email).
- AES-256-GCM encryption and decryption for text and arbitrary files.
- PBKDF2-SHA-256 passphrase derivation (310,000 iterations).
- RSA-OAEP 3072-bit key-pair generation and passphrase-protected private-key export.
- Supabase activity history with Row Level Security.
- Dashboard, key vault, privacy, help, settings and QR-code UI.
- Responsive interface.

## Requirements

- Node.js 20+ and npm.
- A Supabase project.
- HTTPS in production. Web Crypto is available on localhost and secure contexts.

## 1. Install

```bash
npm install
cp .env.example .env
```

Open `.env` and set:

```env
VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_OR_PUBLISHABLE_KEY
```

Only use the Supabase anon/publishable key in the browser. **Never put the service-role key in frontend code or Vercel client environment variables.**

## 2. Configure Supabase

1. Open Supabase Dashboard → Authentication → Providers → Email.
2. Enable email/password sign-in and require email confirmation.
3. Set the Site URL to your deployed HTTPS URL.
4. Add allowed redirect URLs for your Vercel domain and `http://localhost:5173/**`.
5. Configure SMTP for reliable production email delivery. Supabase's default mail service is rate-limited.
6. Open SQL Editor and run `supabase/migrations/001_initial_schema.sql`.
7. Confirm the `crypto_activities` table has RLS enabled.

Supabase Auth manages unique email identities. If a user tries to register an email already in use, registration is rejected or a privacy-preserving response is returned depending on project settings. Do not create a second client-side account table to enforce uniqueness.

## 3. Run locally

```bash
npm run dev
```

Open `http://localhost:5173`.

## 4. Build

```bash
npm run build
npm run preview
```

## 5. Deploy to Vercel

1. Push this project to a GitHub repository.
2. Import the repository in Vercel.
3. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` under Project Settings → Environment Variables.
4. Deploy.
5. Add the final Vercel URL to Supabase Authentication → URL Configuration → Redirect URLs.

## Cryptography format

The app uses an authenticated AES-GCM package with version, salt, IV, KDF name, iteration count, ciphertext, and optional original filename/MIME type. The salt and IV are not secret. Never reuse an AES-GCM IV with the same key; this implementation generates a fresh random 96-bit IV for each encryption.

RSA-OAEP is used for public/private key operations and key-pair generation. The included UI currently demonstrates key generation and protected private-key export; it does not yet implement a complete recipient-based hybrid file-sharing workflow. For large-file public-key encryption, use hybrid encryption: generate a random AES key, encrypt file bytes with AES-GCM, then wrap only the AES key using the recipient's RSA public key. Add recipient key import, sender/recipient identity verification, and package-format validation before using this in production.

## Important security notes

- Encryption/decryption in this starter runs in the browser. The app does not upload plaintext messages or file contents to Supabase.
- Supabase stores account data and activity metadata only. Do not place secrets or plaintext in `details`.
- A user's encryption passphrase is not the Supabase login password. Losing the encryption passphrase means the encrypted data cannot be recovered.
- The protected private-key package is encrypted using a separate passphrase. Keep a secure offline backup.
- A public key can be shared; a private key must remain secret. A public/private key is not itself a password.
- The current activity UI records operation metadata, not decrypted content.
- This is a functional educational starter, not a security-audited product. Do not rely on it for regulated or high-value secrets without independent cryptographic review, threat modelling, penetration testing, secure recovery design, and audit logging review.
- Consider content security policy, dependency scanning, rate limiting, abuse monitoring, secure SMTP, and a professional security audit before production.

## File format

Encrypted downloads are JSON packages named `*.crypta.json`. Keep the original encrypted package and the correct passphrase. The format is versioned to allow future migration.
