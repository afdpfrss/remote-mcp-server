/** 日本語は空白で区切られないので、空白区切りの語 + 2文字の並びで一致を数える。 */
export function queryTerms(query: string): string[] {
  const q = query.trim().toLowerCase();
  const terms = new Set<string>();
  for (const w of q.split(/[\s、。,.?!?!]+/).filter(Boolean)) {
    terms.add(w);
    if (w.length > 2) for (let i = 0; i < w.length - 1; i++) terms.add(w.slice(i, i + 2));
  }
  return [...terms];
}

export function score(terms: string[], fields: { text: string; weight: number }[]): number {
  let s = 0;
  for (const t of terms) {
    for (const f of fields) if (f.text.toLowerCase().includes(t)) s += f.weight * Math.min(t.length, 4);
  }
  return s;
}
