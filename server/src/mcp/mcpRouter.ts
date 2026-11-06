import express, { Request, Response, Router } from "express";

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import rateLimit from "express-rate-limit";
import { findMcpKey, McpKey, parseMcpKeys } from "./mcpKeys";

/** What a tool knows about the caller. */
export interface McpCaller {
  /** The key owner's name from MCP_KEYS, e.g. "yasser". */
  name: string;
}

export interface McpRouterOptions {
  name: string;
  version: string;
  /** Usually process.env.MCP_KEYS. */
  keys: string | undefined;
  /** Adds this project's tools to a fresh server for one request. */
  registerTools: (server: McpServer, caller: McpCaller) => void;
  /** Requests per key per 15 minutes (default 300). */
  maxRequests?: number;
}

/**
 * A remote MCP connector (Streamable HTTP, stateless) for Claude, ChatGPT and
 * other AI tools. Two ways to send the key:
 *  - in the URL, `POST /mcp/<key>`: for apps where you only paste a URL (claude.ai, ChatGPT);
 *  - as a header, `Authorization: Bearer <key>` on `POST /mcp` (Claude Code, the API, scripts).
 * Copy this folder to any project and give it that project's tools.
 */
export const createMcpRouter = (options: McpRouterOptions): Router => {
  const keys: McpKey[] = parseMcpKeys(options.keys);
  const router = Router();
  console.info(`🔌 MCP: ${keys.length ? `${keys.length} key(s) (${keys.map((k) => k.name).join(", ")})` : "no MCP_KEYS set, connector is off"}`);

  const callerOf = (request: Request): McpKey | undefined => {
    const fromHeader = request.headers.authorization?.replace(/^Bearer\s+/i, "").trim();
    return findMcpKey(keys, request.params.key || fromHeader);
  };

  const authenticate: express.RequestHandler = (request, response, next) => {
    const caller = callerOf(request);
    if (!caller) {
      response.status(401).json({ jsonrpc: "2.0", error: { code: -32001, message: "Unauthorized: unknown or missing key" }, id: null });
      return;
    }
    response.locals.mcpCaller = { name: caller.name } satisfies McpCaller;
    next();
  };

  // Counted per key, so one leaked key can't flood the server (and others aren't blocked).
  const limiter = rateLimit({
    windowMs: 15 * 60_000,
    max: options.maxRequests ?? 300,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (_request, response) => `mcp:${(response.locals.mcpCaller as McpCaller).name}`,
    message: { jsonrpc: "2.0", error: { code: -32029, message: "Too many requests, try again later" }, id: null },
  });

  const handle = async (request: Request, response: Response) => {
    const caller = response.locals.mcpCaller as McpCaller;
    // Stateless: a new server per request, nothing to clean up between calls.
    const server = new McpServer({ name: options.name, version: options.version });
    options.registerTools(server, caller);
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    response.on("close", () => {
      void transport.close();
      void server.close();
    });
    try {
      await server.connect(transport);
      await transport.handleRequest(request, response, request.body);
    } catch (error) {
      console.error("❌ MCP request failed:", (error as Error).message);
      if (!response.headersSent) response.status(500).json({ jsonrpc: "2.0", error: { code: -32603, message: "Internal error" }, id: null });
    }
  };

  // Stateless mode has no event stream or session to close.
  const notAllowed = (_request: Request, response: Response) => {
    response
      .status(405)
      .set("Allow", "POST")
      .json({ jsonrpc: "2.0", error: { code: -32000, message: "Method not allowed" }, id: null });
  };

  for (const path of ["/mcp", "/mcp/:key"]) {
    router.post(path, authenticate, limiter, handle);
    router.get(path, notAllowed);
    router.delete(path, notAllowed);
  }
  return router;
};
