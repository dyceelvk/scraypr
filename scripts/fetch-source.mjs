import { S3Client, GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const bucket = process.env.R2_BUCKET || "holupp-media";
const key = process.env.SCRAYPR_SOURCE_KEY || "scraypr/source.tar.gz";
const accountId = process.env.R2_ACCOUNT_ID;

if (!accountId || !process.env.R2_ACCESS_KEY_ID || !process.env.R2_SECRET_ACCESS_KEY) {
  throw new Error(
    "R2_ACCOUNT_ID, R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY are required to fetch the Scraypr source bundle.",
  );
}

const client = new S3Client({
  region: "auto",
  endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
  },
});

const downloadUrl = await getSignedUrl(
  client,
  new GetObjectCommand({ Bucket: bucket, Key: key }),
  { expiresIn: 900 },
);

const response = await fetch(downloadUrl);
if (!response.ok) {
  throw new Error(`Failed to download the Scraypr source bundle: HTTP ${response.status}`);
}

const tarball = Buffer.from(await response.arrayBuffer());
const stagingDir = mkdtempSync(join(tmpdir(), "scraypr-source-"));
const tarballPath = join(stagingDir, "source.tar.gz");
writeFileSync(tarballPath, tarball);

execFileSync("tar", ["xzf", tarballPath, "-C", process.cwd()]);
console.log(`scraypr: source bundle extracted from s3://${bucket}/${key}`);
