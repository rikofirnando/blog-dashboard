import { Pagination } from "@/components/ui/pagination";
import { notificationQuery } from "@/lib/dashboard-notifications";
import { readNotifications } from "@/server/services/dashboard-notifications";
import { adminActor, Workspace } from "../workspace";
import { NotificationList } from "./list";

export default async function NotificationsPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [actor, params] = await Promise.all([adminActor(), searchParams]);
  const filters = notificationQuery.omit({ before: true }).safeParse(params).data ?? notificationQuery.parse({});
  const data = await readNotifications(actor, filters, true);
  // This request timestamp keeps the rendered day groups and hydration in sync.
  // eslint-disable-next-line react-hooks/purity
  const now = Date.now();
  return <Workspace actor={actor} title="Notifikasi">
    <NotificationList now={now} filters={filters} missing={params.missing === "true"} items={data.items.map((item) => ({
      ...item, airingAt: item.airingAt?.toISOString() ?? null, createdAt: item.createdAt.toISOString(),
    }))} />
    <Pagination total={data.total} page={data.page} itemLabel="notifikasi" href={(page) => {
      const query = new URLSearchParams({ page: String(page) });
      if (filters.type) query.set("type", filters.type);
      if (filters.unread === "true") query.set("unread", "true");
      if (filters.q) query.set("q", filters.q);
      return "?" + query;
    }} />
  </Workspace>;
}
