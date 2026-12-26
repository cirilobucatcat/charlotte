import type { Metadata } from "next";
import { CarePage } from "@/components/CarePage";

export const metadata: Metadata = { title: "Allergens" };

export default function AllergensPage() {
  return (
    <CarePage
      title={
        <>
          About <em className="text-rose">allergens</em>
        </>
      }
      lead="Charlotte is a concept shop. Nothing here is baked, and none of it is allergy advice."
      sections={[
        {
          heading: "Ingredient lists",
          body: "The lists on each cake’s page are imagined, to show where a real kitchen’s would go. They are not complete and have not been checked.",
        },
        {
          heading: "Eggless and other labels",
          body: "Names such as Eggless describe the idea of a cake. They promise nothing about what a real one would contain.",
        },
        {
          heading: "Choosing a real cake",
          body: "Ask the baker who makes it, tell them about every allergy, and rely on what they tell you.",
        },
      ]}
    />
  );
}
