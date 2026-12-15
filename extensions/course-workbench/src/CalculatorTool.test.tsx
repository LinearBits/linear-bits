import { fireEvent, render, screen } from "@testing-library/react";
import type { CourseStudyCalculator } from "@linearbits/sdk";
import { expect, it } from "vitest";
import { CalculatorTool } from "./CalculatorTool";

const goSliceCalculator: CourseStudyCalculator = {
  id: "go-slice-growth-sim",
  title: "Go Slice Backing-Array Growth & Aliasing Simulator",
  summary: "Inspect repeated append calls and copied elements.",
  preset: "go-slice-growth",
  inputs: [
    {
      id: "appends",
      label: "Sequential append calls",
      kind: "range",
      min: 1,
      max: 64,
      step: 1,
      defaultValue: 20,
      unit: " items",
    },
    {
      id: "initialCap",
      label: "Initial capacity make([]T, 0, cap)",
      kind: "range",
      min: 0,
      max: 64,
      step: 1,
      defaultValue: 0,
      unit: " slots",
    },
  ],
};

it("reports copied elements when the Go example grows only once", () => {
  render(<CalculatorTool spec={goSliceCalculator} />);
  fireEvent.change(screen.getByRole("slider", { name: /^Initial capacity/ }), {
    target: { value: "8" },
  });
  fireEvent.change(
    screen.getByRole("slider", { name: /^Sequential append calls/ }),
    {
      target: { value: "9" },
    },
  );
  expect(screen.getByText("len=9, cap=16")).toBeTruthy();
  expect(screen.getByText("1 alloc")).toBeTruthy();
  expect(screen.getByText("8 elements copied")).toBeTruthy();

  fireEvent.change(
    screen.getByRole("slider", { name: /^Sequential append calls/ }),
    {
      target: { value: "8" },
    },
  );
  expect(screen.getByText("0 allocs")).toBeTruthy();
  expect(screen.getByText("No elements copied")).toBeTruthy();
});

it("clamps pasted out-of-range numeric inputs to input min/max", () => {
  const numberCalc: CourseStudyCalculator = {
    id: "hash-load-sim",
    title: "Hash Table Load Simulator",
    summary: "Inspect buckets and probes.",
    preset: "ds-operations",
    inputs: [
      {
        id: "elements",
        label: "Elements",
        kind: "number",
        min: 1,
        max: 10000,
        defaultValue: 1024,
      },
      {
        id: "loadFactor",
        label: "Load factor",
        kind: "number",
        min: 10,
        max: 90,
        defaultValue: 75,
      },
    ],
  };

  render(<CalculatorTool spec={numberCalc} />);
  const elementsInput = screen.getByLabelText("Elements") as HTMLInputElement;
  const loadInput = screen.getByLabelText("Load factor") as HTMLInputElement;

  fireEvent.change(loadInput, { target: { value: "0" } });
  fireEvent.change(elementsInput, { target: { value: "1000000000" } });
  expect(document.body.textContent).not.toMatch(/NaN|Infinity/);
  // Clamped to elements=10000, loadFactor=10 -> buckets = pow2(ceil(log2(10000/0.1))) = 131,072
  expect(screen.getByText("131,072")).toBeTruthy();

  fireEvent.blur(elementsInput);
  fireEvent.blur(loadInput);
  expect(elementsInput.value).toBe("10000");
  expect(loadInput.value).toBe("10");
});
