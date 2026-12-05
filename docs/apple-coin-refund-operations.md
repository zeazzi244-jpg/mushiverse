# Apple coin refund operations

Keep sales paused until release approval. Operators use their own Supabase Auth session with MFA. A database administrator enrolls an approved staff Auth UUID in `apple_refund_operators` and removes it when access ends. The deployment creates no operator memberships.

1. Check `apple_coin_refund_operational_status()` from the existing privileged database connection. Match the support case to the Production transaction and its latest Apple-signed disposition. Use the corresponding `notification_signed_at` from `apple_coin_refund_wallet_adjustments`.
2. From the enrolled operator's MFA-authenticated session, call the `collect_apple_refund_shortfall` RPC with the transaction, that signed timestamp, a unique operation UUID, and a case reference of 6–40 uppercase letters, digits or hyphens. Use the same operation UUID when unsure whether a request succeeded. Do not put names, email addresses or Apple payloads in the case reference.
3. The RPC returns the coins collected from existing purchased balance. Zero means insufficient paid funds. A null result means the case no longer matches an eligible signed hold. It leaves any outstanding shortfall on hold and clears it only after full collection. An accepted Apple reversal can clear it separately and restores only coins previously withheld or deducted.
4. Review the append-only record in `apple_refund_operator_audit` from the privileged database connection. The record includes the original operator, signed timestamp, case and resulting shortfall. Never delete a hold directly or alter free coins or cards. If there is no eligible paid balance, leave the hold in place until funds from a previously started purchase settle or Apple issues a new disposition.
5. For an operational incident, use the existing service-only `pause_apple_coin_sales()` RPC. Started, independently verified purchases can still settle.

Production pre-credit proportional refund recovery requires a client that sends `accept_net_credit` and handles the original pack size separately from the granted amount. Legacy clients keep their previous conservative behavior.
