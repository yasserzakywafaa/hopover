/**
 * Uploads files/* to s3://hopover/mockups/ (eu-west-2), where the Swissli
 * website loads them from (swissli-website src/data/products.ts).
 *
 *   NODE_PATH=server/node_modules node marketing/mockups/upload.cjs            # upload
 *   NODE_PATH=server/node_modules node marketing/mockups/upload.cjs --public   # + public-read policy on mockups/*
 *
 * Credentials come from AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY.
 * --public adds one statement to the bucket policy (existing statements are kept).
 */
const fs = require("node:fs");
const path = require("node:path");
const { S3Client, PutObjectCommand, GetBucketPolicyCommand, PutBucketPolicyCommand } = require("@aws-sdk/client-s3");

const BUCKET = process.env.MOCKUPS_BUCKET || "hopover";
const PREFIX = "mockups/";
const s3 = new S3Client({ region: process.env.AWS_REGION || "eu-west-2" });
const TYPES = { ".png": "image/png", ".webp": "image/webp", ".jpg": "image/jpeg" };

(async () => {
  const dir = path.join(__dirname, "files");
  for (const name of fs.readdirSync(dir).sort()) {
    const type = TYPES[path.extname(name)];
    if (!type) continue;
    await s3.send(new PutObjectCommand({
      Bucket: BUCKET,
      Key: PREFIX + name,
      Body: fs.readFileSync(path.join(dir, name)),
      ContentType: type,
      CacheControl: "public, max-age=31536000, immutable",
    }));
    console.log(`uploaded s3://${BUCKET}/${PREFIX}${name}`);
  }

  if (process.argv.includes("--public")) {
    let policy = { Version: "2012-10-17", Statement: [] };
    try {
      policy = JSON.parse((await s3.send(new GetBucketPolicyCommand({ Bucket: BUCKET }))).Policy);
    } catch (error) {
      if (error.name !== "NoSuchBucketPolicy") throw error;
    }
    const sid = "PublicReadMockups";
    policy.Statement = policy.Statement.filter((s) => s.Sid !== sid);
    policy.Statement.push({ Sid: sid, Effect: "Allow", Principal: "*", Action: "s3:GetObject", Resource: `arn:aws:s3:::${BUCKET}/${PREFIX}*` });
    await s3.send(new PutBucketPolicyCommand({ Bucket: BUCKET, Policy: JSON.stringify(policy) }));
    console.log(`public read on s3://${BUCKET}/${PREFIX}*`);
  }
})().catch((error) => {
  console.error(error.name, error.message);
  process.exit(1);
});
