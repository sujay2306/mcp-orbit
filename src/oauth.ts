import { randomBytes } from "node:crypto";
import type { OAuthClientProvider } from "@modelcontextprotocol/sdk/client/auth.js";
import type {
  OAuthClientInformationMixed,
  OAuthClientMetadata,
  OAuthTokens,
} from "@modelcontextprotocol/sdk/shared/auth.js";
import type { Store } from "./db.js";

/**
 * OAuth for upstream MCP servers (e.g. hosted servers that need "sign in"). Tokens, dynamic client
 * registration and PKCE state are kept in the store, so a sign-in survives restarts.
 */
export class StoreOAuthProvider implements OAuthClientProvider {
  constructor(
    private server: string,
    private store: Store,
    private callbackUrl: string,
  ) {}

  get redirectUrl() {
    return this.callbackUrl;
  }

  get clientMetadata(): OAuthClientMetadata {
    return {
      client_name: "mcp-orbit",
      redirect_uris: [this.callbackUrl],
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
    };
  }

  state() {
    const s = `${this.server}.${randomBytes(16).toString("base64url")}`;
    this.store.oauthSet(this.server, "state", s);
    return s;
  }

  clientInformation(): OAuthClientInformationMixed | undefined {
    return this.store.oauthGet(this.server).clientInfo;
  }

  saveClientInformation(info: OAuthClientInformationMixed) {
    this.store.oauthSet(this.server, "client_info", info);
  }

  tokens(): OAuthTokens | undefined {
    return this.store.oauthGet(this.server).tokens;
  }

  saveTokens(tokens: OAuthTokens) {
    this.store.oauthSet(this.server, "tokens", tokens);
    this.store.oauthSet(this.server, "auth_url", null);
  }

  redirectToAuthorization(url: URL) {
    // We can't open a browser from the gateway: remember the URL and let the dashboard show a "Sign in" link.
    this.store.oauthSet(this.server, "auth_url", url.toString());
  }

  saveCodeVerifier(v: string) {
    this.store.oauthSet(this.server, "verifier", v);
  }

  codeVerifier() {
    const v = this.store.oauthGet(this.server).verifier;
    if (!v) throw new Error("no PKCE verifier saved; start sign-in again");
    return v;
  }

  invalidateCredentials(scope: "all" | "client" | "tokens" | "verifier" | "discovery") {
    if (scope === "all" || scope === "client") this.store.oauthSet(this.server, "client_info", null);
    if (scope === "all" || scope === "tokens") this.store.oauthSet(this.server, "tokens", null);
    if (scope === "all" || scope === "verifier") this.store.oauthSet(this.server, "verifier", null);
  }
}
