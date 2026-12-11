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
  return <Workspace actor={actor} title="Notifikasi">
    <NotificationList filters={filters} missing={params.missing === "true"} items={data.items.map((item) => ({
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
