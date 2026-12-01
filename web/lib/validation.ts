// Shared client-side limits for manual and edited subscriptions.
export const MIN_NAME_LENGTH = 2;
export const MIN_AMOUNT_RUB = 1;
export const MAX_AMOUNT_RUB = 100_000;

// Match complete numeric input values, but keep incomplete text intact.
const NUMBER_PATTERN = /^-?(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?$/;

export function nameError(name: string): string | null {
  return name.trim().length < MIN_NAME_LENGTH
    ? `Название — минимум ${MIN_NAME_LENGTH} символа`
    : null;
}

export function amountError(amount: string): string | null {
  const value = Number(amount);
  if (!NUMBER_PATTERN.test(amount) || !Number.isFinite(value)) return "Введите сумму числом";
  if (value < MIN_AMOUNT_RUB || value > MAX_AMOUNT_RUB) {
    return `Сумма от ${MIN_AMOUNT_RUB} до ${MAX_AMOUNT_RUB.toLocaleString("ru-RU")} ₽`;
  }
  return null;
}
