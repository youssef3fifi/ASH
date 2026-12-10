// Forgiving search shared by every search box. The database applies the same
// rules (ash_private.search_fold / search_score) to the lists it searches, so
// a word finds the same rows whether the browser or the server filters.

/** Lower-case text with Arabic letter variants, diacritics and digits folded. */
export function foldSearch(value: string) {
  return value
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/[ً-ٰٟـ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function levenshtein(a: string, b: string) {
  if (a === b) return 0;
  const left = [...a];
  const right = [...b];
  let previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let i = 1; i <= left.length; i += 1) {
    const current = [i];
    for (let j = 1; j <= right.length; j += 1) {
      current[j] = Math.min(
        previous[j] + 1,
        current[j - 1] + 1,
        previous[j - 1] + (left[i - 1] === right[j - 1] ? 0 : 1),
      );
    }
    previous = current;
  }
  return previous[right.length];
}

const wordBreak = /[\s\-_/.,()،+]+/;

/**
 * 0 when some typed word is missing from the text. Otherwise the average of
 * 3 (a word starts with it), 2 (it appears inside the text) or 1 (one typo
 * away, two for words of seven letters or more; a three-letter word may miss
 * one letter of a four-letter word). Numbers never match by typo.
 */
export function searchScore(term: string, text: string) {
  const typed = foldSearch(term).split(" ").filter(Boolean);
  if (typed.length === 0) return 0;
  const hay = foldSearch(text);
  const words = hay.split(wordBreak).filter(Boolean);
  let total = 0;
  for (const word of typed) {
    let best = 0;
    if (hay.includes(word)) {
      best = words.some((candidate) => candidate.startsWith(word)) ? 3 : 2;
    } else {
      const length = [...word].length;
      if (length >= 4 && /[^0-9]/.test(word)) {
        const allowed = length >= 7 ? 2 : 1;
        const near = words.some(
          (candidate) =>
            Math.min(
              levenshtein(word, candidate),
              levenshtein(word, [...candidate].slice(0, length).join("")),
            ) <= allowed,
        );
        if (near) best = 1;
      } else if (length === 3 && /[^0-9]/.test(word)) {
        // A short word missing one letter, e.g. «ميه» for «مياه».
        const near = words.some(
          (candidate) =>
            [...candidate].length === 4 &&
            candidate[0] === word[0] &&
            levenshtein(word, candidate) === 1,
        );
        if (near) best = 1;
      }
    }
    if (best === 0) return 0;
    total += best;
  }
  return total / typed.length;
}

/** The matching items, best first; ties keep their original order. */
export function fuzzyFilter<T>(
  items: readonly T[],
  term: string,
  text: (item: T) => string,
) {
  if (!foldSearch(term)) return [...items];
  return items
    .map((item, index) => ({
      item,
      index,
      score: searchScore(term, text(item)),
    }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map((entry) => entry.item);
}

/** Distinct suggestion labels that match what is typed, best first. */
export function suggest(options: readonly string[], term: string, limit = 8) {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const option of fuzzyFilter(options, term, (value) => value)) {
    const key = foldSearch(option);
    if (!key || seen.has(key) || key === foldSearch(term)) continue;
    seen.add(key);
    result.push(option);
    if (result.length >= limit) break;
  }
  return result;
}
