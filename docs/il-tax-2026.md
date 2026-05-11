# Israeli Tax Compliance — 2026

This document records the primary sources we encoded into the tax engine.
Anything ambiguous is captured here so an accountant can verify the rule
without reading code.

## VAT rate

- **18%** is the standard rate as of 2025-01-01.
- Historical rates retained in [`src/lib/tax/vat.ts`](../src/lib/tax/vat.ts) so a 2024 invoice still calculates at 17%.
- Zero-rated transactions (exports, certain Eilat sales, certain tourist services) are supported by passing `vat_rate = 0` explicitly.

Sources:
- Israel Tax Authority — VAT rate change announcement, January 2025.
- Annual Knesset budget law confirming the 18% rate.

## Allocation Number (מספר הקצאה)

Implementation: [`src/lib/tax/allocation-number.ts`](../src/lib/tax/allocation-number.ts) plus
the Postgres `il_allocation_number_required` function and `transactions.allocation_number_required` CHECK constraint.

| Period | Threshold (ex-VAT, ILS) |
| --- | --- |
| Until 2026-06-01 | > 10,000 |
| From 2026-06-01 | > 5,000 |

Conditions (must ALL hold for the rule to fire):

1. The invoice includes VAT (`vat_amount > 0`).
2. The buyer is entitled to deduct input VAT (we default `buyer_vat_eligible = true`; user can override per row).
3. The pre-VAT subtotal in ILS exceeds the threshold.

Without a valid Allocation Number on a qualifying invoice:
- The recipient cannot deduct input VAT.
- The expense cannot be claimed for income tax.

Sources:
- Israel Tax Authority — CTC reform timeline (חוק ההסדרים), as confirmed by Grant Thornton (2026), Sovos, and Dray & Dray.
- Effective dates per the May 2026 announcement (10k → 5k cutover on 2026-06-01).

The cutover date is configurable via `IL_ALLOCATION_THRESHOLD_CUTOVER` (env)
for testing and to absorb future regulator changes without a code release.

## Document types (מסמכים)

| Enum value | Hebrew | English | IL code |
| --- | --- | --- | --- |
| `tax_invoice` | חשבונית מס | Tax Invoice | 305 |
| `receipt` | קבלה | Receipt | 400 |
| `tax_invoice_receipt` | חשבונית מס/קבלה | Tax Invoice/Receipt | 320 |

The IL codes are the values Israeli accounting software (Hashavshevet,
Menahel, RIVHIT) expect in import files. Source: vendor import templates.

## PCN874

The exporter emits a PCN874-compatible CSV (not the fixed-width raw text)
because all major Israeli accounting tools accept the CSV variant and emit
the official text file from there. Columns:

```
Supplier_BN_ID, Doc_Type_Code, Doc_Number, Doc_Date (YYYYMMDD),
Pre_VAT_ILS, VAT_ILS, Total_ILS, Allocation_Number, Vendor_Name
```

Encoding defaults to **Windows-1255 + CRLF** for accounting-software
compatibility. UTF-8 is opt-in via `Pcn874Options.encoding`.

## FX rates (Bank of Israel)

- Endpoint: `https://edge.boi.org.il/FusionEdgeServer/sdmx/v2/data/dataflow/BOI.STATISTICS/EXR/1.0/RER_<CCY>/OF00`
- `OF00` = "official representative" daily rate (sha'ar yatzig).
- No API key required.
- Published Mon–Fri afternoons, **skipping Israeli holidays + Christmas + New Year + Easter**.

Implementation walks back up to 7 calendar days to find the most recent
published rate ≤ the invoice date — matching common accountant practice.
Resolved BOI publication-date rates are cached in `fx_rates`. Fallback
assignments (e.g. invoice on Saturday using Friday's rate) are computed
deterministically every call so the cache stays clean.

## Income tax / Bituach Leumi forecast

The dashboard's "Net Profit Forecast" applies a single combined provision
rate `(income_tax_rate_pct + bituach_leumi_pct) / 100`. Defaults of 31%
and 17.83% are first-pass estimates for a self-employed (osek murshe) at
mid-bracket; the user is expected to tune these in `profiles`. This is a
**forecast**, not a statutory calculation — the official math depends on
brackets, prepayments, and personal credits the system does not model.
