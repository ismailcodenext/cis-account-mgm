import Decimal from "decimal.js";

Decimal.set({
  precision: 20,
  rounding: Decimal.ROUND_HALF_UP,
});

export type MoneyInput = Decimal.Value;

export function toDecimal(value: MoneyInput): Decimal {
  return new Decimal(value || 0);
}

export function addMoney(a: MoneyInput, b: MoneyInput): Decimal {
  return toDecimal(a).plus(toDecimal(b));
}

export function subMoney(a: MoneyInput, b: MoneyInput): Decimal {
  return toDecimal(a).minus(toDecimal(b));
}

export function sumMoney(values: MoneyInput[]): Decimal {
  return values.reduce<Decimal>(
    (acc, val) => acc.plus(toDecimal(val)),
    new Decimal(0)
  );
}

/**
 * Pure-string Indian / Bangladeshi lakh & crore integer grouping.
 * Avoids IEEE-754 float conversion for exact Decimal(15, 2) formatting.
 */
function groupBangladeshiDigits(integerDigits: string): string {
  if (integerDigits.length <= 3) return integerDigits;
  const lastThree = integerDigits.slice(-3);
  const leading = integerDigits.slice(0, -3);
  const groupedLeading = leading.replace(/\B(?=(\d{2})+(?!\d))/g, ",");
  return `${groupedLeading},${lastThree}`;
}

/**
 * Computes CIS consolidated final variance using exact accounting formula:
 * General Variance = Total Income - (Total Expenditure + General Administrative Expenses)
 */
export function computeGeneralVariance(params: {
  totalIncome: MoneyInput;
  totalProjectExpenditure: MoneyInput;
  generalAdminExpenses: MoneyInput;
}): {
  totalIncome: Decimal;
  totalProjectExpenditure: Decimal;
  projectVariance: Decimal;
  generalAdminExpenses: Decimal;
  combinedOutflow: Decimal;
  generalVariance: Decimal;
} {
  const totalIncome = toDecimal(params.totalIncome);
  const totalProjectExpenditure = toDecimal(params.totalProjectExpenditure);
  const generalAdminExpenses = toDecimal(params.generalAdminExpenses);

  const projectVariance = totalIncome.minus(totalProjectExpenditure);
  const combinedOutflow = totalProjectExpenditure.plus(generalAdminExpenses);
  const generalVariance = totalIncome.minus(combinedOutflow);

  return {
    totalIncome,
    totalProjectExpenditure,
    projectVariance,
    generalAdminExpenses,
    combinedOutflow,
    generalVariance,
  };
}

/**
 * Formats a monetary value in Bangladeshi Taka (৳) using exact pure-string
 * lakh & crore grouping (e.g., ৳1,24,50,000.00) without floating-point loss.
 */
export function formatBDT(
  value: MoneyInput,
  options?: {
    showDecimals?: boolean;
    showSymbol?: boolean;
    showSign?: boolean;
  }
): string {
  const { showDecimals = false, showSymbol = true, showSign = false } =
    options ?? {};

  const dec = toDecimal(value);
  const isNegative = dec.isNegative();
  const fixedStr = dec.abs().toFixed(showDecimals ? 2 : 0);
  const [intPart, decPart] = fixedStr.split(".");
  const groupedInt = groupBangladeshiDigits(intPart ?? "0");
  const formatted =
    showDecimals && decPart !== undefined
      ? `${groupedInt}.${decPart}`
      : groupedInt;

  const sign = isNegative ? "-" : showSign && dec.greaterThan(0) ? "+" : "";
  const symbol = showSymbol ? "৳" : "";

  return `${sign}${symbol}${formatted}`;
}

/**
 * Formats large BDT figures compactly in Crore / Lakh for chart axes.
 */
export function formatBDTCompact(value: MoneyInput): string {
  const dec = toDecimal(value);
  const abs = dec.abs();
  const sign = dec.isNegative() ? "-" : "";

  if (abs.gte(10_000_000)) {
    return `${sign}৳${abs.div(10_000_000).toFixed(2)} Cr`;
  }
  if (abs.gte(100_000)) {
    return `${sign}৳${abs.div(100_000).toFixed(1)} L`;
  }
  if (abs.gte(1_000)) {
    return `${sign}৳${abs.div(1_000).toFixed(0)}k`;
  }
  return formatBDT(dec);
}
