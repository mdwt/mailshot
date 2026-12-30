# Security policy

## Supported versions

| Version | Supported |
| ------- | --------- |
| 1.x.x   | Yes       |

## Report a vulnerability

Report security vulnerabilities privately. **Do not open a public GitHub issue for security vulnerabilities.**

Use one of these channels:

1. **GitHub Private Vulnerability Reporting.** Submit a private advisory through the [GitHub Security tab](https://github.com/mdwt/mailshot/security/advisories/new).
2. **Email.** Send details to `meiringdewet1@gmail.com`.

### What to include

- Description of the vulnerability
- Steps to reproduce the issue
- Potential security impact
- Suggested fix, if you have one

### What to expect

- **Acknowledgment.** Within 48 hours of your report.
- **Status update.** Within 7 days, with an assessment and remediation plan.
- **Public disclosure.** Published through a GitHub Security Advisory after a fix ships.

## Security architecture

Mailshot runs inside your own AWS account and includes a local web studio (`@mailshot/studio`). Review these security boundaries before deploying.

- **Unsubscribe tokens.** `SendEmailFn` signs tokens with HMAC-SHA256 using `UNSUBSCRIBE_SECRET` from Lambda environment variables (populated from `.env` at deploy time). `UnsubscribeFn` verifies signatures in constant time with `crypto.timingSafeEqual`. Tokens do not expire so subscribers and email clients can opt out from any past email. For high-security deployments, store `UNSUBSCRIBE_SECRET` in AWS Secrets Manager or encrypt it with AWS KMS rather than a plain `.env` file.
- **Unsubscribe endpoint.** `UnsubscribeFn` exposes an unauthenticated Lambda Function URL, where HMAC signature validation is the access control. `GET` renders a confirmation form so automated email link scanners cannot unsubscribe recipients. `POST` executes the opt-out for both confirmation form submissions and RFC 8058 one-click `List-Unsubscribe-Post` requests. Responses set `X-Content-Type-Options: nosniff`, `Cache-Control: no-store`, and a restrictive `Content-Security-Policy` header.
- **Transactional sequences.** Sequences marked `transactional: true` omit `List-Unsubscribe` and `List-Unsubscribe-Post` headers and bypass marketing opt-out. Bounce and complaint suppression always remains enforced.
- **SES sending.** Move Amazon SES out of sandbox mode for production traffic and configure sending quotas, DKIM, SPF, and DMARC for your domain.
- **DynamoDB access.** Subscriber profiles and attributes live in one DynamoDB table, and engagement events live in a second table. Restrict IAM policies for operators and applications to least privilege.
- **S3 template bucket.** CDK creates the template bucket with `BlockPublicAccess.BLOCK_ALL` so rendered HTML templates stay private.
- **EventBridge.** Restrict `events:PutEvents` on the custom event bus to the application roles that publish subscriber and sequence events.
- **Mailshot Studio local security.** Local Studio binds to `127.0.0.1` by default (loopback only, with opt-in `--hostname`). A middleware guard enforces a `Host` allowlist and same-origin CSRF checks (`Origin` or `Sec-Fetch-Site`) on mutating routes. The AI chat route ignores client-supplied `baseUrl` overrides so server API keys cannot leak to arbitrary hosts. Template loaders enforce strict path containment within `build/` and `sequences/`. Media uploads inspect image magic bytes and reject SVG (`image/svg+xml`).

## Best practices for deployers

- Use a strong random value for `UNSUBSCRIBE_SECRET`, and move it to AWS Secrets Manager or KMS in high-security environments.
- Enable AWS CloudTrail for account-wide audit logging.
- Deploy Mailshot in a dedicated AWS account or under a dedicated IAM role with least-privilege permissions.
- Monitor SES bounce and complaint rates to protect sender reputation.
- Keep Mailshot Studio bound to `127.0.0.1` during local development, and place cloud deployments behind authentication.
- Run `pnpm audit` regularly and keep dependencies up to date.
