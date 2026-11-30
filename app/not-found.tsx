import { NotFoundContent } from "@/components/NotFoundContent";
import { StorefrontShell } from "@/components/StorefrontShell";

// URLs that match no route. A missing Product (notFound() inside the shop group) uses
// app/(shop)/not-found.tsx instead, which already sits inside the storefront layout.
export default function NotFound() {
  return (
    <StorefrontShell>
      <NotFoundContent />
    </StorefrontShell>
  );
}
