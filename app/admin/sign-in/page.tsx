import { redirect } from "next/navigation";
import { AdminHeader } from "@/components/AdminHeader";
import { Eyebrow } from "@/components/Eyebrow";
import { SignInForm } from "@/components/SignInForm";
import { getAdmin } from "@/lib/admin";
import { INVENTORY_PATH } from "@/lib/admin-paths";

export default async function SignInPage({ searchParams }: PageProps<"/admin/sign-in">) {
  if (await getAdmin()) redirect(INVENTORY_PATH);
  const { error } = await searchParams;

  return (
    <>
      <AdminHeader />
      <main id="main" className="shell py-12 md:py-[72px]">
        <section className="flex flex-col gap-7">
          <Eyebrow line>Admins only</Eyebrow>
          <h1 className="font-serif text-[clamp(48px,5.6vw,80px)] leading-[0.95] font-normal tracking-[-0.02em]">
            Sign <em className="text-rose">in</em>
          </h1>
          <p className="max-w-[520px] text-lg leading-[1.7] font-light text-muted">
            Enter your email address and we will send you a link to sign in. There is no password.
          </p>
          {error === "link" && (
            <p role="alert" className="max-w-[520px] text-[15px] font-normal text-rose">
              That sign-in link has expired or was already used. Send yourself a new one.
            </p>
          )}
          <SignInForm />
        </section>
      </main>
    </>
  );
}
