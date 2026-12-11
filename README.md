# n8n-nodes-nolvi

[n8n](https://n8n.io) community nodes for [Nolvi](https://github.com/Nolvihq/nolvi), the open-source,
self-hostable OS for agencies and freelancers (CRM, proposals, projects, time tracking, invoicing).

The package has two nodes:

- **Nolvi** reads and writes contacts, deals, proposal drafts, projects, invoices and time entries.
- **Nolvi Trigger** starts a workflow when a deal is created, a proposal is signed, a project is created
  or a payment is received.

Both nodes use the public REST API of your own Nolvi instance (`/api/v1`).

## Requirements

- A Nolvi instance that includes the `/api/v1` integration API: contact and invoice reads, deal updates,
  time entries and webhook subscription by API key. These routes were added in Nolvi 1.5.0, so you need
  Nolvi 1.5.0 or later.
- A self-hosted n8n. Community nodes that n8n has not verified can only be installed on a self-hosted instance.

## Installation

In n8n, open **Settings > Community Nodes > Install**, enter `n8n-nodes-nolvi` and confirm.
See the [n8n guide](https://docs.n8n.io/integrations/community-nodes/installation/) for the details.

## Credentials

Create a **Nolvi API** credential with two fields:

| Field | Value |
|-------|-------|
| Instance URL | The public address of your Nolvi instance, for example `https://nolvi.example.com`. No `/api/v1`. |
| API Key | A key created in Nolvi under **Settings > API and webhooks**. It starts with `nolvi_live_`. |

n8n sends the key as `Authorization: Bearer <key>` and tests it with `GET /api/v1/contacts?limit=1`.

A key acts with the current role of the user who created it. A viewer's key can read but not write. A key
whose creator left the organization is refused (403) on every route. Create a new key in that case.

## Nolvi node

| Resource | Operations |
|----------|------------|
| Contact | Create, Get, Get Many |
| Deal | Create, Get, Get Many, Update |
| Proposal | Create Draft, Get, Get Many |
| Project | Get, Get Many |
| Invoice | Get, Get Many |
| Time Entry | Create, Get Many |

Notes:

- **Contact > Create** returns the existing contact, with `created: false`, when the email is already
  known. A valid SIREN or SIRET also creates the client company.
- **Deal > Create** emits no webhook event. The Nolvi Trigger `Deal Created` event fires for deals created
  in the Nolvi web application only.
- **Proposal > Create Draft** takes a deal ID, a title and the body as a ProseMirror JSON object. The
  proposal is created in `DRAFT` status.
- **Time Entry > Create** logs a draft entry on an active project, in the name of the user who created
  the key. **Get Many** returns the entries of that same user (only an owner key can read another member
  with `User ID`). `From` and `To` go together and cover at most 12 months. The list is capped at 1000
  entries.
- **Get Many** returns up to **Limit** results (1 to 100), or everything with **Return All**. Return All
  follows the `meta` block of the API (`total`, `page`, `limit`) and requests pages of 100 until the last
  one.

### What the node never does

The node never issues, sends, signs, deletes or transmits a business document. Proposals can be created as
drafts only, and invoices are read only. There is no delete operation. This follows the rules of the Nolvi
API, which refuses these actions as well.

### Rate limits

Nolvi limits each key to 100 requests per minute and per route (set by the operator of the instance).
A very large **Return All** can reach it. Turn on **Retry On Fail** in the node settings so n8n tries
again after a 429 answer.

### Example workflow

Log time from a form: **Form Trigger** (project ID, date, minutes, note) > **Nolvi** (Time Entry > Create,
with the four fields mapped). The entry lands in Nolvi as a draft, ready for approval.

## Nolvi Trigger node

Pick one or more events:

| Event | Sent when |
|-------|-----------|
| `deal.created` | A deal is created in the Nolvi web application |
| `proposal.signed` | A client signs a proposal |
| `project.created` | A project is created after a signature |
| `payment.received` | A payment moves to paid |

How it works:

1. When the workflow is activated, the node subscribes itself with `POST /api/v1/webhooks` and keeps the
   endpoint ID and the signing secret returned by Nolvi (the secret is shown once). When the workflow is
   deactivated, it removes the endpoint with `DELETE /api/v1/webhooks/{id}`. Listening for a test event
   subscribes the same way, with the test URL, and unsubscribes when you stop.
2. Every delivery is checked before it starts the workflow. The node computes
   `HMAC-SHA256(secret, "<X-Nolvi-Timestamp>.<X-Nolvi-Event>.<raw body>")` and compares it with
   `X-Nolvi-Signature-V2` in constant time. It uses the raw body, as received. A missing or wrong signature,
   a changed body or event, or a timestamp more than 5 minutes from the n8n clock is answered with 401 and
   starts nothing.
3. The workflow receives the fields of the event plus an `event` field with the event name.

Nolvi only delivers to an HTTPS address that resolves to a public IP. If n8n runs on a private network or
without HTTPS, the operator of Nolvi has to set `WEBHOOK_ALLOW_PRIVATE_TARGETS=true`. Even then, Nolvi refuses
a webhook URL whose host has no domain part, such as `http://n8n:5678/...` inside a Docker network: set the
`WEBHOOK_URL` of n8n to a name with a dot (a network alias like `n8n.internal` works). Creating a webhook
endpoint needs a key created by an owner or a member (not a viewer) and is limited to 20 requests per
minute.

### Example workflow

**Nolvi Trigger** (`Deal Created`) > **Nolvi** (Deal > Get with `{{ $json.dealId }}`, which returns the
`contactId`) > **Nolvi** (Contact > Get) > a chat or mail node. The trigger output holds `dealId`, `orgId`,
`title`, `status`, `createdAt` and `event`.

## Tested with

Nolvi 1.5.0 (release images) and n8n 3.5.6, end to end: subscription on activation, a real `deal.created`
delivery, refusal of a missing or forged signature (401), Contact > Get Many with Return All, and removal of
the endpoint on deactivation.

## Development

```bash
npm install
npm run lint     # n8n-node lint
npm run build    # n8n-node build
npm test         # vitest
npm run dev      # starts a local n8n with the nodes loaded
```

The tests cover the signature check (valid, invalid, absent, modified body, relabelled event, old
timestamp), the webhook subscription lifecycle, the pagination expressions (run through the expression
engine of `n8n-workflow`) and the list of operations.

## Releasing

Releases are published by the `Publish` GitHub Actions workflow, with an npm provenance statement, when a
version tag is pushed. `npm run release` bumps the version, updates the changelog, commits and tags.

## License

[MIT](LICENSE)
