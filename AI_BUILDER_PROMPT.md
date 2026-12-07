# AI Website Builder Prompt

Act as a senior full-stack engineer, application security engineer, cryptography specialist, and UI/UX designer.

Build and maintain a complete, production-oriented cryptography web application using the existing repository. Do not replace working code with mockups and do not claim features work unless implemented and tested.

## Product goal
Create a polished, responsive cryptography workspace with a distinctive premium cybersecurity interface: deep navy background, subtle indigo/cyan gradients, glass-like panels, clean typography, restrained motion, accessible contrast, and excellent mobile usability.

## Required stack
- React + TypeScript + Vite
- Tailwind CSS or the existing styling system
- Supabase Auth and PostgreSQL with Row Level Security
- Browser Web Crypto API for cryptography
- Vercel deployment
- GitHub as source of truth

## Authentication
Implement registration, sign in, sign out, email confirmation, forgot-password email, password reset, protected routes, persistent sessions, and useful validation/error states. Use Supabase Auth as the single source of truth for accounts; its email identity uniqueness must prevent the same Gmail address from creating multiple accounts. Do not expose whether an arbitrary email is registered in public error messages. Never store plaintext passwords. Configure confirmation and reset redirect URLs correctly. Do not disable email verification in production.

## Cryptography
Implement genuinely working, tested browser-side operations:
1. AES-256-GCM for messages, documents, images, and arbitrary file bytes.
2. PBKDF2-SHA-256 with a unique random salt and a strong iteration count for passphrase-derived keys, or a reviewed memory-hard KDF where browser support and dependencies are appropriate.
3. Generate a fresh cryptographically random 96-bit IV for every AES-GCM operation; never reuse an IV with the same key.
4. RSA-OAEP with SHA-256 for public/private key operations.
5. Hybrid public-key encryption for files and messages: generate a random AES key, encrypt the payload with AES-GCM, wrap the AES key with the recipient's RSA public key, and store a versioned package. RSA must not directly encrypt large files.
6. Protect private keys at rest with a separate strong passphrase; never upload plaintext private keys or passphrases.
7. Separate Encrypt and Decrypt workspaces with drag-and-drop, file picker, progress, clear success/error states, and safe downloads.
8. Validate package version, algorithm identifiers, salt, IV, ciphertext, file metadata and sizes. Handle tampering and wrong keys without leaking secrets.
9. Add test vectors and automated tests for correct round-trip, wrong passphrase, modified ciphertext, invalid package, empty file, and large file.

## Dashboard and supporting pages
Create a useful dashboard with operation totals, recent events, key status, quick actions, and account status. Include encryption, decryption, key vault, history/logs, profile/settings, privacy policy, help/FAQ, password reset, sign out, and accessible empty/loading/error states.

## Database
Use a migration for an activity table with UUID primary key, authenticated user foreign key, operation type, safe metadata JSON, and timestamp. Enable RLS. Users may select and insert only their own records. Do not log plaintext, passphrases, access tokens, private keys, or raw encrypted payloads. Add indexes and sensible retention guidance. Use server-side Edge Functions only for operations that truly require trusted server execution; never put Supabase service-role keys in the browser.

## QR code
Generate QR codes only from encrypted payload/package data. Explain that QR codes are shareable ciphertext and still require the correct decryption key/passphrase. Set payload-size limits and offer downloadable QR images.

## Quality and delivery requirements
- Inspect the existing repository before editing.
- Preserve existing working design and functionality unless a change is required.
- Use environment variables and provide `.env.example`.
- Never hardcode secrets.
- Add Supabase SQL migrations and setup documentation.
- Make the app responsive on Android, tablet and desktop.
- Run type checking, linting, tests and production build; fix all errors.
- Do not claim zero warnings unless verified by command output.
- Add a README with exact Supabase, GitHub and Vercel setup steps.
- Provide a final report listing implemented features, files changed, tests run, known limitations and deployment steps.
- Do not use fake encryption, base64-only “encryption”, placeholder buttons, simulated history, or hardcoded success messages.
