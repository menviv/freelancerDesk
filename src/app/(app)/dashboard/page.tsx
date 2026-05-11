import { createServerSupabase } from "@/lib/supabase/server";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatMoney } from "@/lib/utils";
import { CashFlowChart } from "@/components/dashboard/cash-flow-chart";
import { VatLiabilityChart } from "@/components/dashboard/vat-liability-chart";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const supabase = await createServerSupabase();

  const { data: profile } = await supabase
    .from("profiles")
    .select("business_name, income_tax_rate_pct, bituach_leumi_pct")
    .single();

  const { data: monthly } = await supabase
    .from("v_monthly_totals")
    .select("*")
    .order("month", { ascending: true });

  const { data: vat } = await supabase
    .from("v_vat_liability")
    .select("*")
    .order("month", { ascending: true });

  const ytd = (monthly ?? []).reduce(
    (acc, r) => {
      if (r.direction === "income") acc.income += Number(r.total_ils);
      else acc.expense += Number(r.total_ils);
      return acc;
    },
    { income: 0, expense: 0 },
  );
  const grossProfit = ytd.income - ytd.expense;
  const provision =
    (Number(profile?.income_tax_rate_pct ?? 31) + Number(profile?.bituach_leumi_pct ?? 17.83)) / 100;
  const netForecast = grossProfit > 0 ? grossProfit * (1 - provision) : grossProfit;
  const vatDue = (vat ?? []).reduce((acc, r) => acc + Number(r.vat_due_ils), 0);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Dashboard</h1>
          <p className="text-sm text-muted-foreground">
            {profile?.business_name ?? "Welcome back"} · YTD overview
          </p>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Stat title="Gross income (YTD)" value={formatMoney(ytd.income)} />
        <Stat title="Total expenses (YTD)" value={formatMoney(ytd.expense)} />
        <Stat
          title="VAT due (period)"
          value={formatMoney(vatDue)}
          description={vatDue >= 0 ? "Net to pay" : "Net to reclaim"}
        />
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Stat title="Gross profit" value={formatMoney(grossProfit)} />
        <Stat
          title="Net profit forecast"
          value={formatMoney(netForecast)}
          description={`After ~${(provision * 100).toFixed(1)}% Mas Hachnasa + Bituach Leumi`}
        />
        <Stat
          title="Provision rate"
          value={`${(provision * 100).toFixed(1)}%`}
          description="Edit in settings"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Cash flow</CardTitle>
            <CardDescription>Gross income vs total expenses (ILS)</CardDescription>
          </CardHeader>
          <CardContent>
            <CashFlowChart data={normalizeMonthly(monthly ?? [])} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>VAT liability</CardTitle>
            <CardDescription>Collected vs deductible (ILS)</CardDescription>
          </CardHeader>
          <CardContent>
            <VatLiabilityChart data={(vat ?? []).map((v) => ({ ...v }))} />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function Stat({
  title,
  value,
  description,
}: {
  title: string;
  value: string;
  description?: string;
}) {
  return (
    <Card>
      <CardHeader>
        <CardDescription>{title}</CardDescription>
        <CardTitle className="text-2xl">{value}</CardTitle>
      </CardHeader>
      {description ? (
        <CardContent>
          <p className="text-xs text-muted-foreground">{description}</p>
        </CardContent>
      ) : null}
    </Card>
  );
}

function normalizeMonthly(rows: Array<{ month: string; direction: string; total_ils: number }>) {
  const byMonth = new Map<string, { month: string; income: number; expense: number }>();
  for (const r of rows) {
    const m = r.month;
    if (!byMonth.has(m)) byMonth.set(m, { month: m, income: 0, expense: 0 });
    const slot = byMonth.get(m)!;
    if (r.direction === "income") slot.income += Number(r.total_ils);
    else slot.expense += Number(r.total_ils);
  }
  return [...byMonth.values()].sort((a, b) => (a.month < b.month ? -1 : 1));
}
