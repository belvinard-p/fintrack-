"use client";

import { useState } from "react";
import { toast } from "sonner";
import { exportTransactionsPdf } from "../services/transactions-api";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useLanguage } from "@/lib/i18n";
import { extractErrorMessage } from "@/lib/error";

function currentMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

function monthRange(month: string): { dateFrom: string; dateTo: string } {
  const [year, m] = month.split("-").map(Number);
  const lastDay = new Date(year, m, 0).getDate();
  return {
    dateFrom: `${month}-01`,
    dateTo: `${month}-${String(lastDay).padStart(2, "0")}`,
  };
}

export function ExportPdfButton() {
  const { t, language } = useLanguage();
  const [open, setOpen] = useState(false);
  const [allMonths, setAllMonths] = useState(true);
  const [month, setMonth] = useState(currentMonth());
  const [isExporting, setIsExporting] = useState(false);

  async function handleExport() {
    setIsExporting(true);
    try {
      const range = !allMonths && month ? monthRange(month) : undefined;
      const blob = await exportTransactionsPdf(language, range);
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = range ? `transactions-${month}.pdf` : "transactions.pdf";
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
        <div className="space-y-4">
          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              variant={allMonths ? "default" : "outline"}
              onClick={() => setAllMonths(true)}
            >
              {t("transactions.export.allMonths")}
            </Button>
            <Button
              type="button"
              size="sm"
              variant={!allMonths ? "default" : "outline"}
              onClick={() => setAllMonths(false)}
            >
              {t("transactions.export.specificMonth")}
            </Button>
          </div>
          {!allMonths && (
            <div className="space-y-2">
              <Label htmlFor="export-month">{t("transactions.export.monthLabel")}</Label>
              <Input
                id="export-month"
                type="month"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
              />
            </div>
          )}
        </div>
        <DialogFooter>
          <Button onClick={handleExport} disabled={isExporting || (!allMonths && !month)}>
            {isExporting ? t("transactions.export.exportingPdf") : t("transactions.export.download")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
