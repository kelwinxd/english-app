const DRINK =
  /\b(beers?|lager|ale|pint|wine|cocktails?|soda|coke|water|juice|whiske?y|vodka|gin|rum|tequila|caipirinha|margarita|mojito|martini|drinks?)\b/;
const ASKS =
  /\b(i'?ll|i will|i'?d|i would|i want|i wanna|can i|could i|may i|can you|could you|get me|give me|bring me|make me|pour me|please|let me|another|one more|for me|i choose)\b/;
const NOT_AN_ORDER = /\b(don'?t|didn'?t|do you|how much|what|which|no more|had|cancel|recommend)\b/;

/** A fala é um pedido de bebida? (o barman começa a preparar na hora) */
export function ordersDrink(text: string): boolean {
  const said = text.toLowerCase().replace(/’/g, "'");
  if (!DRINK.test(said)) return false;
  // "What do you recommend? ... I'll have a beer": basta uma frase ser pedido
  return said.split(/[.,!?;]+/).some((part) => {
    if (!DRINK.test(part) || NOT_AN_ORDER.test(part)) return false;
    return ASKS.test(part) || part.trim().split(/\s+/).length <= 4; // "A beer", "Two beers"
  });
}
