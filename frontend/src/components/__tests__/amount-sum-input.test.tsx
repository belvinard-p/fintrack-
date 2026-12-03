import { describe, it, expect } from "vitest";
import { useState } from "react";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { render } from "@/tests/render";
import { AmountSumInput } from "../amount-sum-input";

function Harness() {
  const [value, setValue] = useState("");
  return <AmountSumInput id="amount" value={value} onChange={setValue} />;
}

describe("AmountSumInput", () => {
  it("shows the total of several amounts as you type", async () => {
    const user = userEvent.setup();
    render(<Harness />);

    await user.type(screen.getByRole("textbox"), "1500 + 2000 + 500");
    expect(screen.getByText("Total: 4000.00")).toBeInTheDocument();
  });

  it("flags a half-typed sum and drops letters", async () => {
    const user = userEvent.setup();
    render(<Harness />);

    await user.type(screen.getByRole("textbox"), "12abc +");
    expect(screen.getByRole("textbox")).toHaveValue("12 +");
    expect(screen.getByText(/only numbers separated by \+/i)).toBeInTheDocument();
  });
});
