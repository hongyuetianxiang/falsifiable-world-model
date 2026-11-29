# Security Policy

## Scope

FWM is a local data-format and reference-tool repository. It has no server, no network listener, and no authentication layer. The relevant security surface is:

- the validator and CLI reading untrusted JSON/JSONL files;
- the JavaScript module used as a library;
- the example data and schemas.

The tool does not execute code from data files. `rule` objects in revisions are recorded, not interpreted.

## Reporting a vulnerability

Please report suspected vulnerabilities privately through GitHub's **Security → Advisories → Report a vulnerability** flow on this repository. Do not open a public issue for an exploitable problem before a fix is available.

Include:

- the affected version or commit;
- a minimal input file or command that reproduces the issue;
- the impact you observed (crash, denial of service, path traversal, etc.);
- any suggested fix.

You can expect an acknowledgement within a reasonable time. This is a small, volunteer-maintained project; there is no paid bug bounty.

## Supported versions

| Version | Supported |
|---|---|
| 0.2.x | yes |
| 0.1.x | no |

## Hardening notes

- Run the CLI on data you trust enough to parse. JSON parsing of very large files can consume memory; the tool does not impose a size limit.
- `init` writes only the five data files and refuses a non-empty directory unless `--force` is passed. It does not follow symlinks intentionally; review the target path before using `--force`.
- The tool does not read environment secrets, make network requests, or write outside the paths you pass.
