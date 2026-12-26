import type { ReactNode } from "react";
import { Eyebrow } from "./Eyebrow";

/** One of the short pages behind the footer's Care links: a headline, then headed paragraphs. */
export function CarePage({
  title,
  lead,
  sections,
}: {
  title: ReactNode;
  lead: string;
  sections: { heading: string; body: ReactNode }[];
}) {
  return (
    <div className="shell py-[72px] md:py-[120px]">
      <div className="flex max-w-[720px] flex-col gap-12">
        <div className="flex flex-col gap-5">
          <Eyebrow line>Care</Eyebrow>
          <h1 className="font-serif text-[clamp(48px,5.6vw,80px)] leading-[0.95] font-normal tracking-[-0.02em]">
            {title}
          </h1>
          <p className="text-lg leading-[1.7] font-light text-muted">{lead}</p>
        </div>
        <div className="flex flex-col border-b border-line">
          {sections.map((section) => (
            <section key={section.heading} className="flex flex-col gap-3 border-t border-line py-8">
              <h2 className="font-serif text-[28px] leading-[1.05] font-normal">{section.heading}</h2>
              <p className="text-base leading-[1.7] font-light text-muted">{section.body}</p>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
