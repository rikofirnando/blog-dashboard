const key = "practice-api-checklist";
export function progress(step = 0) {
  try {
    const next = step < 0 ? 0 : Number(sessionStorage.getItem(key)) | step;
    sessionStorage.setItem(key, String(next));
    return next;
  } catch { return step; }
}
