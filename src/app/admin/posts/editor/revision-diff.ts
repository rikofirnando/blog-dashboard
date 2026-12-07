export type DiffRow = { before?: number; after?: number; kind: "equal" | "removed" | "added" | "modified" };

export function lineDiff(original: string[], changed: string[]) {
  const rows: DiffRow[] = [];
  let first = 0;
  let lastBefore = original.length;
  let lastAfter = changed.length;
  let removed = 0;
  let added = 0;
  while (first < lastBefore && first < lastAfter && original[first] === changed[first]) {
    rows.push({ before: first, after: first, kind: "equal" });
    first++;
  }
  while (lastBefore > first && lastAfter > first && original[lastBefore - 1] === changed[lastAfter - 1]) {
    lastBefore--;
    lastAfter--;
  }

  function edits(from: number, to: number, beforeEnd: number, afterEnd: number) {
    removed += beforeEnd - from;
    added += afterEnd - to;
    while (from < beforeEnd || to < afterEnd) {
      const before = from < beforeEnd ? from++ : undefined;
      const after = to < afterEnd ? to++ : undefined;
      rows.push({ before, after, kind: before === undefined ? "added" : after === undefined ? "removed" : "modified" });
    }
  }

  const height = lastBefore - first;
  const width = lastAfter - first;
  // Bound the LCS matrix. For very large replacements, align the changed range as a single hunk.
  if (height && width && height * width <= 1_000_000) {
    const stride = width + 1;
    const matrix = new Uint32Array((height + 1) * stride);
    for (let y = height - 1; y >= 0; y--) {
      for (let x = width - 1; x >= 0; x--) {
        const i = y * stride + x;
        matrix[i] = original[first + y] === changed[first + x]
          ? 1 + matrix[i + stride + 1] : Math.max(matrix[i + 1], matrix[i + stride]);
      }
    }
    let y = 0, x = 0, from = first, to = first;
    while (y < height && x < width) {
      if (original[first + y] === changed[first + x]) {
        edits(from, to, first + y, first + x);
        rows.push({ before: first + y, after: first + x, kind: "equal" });
        from = first + ++y;
        to = first + ++x;
      } else if (matrix[(y + 1) * stride + x] >= matrix[y * stride + x + 1]) y++;
      else x++;
    }
    edits(from, to, lastBefore, lastAfter);
  } else {
    edits(first, first, lastBefore, lastAfter);
  }

  for (let before = lastBefore, after = lastAfter; before < original.length; before++, after++) {
    rows.push({ before, after, kind: "equal" });
  }
  return { rows, removed, added };
}
