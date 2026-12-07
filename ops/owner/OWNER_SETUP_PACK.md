# Owner setup pack

Use the existing Bookey Supabase project for hosted development, testing and the eventual launch. Use synthetic records and sandbox payments during development. The Owner approves customer-facing publication.

1. **Developer chat.** Continue implementation in the existing BookeybyFOUXER cloud coding task. Send work orders and feedback there. The sprint branch, PR, report and checks are the shared delivery record.
2. **Reusable cloud setup.** In Settings → Codex Cloud → Environments → BookeybyFOUXER → Edit, review the install script `bash scripts/cloud-setup.sh` when updating setup. Save and republish pending environment edits together. New tasks pick up the published configuration. Existing tasks keep their working state. [Cloud environments](https://learn.chatgpt.com/docs/environments/cloud-environments)
3. **Supabase.** The Owner reports creating Bookey and adding `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` to the cloud environment. Retrieve these in the Bookey project's Connect dialog. When hosted integration begins, verify connectivity from a new task without logging values. [API keys](https://supabase.com/docs/guides/getting-started/api-keys)
4. **Foundation tests.** Run PR CI against disposable PostgreSQL and the Mock provider. Keep the shared hosted database out of reset and fixture-cleanup commands.
5. **Hosted migrations.** When the reviewed migration workflow is ready, configure the database connection in its protected deployment environment. Confirm the exact secret name against that workflow. Keep the database password in the Owner's password manager.
6. **App hosting.** Use one Bookey Vercel project when the app needs a hosted preview. Import IjaasMohamed/BookeybyFOUXER as Next.js from the repository root. Use an authorized team and obtain approval before spend. Keep development previews access-controlled. [Project import](https://vercel.com/docs/projects/managing-projects)
7. **Hosted runtime.** Configure the two public Supabase values in the trusted deployment and use `PAYMENT_PROVIDER=mock` initially. If a reviewed server feature requires `SUPABASE_SECRET_KEY`, scope it to that trusted runtime. Keep untrusted PR previews on mocks. [Environment variables](https://vercel.com/docs/environment-variables)
8. **PayHere sandbox, before S-05.** Register the stable Bookey test callback domain with the sandbox merchant. Keep the sandbox Merchant ID and Secret in the provider settings. [PayHere sandbox](https://support.payhere.lk/sandbox-and-testing)
9. **Sandbox integration.** After the adapter is ready, configure server-only `PAYHERE_MERCHANT_ID`, `PAYHERE_MERCHANT_SECRET`, `PAYHERE_ENVIRONMENT=sandbox` and `PAYMENT_PROVIDER=payhere` for the trusted test deployment. Verify the HTTPS notification, signature, replay and settlement paths before requesting live approval. [Checkout integration](https://support.payhere.lk/api-&-mobile-sdk/checkout-api)

10. **Set up the 15-minute thread monitor once.** In the desktop app, open **Game Centre Booking → Tech Lead**, the chat that issued PR #1. Paste the instruction below into its composer and send it. Confirm the scheduling card if shown. Open **Scheduled → Bookey sprint delivery** and verify that it returns to this chat every 15 minutes. The desktop scheduler did not confirm creation during bootstrap. If a matching task already exists, use it. Keep the PC and app running when the task needs the local checkout. [In-chat scheduling](https://developers.openai.com/codex/app/automations/)

    ```text
    Create a 15-minute scheduled follow-up named Bookey sprint delivery in this existing Tech Lead chat. While a sprint in IjaasMohamed/BookeybyFOUXER is IN_PROGRESS or IN_REVIEW, execute the delivery tick in ops/PROTOCOL.md on main. Read the board, PR, report, diff, checks and evidence. Review, unblock, merge or dispatch according to the protocol and Owner decision rights. Leave unchanged ticks silent, reuse the existing sprint PR and pause when there is no active sprint. Stop after the Owner accepts the deployed app.
    ```

The Tech Lead owns GitHub branch protection and the delivery loop.
