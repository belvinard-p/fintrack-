"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  exportTransactionsPdf,
  fetchExportMonths,
  type PdfReportType,
} from "../services/transactions-api";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { useLanguage } from "@/lib/i18n";
import { extractErrorMessage } from "@/lib/error";

const ALL_MONTHS = "all";

const REPORT_TYPES: { value: PdfReportType; fileName: string }[] = [
  { value: "summary", fileName: "summary" },
  { value: "detail", fileName: "transactions" },
  { value: "full", fileName: "report" },
];

function monthRange(month: string): { dateFrom: string; dateTo: string } {
  const [year, m] = month.split("-").map(Number);
  const lastDay = new Date(year, m, 0).getDate();
  return {
    dateFrom: `${month}-01`,
    dateTo: `${month}-${String(lastDay).padStart(2, "0")}`,
  };
}

function monthLabel(month: string, language: string): string {
  const [year, m] = month.split("-").map(Number);
  const label = new Date(year, m - 1, 1).toLocaleDateString(language, { month: "long", year: "numeric" });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function ExportPdfButton() {
  const { t, language } = useLanguage();
  const [open, setOpen] = useState(false);
  const [report, setReport] = useState<PdfReportType>("summary");
  const [months, setMonths] = useState<string[]>([]);
  const [period, setPeriod] = useState(ALL_MONTHS);
  const [isExporting, setIsExporting] = useState(false);

  // Only months that have transactions are offered; the newest one is preselected.
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    fetchExportMonths()
      .then((list) => {
        if (cancelled) return;
        setMonths(list);
        setPeriod(list[0] ?? ALL_MONTHS);
      })
      .catch(() => {
        if (!cancelled) setMonths([]);
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  async function handleExport() {
    setIsExporting(true);
    try {
      const range = period === ALL_MONTHS ? undefined : monthRange(period);
      const blob = await exportTransactionsPdf(language, { report, range });
      const baseName = REPORT_TYPES.find((r) => r.value === report)?.fileName ?? "report";
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${baseName}-${range ? period : ALL_MONTHS}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      setOpen(false);
    } catch (err) {
      toast.error(extractErrorMessage(err, t("transactions.export.error")));
    } finally {
      setIsExporting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" size="sm" />}>
        {t("transactions.export.buttonPdf")}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("transactions.export.pdfTitle")}</DialogTitle>
          <DialogDescription>{t("transactions.export.pdfDescription")}</DialogDescription>
        </DialogHeader>
        <div className="space-y-5">
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">{t("transactions.export.reportType")}</legend>
            <div className="grid gap-2">
              {REPORT_TYPES.map(({ value }) => (
                <label
                  key={value}
                  className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-sm transition-colors ${
                    report === value ? "border-ring bg-muted" : "hover:bg-muted/50"
                  }`}
                >
                  <input
                    type="radio"
                    name="pdf-report-type"
                    value={value}
                    checked={report === value}
                    onChange={() => setReport(value)}
                    className="mt-1"
                  />
                  <span>
                    <span className="block font-medium">{t(`transactions.export.report.${value}.title`)}</span>
                    <span className="block text-muted-foreground">
                      {t(`transactions.export.report.${value}.description`)}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="space-y-2">
            <Label htmlFor="export-period">{t("transactions.export.period")}</Label>
            <select
              id="export-period"
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
              className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm dark:bg-input/30"
            >
              <option value={ALL_MONTHS}>{t("transactions.export.allMonths")}</option>
              {months.map((month) => (
                <option key={month} value={month}>
                  {monthLabel(month, language)}
                </option>
              ))}
            </select>
          </div>
        </div>
        <DialogFooter>
          <Button onClick={handleExport} disabled={isExporting}>
            {isExporting ? t("transactions.export.exportingPdf") : t("transactions.export.download")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
