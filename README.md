# `@platform/api`

The GraphQL backend, built against the Phase 1–4 design docs delivered earlier
in this conversation. This README is the honest map of **what's real** vs.
**what's scaffolded** — read it before assuming any given field works.

> **How this was built:** hand-written in a sandboxed environment with no
> package-registry access, so it has never been `npm install`'d, type-checked,
> or run. It was written carefully against known-correct library APIs and
> re-read for consistency, but treat it as a strong, real starting point —
> not a guaranteed-zero-bug artifact — until you've run it locally once.

## ✅ Fully implemented (real business logic, not stubs)

| Area | What works |
|---|---|
| **Auth** | `register`, `login`, `adminLogin`, `requestOtp`/`verifyOtp` (Redis-backed, logged to console instead of sent by SMS — see TODO), `forgotPassword`/`resetPassword`, `refreshAccessToken` (rotating, revocable), `logout`, `me` |
| **Wallet ledger core** | `creditWallet` / `debitWallet` / `lockFundsAndRecord` / `unlockFundsAndReverse` / `releaseLockedFundsAndComplete` in `modules/wallets/service.ts` — the append-only, race-safe primitives every money-moving flow is built on (Phase 3 §1, Phase 1 FR-042) |
| **Investments** | Browse categories/plans, `createInvestment` with full validation (multiple-of-step, plan min/max, supported frequency) and the exact PRD earnings formula |
| **Deposits** | `approveDeposit` — the core flow: activates the investment, credits the Investment Wallet, pays the referral bonus if eligible, writes an audit log, all in one DB transaction. `rejectDeposit` too. |
| **Withdrawals** | `requestWithdrawal` (locks funds atomically), `approveWithdrawal`, `rejectWithdrawal` (unlocks + reverses the ledger entry), `markWithdrawalPaid` (releases the lock, completes the ledger entry) |
| **Referrals** | Referral-code generation, recording a referral at signup, the "pays once, first approved investment only" bonus rule — enforced in code AND structurally via the DB's `UNIQUE` constraint (Phase 3 §4). Read side: `myReferralDashboard`, `myReferrals`. |
| **Wallets (read side)** | `myWallets` (all three balances), `myWalletTransactions` — the query layer the investor app's dashboard and wallet screens are built against |
| **RBAC (read side)** | `adminLogin` aggregates a real admin's permissions from their roles; the `@auth` directive enforces both authentication and specific permission codes on every field |

## 🚧 Designed in Phases 1–4 but NOT implemented in this code slice

Each of these follows the exact same module pattern (`service.ts` + `typeDefs.ts` + `resolvers.ts` + `index.ts`, registered in `graphql/buildSchema.ts`) as the modules above — extending this scaffold is additive, not a redesign:

- **Notifications module** — no delivery, no `Notification`/`NotificationRecipient` resolvers yet. The `// TODO` in `deposits/service.ts` marks exactly where to enqueue one.
- **GraphQL Subscriptions** — Phase 4 §8 designs `notificationReceived`, `withdrawalRequested`, etc. over `graphql-ws` + Redis pub/sub. No `Subscription` type is in the schema yet (an empty one is invalid SDL) — add it back in `buildSchema.ts` once a module implements a subscription field.
- **BullMQ distribution scheduler + worker process** — Phase 2 ADR-008's daily/weekly/monthly profit distribution jobs. `investments.actualEarningsToDate` exists in the schema but nothing updates it yet.
- **Admin CRUD** — user suspend/ban/adjust-balance, investment plan create/edit, RBAC management (create role/admin), settings management, reports, transparency posts, support tickets, fraud flags. All are in `schema.graphql` (Phase 4) but have no resolvers here.
- **Payment provider adapters** — `providerCode` is stored on `Deposit`/`Withdrawal`, but there's no real MTN MoMo / Paystack / Flutterwave integration (Phase 2 ADR-004's `PaymentProvider` interface + adapters). Deposits are approved manually by an admin in this slice.
- **File uploads** — the `Upload` scalar isn't wired to an actual multipart middleware (needed for payment proof / KYC documents / farm media).
- **Cursor pagination** — this slice uses plain arrays for `investmentPlans`/`myInvestments`/etc. rather than the full Relay `Connection` pattern from Phase 4 §3. Fine while lists are small; add real cursor pagination before any list here can grow large (start with `myDeposits`/`myWithdrawals`/wallet transaction history).
- **Zod input-validation layer** — Phase 4 §7 describes a Zod pre-validation step ahead of the service layer. This slice validates inline inside each service function instead; functionally equivalent for now, but worth formalizing.
- **Fine-grained rate limiting** — `server.ts` applies one coarse per-IP limit to the whole `/graphql` endpoint. Phase 4 §6.2's per-mutation limits (tighter on `login`/`requestOtp`) need an Apollo plugin inspecting the operation name.

## Running it locally

```bash
# from the repo root
docker compose up -d postgres redis

cd apps/api
cp .env.example .env      # edit JWT secrets at minimum
npm install
npm run prisma:migrate    # creates tables from prisma/schema.prisma
npm run prisma:seed       # seed data + a dev admin login
npm run dev                # http://localhost:4000/graphql
```

Seeded dev admin: `admin@platform.local` / `ChangeMe123!` — rotate before using anywhere but a local machine.

If `argon2` fails to install (it's a native module needing build tools),
swap it for `bcryptjs` (pure JS) in `modules/auth/service.ts` — same
`hash`/`verify` shape, no other changes needed.

## Try it (once running)

```graphql
mutation {
  register(input: {
    firstName: "Ama", lastName: "Boateng", mobileNumber: "+233241234567",
    dateOfBirth: "1998-05-14", password: "S3curePass!"
  }) { success user { id referralCode } errors { field message } }
}
```

```graphql
mutation {
  login(input: { mobileNumber: "+233241234567", password: "S3curePass!" }) {
    success accessToken refreshToken errors { message }
  }
}
```

Then, with `Authorization: Bearer <accessToken>`:

```graphql
mutation {
  createInvestment(input: {
    planId: "seed-forex-standard", amount: "2000", distributionFrequency: MONTHLY, providerCode: MTN_MOMO
  }) { success investment { id status projectedEarnings } deposit { id status } errors { field message } }
}
```

Then log in as the seeded admin (`adminLogin`) and, with that token:

```graphql
mutation { approveDeposit(depositId: "<id from above>") {
  success deposit { status } investment { status startDate endDate } errors { message }
} }
```

That single mutation is the one worth reading `modules/deposits/service.ts`
for — it's the flow that ties the wallet ledger, referral bonus, and audit
log together exactly as designed in Phase 4 §9.2.
