import { describe, it, expect } from "vitest";
import { screen } from "@testing-library/react";
import { render } from "@/tests/render";
import { SavedToGoalsCard } from "../saved-to-goals-card";
import { CategoryBreakdownList } from "../category-breakdown-list";

describe("SavedToGoalsCard", () => {
  it("shows the amount moved into goals, marked as not spending", () => {
    render(<SavedToGoalsCard total="65000.00" />);
    expect(screen.getByText("Saved toward goals")).toBeInTheDocument();
    expect(screen.getByText("65000.00")).toBeInTheDocument();
    expect(screen.getByText("Not counted as spending")).toBeInTheDocument();
  });

  it("renders nothing when nothing was saved", () => {
    const { container } = render(<SavedToGoalsCard total="0.00" />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe("CategoryBreakdownList", () => {
  it("names uncategorized debt payments instead of lumping them into Uncategorized", () => {
    render(
      <CategoryBreakdownList
        totalExpenses={60}
        categories={[
          { category_id: null, category_name: "Debt payments", total: "40.00" },
          { category_id: null, category_name: "Uncategorized", total: "20.00" },
        ]}
      />,
    );
    expect(screen.getByText("Debt payments")).toBeInTheDocument();
    expect(screen.getByText("Uncategorized")).toBeInTheDocument();
  });
});
