# VITAL security and privacy

## Scope and trust boundaries

VITAL is local-first. Android stores records in its application SQLite database and
private photos in its application directory. The PWA stores records in IndexedDB
under the site's browser origin. Neither store is an account, a cloud backup, or a
guarantee against a lost device, browser eviction, or access to an unlocked profile.
The PWA can fetch public barcode reference data; this must never transmit the user's
health logs, profile, photographs, or backup passphrase.

Treat imported files and network reference data as untrusted inputs. Backups must be
validated before a user confirms replacement, and replacement must be atomic. Do not
use real health data, photos, passwords, or backups in tests or issue reports.

## PWA passphrase-protected backup version 1

An encrypted export has a JSON envelope containing `format` (VITAL encrypted backup),
`version` (1), and standard Base64 strings `salt`, `iv`, and `ciphertext`. The payload is
the same UTF-8 version 1 backup JSON used by the plaintext export. The envelope is not
the same as the native Android plaintext backup.

VITAL uses the browser's [Web Cryptography API](https://www.w3.org/TR/WebCryptoAPI/):

- PBKDF2-HMAC-SHA256, 600,000 iterations, 16 random bytes of salt, to derive a
  non-exportable 256-bit key. The work factor follows the
  [OWASP PBKDF2-HMAC-SHA256 guidance](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html).
- AES-256-GCM, 12 random bytes of IV, 128-bit authentication tag, with the UTF-8
  string `VITAL encrypted backup v1` as authenticated additional data.
- Salt and IV are generated independently for each export. Passphrase code units are
  encoded as UTF-8 without trimming or normalizing. Passphrases are used locally and
  are not persisted by VITAL. There is no passphrase recovery.
- Decryption and format validation must both pass before the app asks whether to
  replace existing records. An invalid passphrase or modified ciphertext must leave
  existing records untouched.

Use a strong, unique passphrase and keep it separately from the backup. Plaintext
exports are still available and contain readable health records. Native encrypted
backups and cross-platform backup import are not implemented. Backup encryption
does not encrypt the active app database, protect it against same-origin script
compromise, or replace operating-system security. No exclusion from reporting is
implied by these current limitations.

## Report a security problem

Use the repository's private vulnerability reporting option if it is available.
Otherwise ask the maintainer for a private contact method instead of putting sensitive
details into a public issue. Describe the effect, affected version, and relevant
steps using test data only. Unintended disclosure, unauthorized changes to local
records, and destruction of existing records after a rejected import are security
problems.
