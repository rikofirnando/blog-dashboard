import { adminActor, Workspace } from "../workspace";
import { NotificationList } from "./list";

export default async function NotificationsPage() {
  const actor = await adminActor();
  return <Workspace actor={actor} title="Notifikasi"><NotificationList /></Workspace>;
}
