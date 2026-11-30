import { redirect } from "next/navigation";
import { INVENTORY_PATH } from "@/lib/admin-paths";

export default function AdminIndex() {
  redirect(INVENTORY_PATH);
}
