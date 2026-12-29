import { Pagination } from "@/components/ui/pagination";
import { notificationPageQuery } from "@/lib/dashboard-notifications";
import { readNotifications } from "@/server/services/dashboard-notifications";
import { adminActor, Workspace } from "../workspace";
import { NotificationList } from "./list";

export default async function NotificationsPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [actor, params] = await Promise.all([adminActor(), searchParams]);
  const filters = notificationPageQuery.safeParse(params).data ?? notificationPageQuery.parse({});
  // This request timestamp keeps the rendered day groups and hydration in sync.
  // eslint-disable-next-line react-hooks/purity
  const now = Date.now();
  const data = await readNotifications(actor, filters, true, now);
  return <Workspace actor={actor} title="Notifikasi">
    <div className="w-full min-w-0 max-w-5xl">
      <NotificationList now={now} filters={filters} missing={params.missing === "true"} items={data.items.map((item) => ({
        ...item, airingAt: item.airingAt?.toISOString() ?? null, createdAt: item.createdAt.toISOString(),
      }))} />
      <Pagination total={data.total} page={data.page} itemLabel="notifikasi" href={(page) => {
        const query = new URLSearchParams({ page: String(page) });
        if (filters.type) query.set("type", filters.type);
        if (filters.unread === "true") query.set("unread", "true");
        if (filters.q) query.set("q", filters.q);
        if (filters.sort) query.set("sort", filters.sort);
        if (filters.days) query.set("days", filters.days);
        return "?" + query;
      }} />
    </div>
  </Workspace>;
}
