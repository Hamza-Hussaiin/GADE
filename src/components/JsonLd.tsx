import { jsonLdScriptValue } from "@/lib/seo";

/** Render one structured-data block with script-safe JSON. */
export default function JsonLd({ data }: { data: unknown }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: jsonLdScriptValue(data) }}
    />
  );
}
