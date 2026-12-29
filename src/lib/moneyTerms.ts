/** The founders' agreed words (#98, #477). `who` is whoever is being paid, where that may not be the host. */
export const moneyTerms = (who?: string) =>
  `Costs are set by ${who ?? 'the host'}. wya doesn't hold or move money, and can't issue refunds or settle disputes. For payments, cancellations and refunds, contact ${who ?? 'your host'} directly.`;
