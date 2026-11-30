/**
 * Parses spoken shop amounts in Hindi, Urdu, Roman Urdu and English.
 * Supports digit amounts plus common number words up to crore.
 */
const WORD_VALUES: Record<string, number> = {
  // Units — Hindi / Urdu / Roman Urdu / English
  zero:0, oh:0, shunya:0, shoonya:0, sifr:0, صفر:0,
  one:1, ek:1, aik:1, aik:1, ایک:1, एक:1,
  two:2, do:2, dho:2, دو:2, दो:2,
  three:3, teen:3, تین:3, तीन:3,
  four:4, char:4, chaar:4, چار:4, चार:4,
  five:5, paanch:5, panch:5, پانچ:5, पांच:5, पाँच:5,
  six:6, cheh:6, chhe:6, چھ:6, چھے:6, छह:6,
  seven:7, saat:7, sat:7, سات:7, सात:7,
  eight:8, aath:8, aat:8, آٹھ:8, आठ:8,
  nine:9, nau:9, نو:9, नौ:9,
  ten:10, das:10, دس:10, दस:10,
  eleven:11, gyarah:11, gyaarah:11, گیارہ:11, ग्यारह:11,
  twelve:12, barah:12, bara:12, بارہ:12, बारह:12,
  thirteen:13, terah:13, تیرہ:13, तेरह:13,
  fourteen:14, chaudah:14, چودہ:14, चौदह:14,
  fifteen:15, pandrah:15, پندرہ:15, पंद्रह:15,
  sixteen:16, solah:16, سولہ:16, सोलह:16,
  seventeen:17, satrah:17, سترہ:17, सत्रह:17,
  eighteen:18, atharah:18, اٹھارہ:18, अठारह:18,
  nineteen:19, unnees:19, unnis:19, انیس:19, उन्नीस:19,
  twenty:20, bees:20, بیس:20, बीस:20,
  thirty:30, tees:30, تیس:30, तीस:30,
  forty:40, chalees:40, chalis:40, چالیس:40, चालीस:40,
  fifty:50, pachaas:50, pachas:50, پچاس:50, पचास:50,
  sixty:60, saath:60, ساٹھ:60, साठ:60,
  seventy:70, sattar:70, ستر:70, सत्तर:70,
  eighty:80, assi:80, اسی:80, अस्सी:80,
  ninety:90, nabbe:90, نوے:90, नब्बे:90,
  // Common hundred forms
  hundred:100, sau:100, so:100, سو:100, सौ:100,
};
const SCALES: Record<string, number> = {
  thousand:1_000, hazaar:1_000, 
  ہزار:1_000, ہزاروں:1_000, हजार:1_000, हज़ार:1_000,
  lakh:100_000, lac:100_000, laakh:100_000, لاکھ:100_000, لاکھوں:100_000, लाख:100_000,
  crore:10_000_000, karor:10_000_000, کروڑ:10_000_000, करोड़:10_000_000,
};

export interface SpokenAmount {
  amount: string;
  index: number;
  length: number;
}

export function parseSpokenAmount(input: string): SpokenAmount | null {
  const digit = input.match(/(?:rs\\.?\\s*)?([0-9][0-9,]*(?:\\.[0-9]{1,2})?)/i);
  if (digit?.[1]) {
    return { amount: digit[1].replace(/,/g, ""), index: digit.index ?? 0, length: digit[0].length };
  }

  const tokens = [...input.matchAll(/[\\p{L}\\p{N}]+/gu)];
  for (let start = 0; start < tokens.length; start += 1) {
    const first = tokens[start];
    const firstWord = first[0].toLocaleLowerCase();
    const firstNumber = Number(firstWord);
    if (!(Number.isFinite(firstNumber) && /^\\d+$/.test(firstWord)) && !(firstWord in WORD_VALUES) && !(firstWord in SCALES)) continue;

    let total = 0;
    let current = 0;
    let consumed = 0;
    for (let i = start; i < tokens.length; i += 1) {
      const word = tokens[i][0].toLocaleLowerCase();
      const numeric = Number(word);
      if (/^\\d+$/.test(word)) {
        current += numeric;
      } else if (word in WORD_VALUES) {
        const value = WORD_VALUES[word];
        if (value === 100) current = (current || 1) * 100;
        else current += value;
      } else if (word in SCALES) {
        const scale = SCALES[word];
        if (scale === 1_000) {
          total += (current || 1) * scale;
          current = 0;
        } else {
          total += (current || 1) * scale;
          current = 0;
        }
      } else {
        break;
      }
      consumed = i - start + 1;
    }
    const value = total + current;
    if (consumed > 0 && value > 0 && Number.isSafeInteger(value)) {
      const endToken = tokens[start + consumed - 1];
      const index = first.index ?? 0;
      const end = (endToken.index ?? index) + endToken[0].length;
      return { amount: String(value), index, length: end - index };
    }
  }
  return null;
}
