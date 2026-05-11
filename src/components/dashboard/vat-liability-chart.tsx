"use client";

import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  CartesianGrid,
} from "recharts";

type Row = {
  month: string;
  vat_collected_ils: number;
  vat_deductible_ils: number;
  vat_due_ils: number;
};

export function VatLiabilityChart({ data }: { data: Row[] }) {
  if (data.length === 0) {
    return (
      <p className="py-12 text-center text-sm text-muted-foreground">
        No VAT activity yet.
      </p>
    );
  }
  return (
    <ResponsiveContainer width="100%" height={280}>
      <LineChart data={data}>
        <CartesianGrid strokeDasharray="3 3" />
        <XAxis dataKey="month" tick={{ fontSize: 11 }} />
        <YAxis tick={{ fontSize: 11 }} />
        <Tooltip />
        <Legend />
        <Line type="monotone" dataKey="vat_collected_ils" name="Collected" />
        <Line type="monotone" dataKey="vat_deductible_ils" name="Deductible" />
        <Line type="monotone" dataKey="vat_due_ils" name="Due" />
      </LineChart>
    </ResponsiveContainer>
  );
}
