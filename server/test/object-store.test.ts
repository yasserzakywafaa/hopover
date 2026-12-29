import { AddressInfo } from "node:net";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { after, before, test } from "node:test";

/** A local S3: lists what it holds (two keys a page) and deletes. The AWS SDK is pointed at it. */
const PREFIX = "test-env";
const keys = new Set<string>();
const s3 = createServer((request, response) => {
  const url = new URL(request.url!, "http://s3");
  if (request.method === "DELETE") {
    keys.delete(decodeURIComponent(url.pathname.split("/").slice(2).join("/")));
    return void response.writeHead(204).end();
  }
  const from = url.searchParams.get("continuation-token") ?? "";
  const found = [...keys].filter((key) => key.startsWith(url.searchParams.get("prefix") ?? "") && key > from).sort();
  const page = found.slice(0, 2);
  const more = found.length > page.length;
  response.setHeader("Content-Type", "application/xml");
  response.end(
    `<ListBucketResult><IsTruncated>${more}</IsTruncated>${more ? `<NextContinuationToken>${page[1]}</NextContinuationToken>` : ""}${page.map((key) => `<Contents><Key>${key}</Key></Contents>`).join("")}</ListBucketResult>`,
  );
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let store: any;
before(async () => {
  await new Promise<void>((done) => s3.listen(0, "127.0.0.1", done));
  Object.assign(process.env, {
    AWS_ENDPOINT_URL_S3: `http://127.0.0.1:${(s3.address() as AddressInfo).port}`,
    HOST_AWS_S3_BUCKET_NAME: "bucket",
    HOST_AWS_S3_KEY_PREFIX_DEV: PREFIX,
    HOST_AWS_S3_KEY_PREFIX_PROD: PREFIX,
    HOST_AWS_REGION: "eu-central-1",
    HOST_AWS_ACCESS_KEY: "test",
    HOST_AWS_SECRET_KEY: "test",
  });
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  store = require("../src/services/storage/objectStore");
});
after(() => void s3.close());

test("deleteFolder deletes every page of one move's files and nothing else", async () => {
  const mine = Array.from({ length: 5 }, (_, i) => `${PREFIX}/moves/a1/screens/${i}.jpg`);
  const others = [`${PREFIX}/moves/a12/snapshot.json`, `${PREFIX}/moves/b2/snapshot.json`, "other-env/moves/a1/snapshot.json"];
  [...mine, ...others].forEach((key) => keys.add(key));
  assert.equal(await store.deleteFolder("moves/a1/"), 5);
  assert.deepEqual([...keys].sort(), others.sort());
});

test("deleteFolder refuses anything that is not a folder", async () => {
  for (const folder of ["", "/", "moves", "moves/a1", "moves//", "/moves/"]) await assert.rejects(store.deleteFolder(folder), /Not a folder/, folder);
});
