---
doc_id: billing-and-invoices
title: Billing & Invoices
category: billing
version: "1.0"
updated_at: "2026-12-11"
---

# Billing & Invoices

This guide explains how NimbusCloud calculates recurring charges, handles mid-cycle proration, manages failed payments, processes refunds, and issues tax-compliant invoices.

## Billing Cycle & Renewal

NimbusCloud subscriptions bill in advance on either a monthly or annual cycle anchored to your organization's subscription start date (your **billing anniversary**). All billing periods open and close at **00:00 UTC** on the anniversary day. If an organization starts on the 29th, 30th, or 31st of a month, shorter months renew on the final calendar day of that month.

- **Auto-Renewal**: Subscriptions automatically renew at the start of each billing cycle using the default payment method on file (credit card, debit card, or ACH).
- **Arrears Charges**: Any metered API overages incurred during the prior cycle are itemized and added to the next renewal invoice.
- **Cancellation**: Admins or Billing users can cancel auto-renewal at any time prior to the renewal date. Access continues through the end of the paid period, after which the account transitions to read-only status for 30 days before archived data is purged.

## Proration Rules

Mid-cycle upgrades and seat additions are prorated automatically based on the exact number of seconds remaining in the current billing period.

- **Tier Upgrades**: When upgrading mid-cycle (for example, Starter at $49/mo to Pro at $299/mo halfway through a 30-day month), NimbusCloud calculates an unused time credit for the old plan ($24.50) and charges the prorated cost of the new plan ($149.50), generating an immediate invoice for the net difference ($125.00). Your billing anniversary date remains unchanged.
- **Adding Paid Seats**: Adding extra seats above the Pro plan's 25-seat allowance ($12/seat/mo) creates a prorated line item for the remainder of the cycle and increases future renewal invoices accordingly.
- **Removing Seats or Downgrading**: Removing paid add-on seats or downgrading a plan takes effect at the next billing cycle; no cash refund is issued mid-cycle, though unused prepaid add-on credits may automatically offset future invoices if adjusted within 48 hours of purchase.

## Failed Payments & Grace Period

If an automatic renewal charge fails due to an expired card, insufficient funds, or bank decline, NimbusCloud enters a structured dunning workflow to prevent accidental service disruption:

- **Automated Retry Schedule**: NimbusCloud retries the default payment method on **Day 1**, **Day 3**, and **Day 7** after the initial failed attempt.
- **Notifications**: Email alerts are dispatched immediately to all users with the **Billing** and **Admin** roles, along with an `invoice.payment_failed` webhook event.
- **14-Day Grace Period**: Full API access and quotas remain active throughout the **14-day grace period** from the original invoice due date.
- **Soft Throttle (Day 15)**: If the invoice remains unpaid after Day 14, the account enters a **soft throttle** state—API throughput is capped at 10% of the plan's rate limit and new API key creation is disabled while read-only dashboard access remains available.
- **Hard Suspension (Day 30)**: Invoices unpaid at Day 30 trigger full API suspension (`NC-403`). Paying the overdue balance immediately restores normal service within 5 minutes.

## Refunds & Dispute Policy

NimbusCloud maintains transparent, predictable rules for refunds, billing adjustments, and payment disputes:

- **Annual Plans (30-Day Refund Window)**: New annual subscriptions (Starter and Pro) are eligible for a full refund if requested within **30 calendar days** of the initial charge. Annual renewals are eligible for a full refund within 14 days if the customer forgot to cancel and incurred negligible usage (<1% of monthly quota).
- **Monthly Plans**: Monthly subscription fees and consumed API overages are generally non-refundable once the billing period begins.
- **Overcharges & Credit Memos**: Verified billing errors, duplicate charges, or qualifying uptime SLA breaches are resolved via an official **credit memo** applied to the organization's balance—or refunded directly to the original payment method upon request within 5–10 business days.
- **Disputes**: Before filing a card chargeback, contact Billing Support with the invoice ID. Filing a chargeback without prior notice automatically flags the organization for fraud review and may pause API traffic until resolved.

## Invoices, Receipts & Tax IDs

Every finalized charge generates a sequential PDF invoice and payment receipt accessible under **Settings → Billing & Invoices**.

- **Invoice Details**: Each PDF includes the invoice number, billing period, line-item breakdown (base subscription, add-on seats, metered overages, proration credits), payment status, and tax breakdown.
- **Tax IDs (VAT / GST / EIN)**: Admins and Billing users can add or update their company legal name, billing address, and tax registration number (EU VAT, UK VAT, GST, or US EIN) in Billing Settings. Valid EU VAT IDs automatically apply the reverse-charge mechanism (0% VAT) on future invoices.
- **Retroactive Invoice Edits**: NimbusCloud can reissue a finalized invoice with an updated billing address or tax ID within **60 days** of issuance; older closed-period invoices cannot be altered for audit compliance.
- **Email Delivery**: Configure up to 5 dedicated finance email addresses (such as `ap@company.com`) to receive PDF invoices automatically without consuming a paid user seat.
