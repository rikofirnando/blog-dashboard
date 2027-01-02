type DailyPublications = { day: string; count: number };

export function publicationSummary(activity: DailyPublications[]) {
  const total = activity.reduce((sum, { count }) => sum + count, 0);
  const activeMonths = new Set(activity.map(({ day }) => day.slice(0, 7))).size;
  const busiest = [...activity].sort((a, b) => b.count - a.count || a.day.localeCompare(b.day))[0];
  return { total, average: activeMonths ? total / activeMonths : null, busiest };
}
