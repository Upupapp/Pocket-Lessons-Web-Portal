/** Numbers in words, 0 to 1000, in English and Filipino. */

const EN_ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const EN_TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

/** "thirty-four", "one hundred five", "one thousand". */
export function englishWords(n: number): string {
  if (!Number.isInteger(n) || n < 0 || n > 1000) return String(n);
  if (n === 1000) return 'one thousand';
  if (n < 20) return EN_ONES[n];
  if (n < 100) return EN_TENS[Math.floor(n / 10)] + (n % 10 ? '-' + EN_ONES[n % 10] : '');
  const rest = n % 100;
  return `${EN_ONES[Math.floor(n / 100)]} hundred${rest ? ' ' + englishWords(rest) : ''}`;
}

const FIL_ONES = ['sero', 'isa', 'dalawa', 'tatlo', 'apat', 'lima', 'anim', 'pito', 'walo', 'siyam'];
const FIL_TEENS = ['sampu', 'labing-isa', 'labindalawa', 'labintatlo', 'labing-apat', 'labinlima', 'labing-anim', 'labimpito', 'labingwalo', 'labinsiyam'];
const FIL_TENS = ['', '', 'dalawampu', 'tatlumpu', 'apatnapu', 'limampu', 'animnapu', 'pitumpu', 'walumpu', 'siyamnapu'];
const FIL_HUNDREDS = ['', 'isandaan', 'dalawandaan', 'tatlondaan', 'apatnaraan', 'limandaan', 'animnaraan', 'pitondaan', 'walondaan', 'siyamnaraan'];

/** "tatlumpu't apat", "isandaan at lima", "isanlibo". */
export function filipinoWords(n: number): string {
  if (!Number.isInteger(n) || n < 0 || n > 1000) return String(n);
  if (n === 1000) return 'isanlibo';
  if (n < 10) return FIL_ONES[n];
  if (n < 20) return FIL_TEENS[n - 10];
  if (n < 100) return FIL_TENS[Math.floor(n / 10)] + (n % 10 ? "'t " + FIL_ONES[n % 10] : '');
  const rest = n % 100;
  if (!rest) return FIL_HUNDREDS[Math.floor(n / 100)];
  return `${FIL_HUNDREDS[Math.floor(n / 100)]}${rest < 10 ? ' at ' : ' '}${filipinoWords(rest)}`;
}
