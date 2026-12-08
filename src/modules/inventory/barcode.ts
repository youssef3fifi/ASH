// Barcode patterns for label printing: EAN-13 when the value is a valid
// EAN-13 (ASH's internal codes and most manufacturer codes), otherwise
// Code 128 set B. Returns module widths, alternating bar and space,
// starting with a bar.

export const code128Patterns = [
  "212222",
  "222122",
  "222221",
  "121223",
  "121322",
  "131222",
  "122213",
  "122312",
  "132212",
  "221213",
  "221312",
  "231212",
  "112232",
  "122132",
  "122231",
  "113222",
  "123122",
  "123221",
  "223211",
  "221132",
  "221231",
  "213212",
  "223112",
  "312131",
  "311222",
  "321122",
  "321221",
  "312212",
  "322112",
  "322211",
  "212123",
  "212321",
  "232121",
  "111323",
  "131123",
  "131321",
  "112313",
  "132113",
  "132311",
  "211313",
  "231113",
  "231311",
  "112133",
  "112331",
  "132131",
  "113123",
  "113321",
  "133121",
  "313121",
  "211331",
  "231131",
  "213113",
  "213311",
  "213131",
  "311123",
  "311321",
  "331121",
  "312113",
  "312311",
  "332111",
  "314111",
  "221411",
  "431111",
  "111224",
  "111422",
  "121124",
  "121421",
  "141122",
  "141221",
  "112214",
  "112412",
  "122114",
  "122411",
  "142112",
  "142211",
  "241211",
  "221114",
  "413111",
  "241112",
  "134111",
  "111242",
  "121142",
  "121241",
  "114212",
  "124112",
  "124211",
  "411212",
  "421112",
  "421211",
  "212141",
  "214121",
  "412121",
  "111143",
  "111341",
  "131141",
  "114113",
  "114311",
  "411113",
  "411311",
  "113141",
  "114131",
  "311141",
  "411131",
  "211412",
  "211214",
  "211232",
  "2331112",
];

export function isEan13(value: string) {
  if (!/^\d{13}$/.test(value)) return false;
  let total = 0;
  for (let index = 0; index < 12; index++) {
    total += Number(value[index]) * (index % 2 ? 3 : 1);
  }
  return (10 - (total % 10)) % 10 === Number(value[12]);
}

const eanL = [
  "0001101",
  "0011001",
  "0010011",
  "0111101",
  "0100011",
  "0110001",
  "0101111",
  "0111011",
  "0110111",
  "0001011",
];
const eanParity = [
  "LLLLLL",
  "LLGLGG",
  "LLGGLG",
  "LLGGGL",
  "LGLLGG",
  "LGGLLG",
  "LGGGLL",
  "LGLGLG",
  "LGLGGL",
  "LGGLGL",
];

function invert(bits: string) {
  return bits.replace(/[01]/g, (bit) => (bit === "0" ? "1" : "0"));
}

function ean13Bits(value: string) {
  const parity = eanParity[Number(value[0])];
  let bits = "101";
  for (let index = 1; index <= 6; index++) {
    const left = eanL[Number(value[index])];
    bits +=
      parity[index - 1] === "L"
        ? left
        : invert(left).split("").reverse().join("");
  }
  bits += "01010";
  for (let index = 7; index <= 12; index++)
    bits += invert(eanL[Number(value[index])]);
  return bits + "101";
}

function bitsToWidths(bits: string) {
  const widths: number[] = [];
  let current = bits[0];
  let run = 0;
  for (const bit of bits) {
    if (bit === current) run++;
    else {
      widths.push(run);
      current = bit;
      run = 1;
    }
  }
  widths.push(run);
  return widths;
}

export function barcodeWidths(value: string) {
  if (isEan13(value))
    return { format: "ean13" as const, widths: bitsToWidths(ean13Bits(value)) };
  if (!/^[ -~]+$/.test(value)) return null;
  const codes = [104];
  for (const char of value) codes.push(char.charCodeAt(0) - 32);
  const checksum =
    codes.reduce((sum, code, index) => sum + code * Math.max(index, 1), 0) %
    103;
  codes.push(checksum, 106);
  const widths = codes.flatMap((code) =>
    code128Patterns[code].split("").map(Number),
  );
  return { format: "code128" as const, widths };
}
