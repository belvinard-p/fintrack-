import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { render } from "@/tests/render";
import { ExportPdfButton } from "../export-pdf-button";

const exportPdf = vi.fn();
vi.mock("../../services/transactions-api", () => ({
  fetchExportMonths: () => Promise.resolve(["2026-11", "2026-10"]),
  exportTransactionsPdf: (...args: unknown[]) => exportPdf(...args),
}));

describe("ExportPdfButton", () => {
  beforeEach(() => {
    exportPdf.mockReset();
    exportPdf.mockResolvedValue(new Blob(["%PDF"]));
    window.URL.createObjectURL = vi.fn(() => "blob:test");
    window.URL.revokeObjectURL = vi.fn();
  });

  it("offers only months with data and exports the chosen report for the newest month by default", async () => {
    const user = userEvent.setup();
    render(<ExportPdfButton />);

    await user.click(screen.getByRole("button", { name: /export pdf/i }));
    await waitFor(() => expect(screen.getAllByRole("option")).toHaveLength(3)); // all + 2 months

    await user.click(screen.getByRole("radio", { name: /transaction statement/i }));
    await user.click(screen.getByRole("button", { name: /download/i }));

    await waitFor(() => expect(exportPdf).toHaveBeenCalled());
    expect(exportPdf).toHaveBeenCalledWith(expect.any(String), {
      report: "detail",
      range: { dateFrom: "2026-11-01", dateTo: "2026-11-30" },
    });
  });

  it("exports every month when 'All months' is chosen", async () => {
    const user = userEvent.setup();
    render(<ExportPdfButton />);

    await user.click(screen.getByRole("button", { name: /export pdf/i }));
    await waitFor(() => expect(screen.getAllByRole("option")).toHaveLength(3));
    await user.selectOptions(screen.getByRole("combobox"), "all");
    await user.click(screen.getByRole("button", { name: /download/i }));

    await waitFor(() => expect(exportPdf).toHaveBeenCalled());
    expect(exportPdf).toHaveBeenCalledWith(expect.any(String), { report: "summary", range: undefined });
  });
});
