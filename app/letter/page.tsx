import type { Metadata } from "next";
import FeatureRoute from "@/components/FeatureRoute";
import LetterScreen from "@/components/screens/LetterScreen";
import { COPY } from "@/lib/copy";
import { pageTitle } from "@/lib/identity";

export const metadata: Metadata = { title: pageTitle(COPY.letter.title) };

/** The one place to write to the hosts (it replaced "for later", the time capsule and the live room's letter). */
export default function LetterPage() {
  return (
    <FeatureRoute liveCard={false} module="later" title={COPY.letter.title} framed={false}>
      <LetterScreen />
    </FeatureRoute>
  );
}
