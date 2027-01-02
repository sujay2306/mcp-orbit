# Security policy

## Reporting a vulnerability

Please **do not** open a public issue for security problems.

Report them privately through GitHub: open the repository's **Security** tab and choose
**Report a vulnerability**. Include what you found, how to reproduce it, and the version or commit you tested.

You can expect an acknowledgement within a few days. Please give us a reasonable time to fix the problem before
disclosing it.

## Supported versions

Security fixes go into the latest release only.

## Things to know when you deploy

- With no `ORBIT_ADMIN_TOKEN` set, anyone who can reach the gateway's port can use every tool. That is why it
  listens only on `127.0.0.1` by default. Set a token before binding to other addresses.
- `orbit.db` holds upstream credentials (headers, env values, OAuth tokens). Keep it readable only by the gateway's
  user, and back it up like any other secret store.
- Put TLS in front of the gateway when it is reachable over a network.
