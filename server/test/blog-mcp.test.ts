import assert from "node:assert/strict";
import { AddressInfo } from "node:net";
import { test } from "node:test";

/* eslint-disable @typescript-eslint/no-require-imports */
const express = require("express");
const { Client } = require("@modelcontextprotocol/sdk/client/index.js");
const { StreamableHTTPClientTransport } = require("@modelcontextprotocol/sdk/client/streamableHttp.js");
const { parseMcpKeys, findMcpKey } = require("../src/mcp/mcpKeys");
const { createMcpRouter } = require("../src/mcp/mcpRouter");
const { registerBlogTools } = require("../src/mcp/tools/blogTools");
const { slugify, unsafeContentReason, excerptFrom, isHttpsUrl } = require("../src/services/blog/blogContent");
/* eslint-enable @typescript-eslint/no-require-imports */

const KEY_A = "a".repeat(40);
const KEY_B = "b".repeat(40);

test("MCP_KEYS: valid entries kept, short or malformed ones dropped", () => {
  const keys = parseMcpKeys(` yasser:${KEY_A} , partner:${KEY_B}, short:abc, :${KEY_A}, bad name:${KEY_A}, nocolon`);
  assert.deepEqual(
    keys.map((k: { name: string }) => k.name),
    ["yasser", "partner"],
  );
  assert.equal(findMcpKey(keys, KEY_B)?.name, "partner");
  assert.equal(findMcpKey(keys, KEY_A.slice(0, -1)), undefined);
  assert.equal(findMcpKey(keys, undefined), undefined);
  assert.deepEqual(parseMcpKeys(undefined), []);
});

test("slugs, excerpts, URLs", () => {
  assert.equal(slugify("Moving from Squarespace — to Shopify in 2026!"), "moving-from-squarespace-to-shopify-in-2026");
  assert.equal(slugify("Größe & Café"), "grosse-cafe");
  assert.equal(slugify("!!!"), "");
  assert.ok(slugify("x ".repeat(100)).length <= 80);
  assert.equal(excerptFrom("## Intro\n\nHello **world**, see [docs](https://x.y)."), "Hello world , see docs.");
  assert.ok(excerptFrom("word ".repeat(100), 50).endsWith("…"));
  assert.equal(excerptFrom("- e-commerce tips\n- 2. more"), "e-commerce tips 2. more");
  assert.ok(isHttpsUrl("https://cdn.x/y.png"));
  assert.ok(!isHttpsUrl("http://cdn.x/y.png"));
  assert.ok(!isHttpsUrl("nope"));
});

test("unsafe Markdown is refused with a reason", () => {
  for (const bad of ["<script>alert(1)</script>", "<IFRAME src=x>", '<img src=x onerror="a()">', "[x](javascript:alert(1))", "<form action=x>"]) {
    assert.ok(unsafeContentReason(bad), bad);
  }
  for (const ok of ["Turn on = save time", "## Heading\n\nA [link](https://hopover.net) and `code`.", "Formula: one = two", "<em>fine</em>"]) {
    assert.equal(unsafeContentReason(ok), undefined, ok);
  }
});

test("MCP endpoint: refuses unknown keys, lists tools with a URL key or a Bearer header", async () => {
  const app = express();
  app.use(express.json());
  app.use(createMcpRouter({ name: "hopover", version: "test", keys: `yasser:${KEY_A}`, registerTools: registerBlogTools }));
  const server = app.listen(0);
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  try {
    const init = {
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } },
    };
    const headers = { "content-type": "application/json", accept: "application/json, text/event-stream" };
    assert.equal((await fetch(`${base}/mcp`, { method: "POST", headers, body: JSON.stringify(init) })).status, 401);
    assert.equal((await fetch(`${base}/mcp/${KEY_B}`, { method: "POST", headers, body: JSON.stringify(init) })).status, 401);
    assert.equal((await fetch(`${base}/mcp/${KEY_A}`, { method: "GET" })).status, 405);

    for (const transport of [
      new StreamableHTTPClientTransport(new URL(`${base}/mcp/${KEY_A}`)),
      new StreamableHTTPClientTransport(new URL(`${base}/mcp`), { requestInit: { headers: { Authorization: `Bearer ${KEY_A}` } } }),
    ]) {
      const client = new Client({ name: "test", version: "1" });
      await client.connect(transport);
      const { tools } = await client.listTools();
      assert.deepEqual(tools.map((t: { name: string }) => t.name).sort(), ["create_post", "delete_post", "get_post", "list_posts", "update_post"]);
      // Input validation runs before any database call.
      const bad = await client.callTool({ name: "create_post", arguments: { title: "Hi", body: "short" } });
      assert.equal(bad.isError, true);
      await client.close();
    }
  } finally {
    server.close();
  }
});
