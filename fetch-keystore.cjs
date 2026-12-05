// Pull the Android signing archive out of Postgres and land it on disk
// without printing its bytes.
const fs = require("fs");
const crypto = require("crypto");
const { Client } = require("pg");
require("dotenv").config({ path: "/home/user/scraypr/.env.local" });

(async () => {
  const c = new Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
  await c.connect();
  const t = await c.query("select to_regclass('public.scraypr_keystore_backup') as t");
  if (!t.rows[0].t) { console.log("table missing"); process.exit(2); }
  const cols = await c.query("select column_name from information_schema.columns where table_name='scraypr_keystore_backup'");
  console.log("columns:", cols.rows.map(r => r.column_name).join(","));
  const r = await c.query("select id, sha256, length(payload_b64) as len from scraypr_keystore_backup");
  console.log("rows:", JSON.stringify(r.rows));
  await c.end();

  const c2 = new Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
  await c2.connect();
  const one = await c2.query("select payload_b64, sha256 from scraypr_keystore_backup where id='scraypr-android-release-v1'");
  await c2.end();
  if (!one.rows.length) { console.log("row missing"); process.exit(3); }
  const b64 = String(one.rows[0].payload_b64 || "").replace(/\s+/g, "");
  const buf = Buffer.from(b64, "base64");
  fs.writeFileSync("/tmp/signing.tar.gz", buf);
  const sha = crypto.createHash("sha256").update(buf).digest("hex");
  console.log("bytes:", buf.length, "sha256:", sha, "stored:", one.rows[0].sha256 || "(none)");
})();
