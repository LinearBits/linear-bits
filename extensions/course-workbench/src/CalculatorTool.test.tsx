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
  expect(screen.getAllByText("1 alloc").length).toBeGreaterThanOrEqual(1);
  expect(screen.getByText("8 elements copied")).toBeTruthy();

  fireEvent.change(
    screen.getByRole("slider", { name: /^Sequential append calls/ }),
    {
      target: { value: "8" },
    },
  );
  expect(screen.getAllByText("0 allocs").length).toBeGreaterThanOrEqual(1);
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

it("renders live SVG charts for calculus and Java memory presets with labeled values", () => {
  const calculusCalc: CourseStudyCalculator = {
    id: "calc-plot",
    title: "Calculus Plotter",
    summary: "Secant vs tangent.",
    preset: "math-calculus-plotter",
    inputs: [
      { id: "fn", label: "Function", kind: "select", defaultValue: "x2", options: [{ value: "x2", label: "x^2" }] },
      { id: "x0", label: "x0", kind: "range", min: -1, max: 2, step: 0.5, defaultValue: 1 },
      { id: "h", label: "h", kind: "range", min: 0.1, max: 1, step: 0.1, defaultValue: 0.5 },
      { id: "riemannN", label: "Bars", kind: "range", min: 2, max: 20, step: 1, defaultValue: 8 },
    ],
  };
  const { unmount } = render(<CalculatorTool spec={calculusCalc} />);
  expect(screen.getByRole("img", { name: /midpoint Riemann sum/i })).toBeTruthy();
  unmount();

  const javaCalc: CourseStudyCalculator = {
    id: "java-mem",
    title: "JVM Heap",
    summary: "Compare heap bytes.",
    preset: "java-memory-layout",
    inputs: [
      { id: "count", label: "Stored ints", kind: "range", min: 100, max: 10000, step: 100, defaultValue: 10000 },
      { id: "container", label: "Container", kind: "select", defaultValue: "int-array", options: [{ value: "int-array", label: "int[]" }] },
    ],
  };
  render(<CalculatorTool spec={javaCalc} />);
  expect(screen.getByText(/HotSpot heap anatomy/)).toBeTruthy();
  expect(screen.getByText(/39\.1 KB · 1\.0×/)).toBeTruthy();
});
