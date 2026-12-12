import { describe, expect, it, vi } from "vitest";
import worker from "../src/index";

/**
 * How src/index.ts sets up the dOAuth provider: the MCP agent on /sse (HTTP+SSE, as before) and on
 * /mcp (Streamable HTTP, the owner's decision of 2026-12-12), and Protected Resource Metadata.
 * src/index.ts pulls in modules Node cannot load (agents/mcp, and src/oauth-provider through
 * cloudflare:workers): both are replaced here by stand-ins that record what they were given.
 */
vi.mock("agents/mcp", () => ({
	McpAgent: class {
		// mount() is serveSSE(): the HTTP+SSE transport of MCP 2024-11-05
		static mount(path: string, options: unknown) {
			return { path, options, transport: "sse" };
		}
		// serve() defaults to Streamable HTTP (MCP 2025-11-25)
		static serve(path: string, options: unknown) {
			return { path, options, transport: "streamable-http" };
		}
	},
}));
vi.mock("../src/oauth-provider", () => ({
	default: class {
		options: unknown;
		constructor(options: unknown) {
			this.options = options;
		}
	},
}));
vi.mock("@cf-wasm/photon", () => ({}));

const options = (worker as unknown as { options: Record<string, any> }).options;

describe("the OAuth provider's set-up", () => {
	it("has the two MCP endpoints, /sse and /mcp, as its only API routes", () => {
		expect(Object.keys(options.apiHandlers)).toEqual(["/sse", "/mcp"]);
		expect(options.apiRoute).toBeUndefined();
		expect(options.apiHandler).toBeUndefined();
	});

	it("keeps the MCP agent on /sse over HTTP+SSE, unchanged", () => {
		expect(options.apiHandlers["/sse"]).toEqual({
			path: "/sse",
			options: { binding: "AlgorandRemoteMCPLite" },
			transport: "sse",
		});
	});

	it("serves the same MCP agent on /mcp over Streamable HTTP", () => {
		expect(options.apiHandlers["/mcp"]).toEqual({
			path: "/mcp",
			options: { binding: "AlgorandRemoteMCPLite" },
			transport: "streamable-http",
		});
	});

	it("publishes Protected Resource Metadata (RFC 9728), as the MCP authorization spec requires", () => {
		expect(options.protectedResourceMetadata).toEqual({ resourceName: "Algorand Remote MCP Lite" });
	});

	it("keeps its login endpoints", () => {
		expect(options.authorizeEndpoint).toBe("/authorize");
		expect(options.tokenEndpoint).toBe("/token");
		expect(options.clientRegistrationEndpoint).toBe("/register");
	});
});
