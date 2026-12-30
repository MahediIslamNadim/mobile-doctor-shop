import { describe, expect, it } from "vitest";
import {
  addDaysToDateKey,
  computeMicroscopeAndRunwayForecast,
} from "../microscopeForecast";
import { CashTransaction, ShopSettings } from "../types";

const BASE_SETTINGS: ShopSettings = {
  rules: {
    parts: 30,
    tools: 20,
    rent: 20,
    personal: 20,
    emergency: 10,
  },
  microscope_goal: 30000,
  microscope_starting_fund: 6000,
  next_job_number: 1001,
  next_tx_number: 1,
  shop_name: "Mobile Doctor",
  shop_location: "Kadamchal Bazar",
  shop_phone: "01711000000",
  default_warranty_condition: "",
};

function makeTx(overrides: Partial<CashTransaction> = {}): CashTransaction {
  return {
    id: "TX-1",
    date: "2026-12-20",
    type: "income",
    category: "repair",
    amount: 10000,
    description: "রিপেয়ার আয়",
    ...overrides,
  };
}

describe("microscopeForecast", () => {
  it("adds and subtracts days on YYYY-MM-DD keys accurately", () => {
    expect(addDaysToDateKey("2026-12-30", 5)).toBe("2027-01-04");
    expect(addDaysToDateKey("2026-12-30", -29)).toBe("2026-12-01");
  });

  it("computes 30-day microscope savings pace, ETA, and cash runway", () => {
    const transactions: CashTransaction[] = [
      // 30-day income = 60,000 -> 20% tools allocation = 12,000 -> 400/day
      makeTx({ id: "TX-1", date: "2026-12-05", type: "income", amount: 30000 }),
      makeTx({ id: "TX-2", date: "2026-12-20", type: "income", amount: 30000 }),
      // 30-day non-parts overhead = 9,000 (rent 6000 + personal 3000) -> 300/day
      makeTx({
        id: "TX-3",
        date: "2026-12-02",
        type: "expense",
        category: "rent",
        amount: 6000,
      }),
      makeTx({
        id: "TX-4",
        date: "2026-12-15",
        type: "expense",
        category: "personal",
        amount: 3000,
      }),
      // Parts expense is excluded from overhead burn
      makeTx({
        id: "TX-5",
        date: "2026-12-18",
        type: "expense",
        category: "parts",
        amount: 21000,
      }),
    ];

    const report = computeMicroscopeAndRunwayForecast(
      transactions,
      BASE_SETTINGS,
      "2026-12-30"
    );

    // currentFund = 6000 + 12000 = 18000; remaining = 12000; dailyToolsPace = 400
    expect(report.currentFund).toBe(18000);
    expect(report.remainingToGoal).toBe(12000);
    expect(report.isGoalReached).toBe(false);
    expect(report.dailyToolsPace).toBe(400);
    expect(report.estimatedDaysToGoal).toBe(30);
    expect(report.projectedGoalDate).toBe("2027-01-29");

    // cashInHand = 60000 - 30000 = 30000; dailyOverheadBurn = 300 -> 100 days (healthy)
    expect(report.cashInHand).toBe(30000);
    expect(report.overhead30d).toBe(9000);
    expect(report.dailyOverheadBurn).toBe(300);
    expect(report.runwayDays).toBe(100);
    expect(report.runwayHealth).toBe("healthy");
  });

  it("handles reached goal and critical runway cleanly", () => {
    const reached = computeMicroscopeAndRunwayForecast(
      [
        makeTx({ id: "TX-1", date: "2026-12-10", type: "income", amount: 150000 }),
        makeTx({
          id: "TX-2",
          date: "2026-12-12",
          type: "expense",
          category: "rent",
          amount: 147000,
        }),
      ],
      BASE_SETTINGS,
      "2026-12-30"
    );

    expect(reached.isGoalReached).toBe(true);
    expect(reached.estimatedDaysToGoal).toBe(0);
    expect(reached.projectedGoalDate).toBe("2026-12-30");
    // cashInHand = 3000, dailyOverheadBurn = 4900 -> runwayDays = 0 (critical)
    expect(reached.runwayDays).toBe(0);
    expect(reached.runwayHealth).toBe("critical");
  });

  it("handles empty transactions without NaN", () => {
    const empty = computeMicroscopeAndRunwayForecast(
      [],
      BASE_SETTINGS,
      "2026-12-30"
    );
    expect(empty.dailyToolsPace).toBe(0);
    expect(empty.estimatedDaysToGoal).toBeNull();
    expect(empty.projectedGoalDate).toBeNull();
    expect(empty.runwayDays).toBe(0);
    expect(empty.runwayHealth).toBe("critical");
  });
});
