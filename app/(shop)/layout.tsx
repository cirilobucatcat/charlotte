import { StorefrontShell } from "@/components/StorefrontShell";

export default function ShopLayout({ children }: LayoutProps<"/">) {
  return <StorefrontShell>{children}</StorefrontShell>;
}
