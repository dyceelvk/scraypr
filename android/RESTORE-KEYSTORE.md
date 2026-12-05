# Restoring the Android signing key

The keystore is backed up in **three** places. Any one of them is enough.

## 1. Supabase (fastest — no file needed)

Project `RielOS` (`coomxksuhcmjykpyerty`), table `scraypr_keystore_backup`,
row id `scraypr-android-release-v1`. The column `payload_b64` is the whole
`scraypr-signing-keys-20261202.tar.gz` (keystore + credentials) as base64.

```sql
-- run in the Supabase SQL editor, then copy the output into a file
select payload_b64 from scraypr_keystore_backup where id = 'scraypr-android-release-v1';
```

```bash
# then, locally
tr -d '\n' < payload.b64 | base64 -d > scraypr-signing-keys.tar.gz
sha256sum scraypr-signing-keys.tar.gz   # must be ace956c0…a9c0c3a
tar xzf scraypr-signing-keys.tar.gz
```

Integrity is self-checking: the stored `sha256` column is the digest of the
decoded bytes, so a truncated copy is detectable without a second source.

## 2. Dropbox

`/Sportykit Backups/scraypr-backup-2026-12-02.tar.gz` → `android/scraypr-signing-keys-20261202.tar.gz`

## 3. Cloudflare R2

`holupp-media/scraypr/backups/scraypr-backup-2026-12-02.tar.gz` (same archive)

---

## After restoring

```bash
export SCRAPYR_KEYSTORE=/secure/path/scraypr-release.jks
export SCRAPYR_KEYSTORE_PASSWORD=…    # in scraypr-release.txt
export SCRAPYR_KEY_ALIAS=scraypr
export SCRAPYR_KEY_PASSWORD=…
cd android && gradle :app:assembleRelease
```

Verify you restored the *right* key before shipping — the certificate must match
this fingerprint, or existing installs will refuse the update:

```
SHA-256: 5A:18:4C:37:56:D1:FF:42:7B:21:70:7C:21:7C:3D:5A:DA:46:F9:2C:B4:C8:6F:C0:19:39:5A:65:E4:FD:45:7A
apksigner verify --print-certs app/build/outputs/apk/release/app-release.apk
```

**Never** commit the keystore or its passwords to the GitHub repo — `.gitignore`
already blocks `*.jks` and `*.keystore`.
