import { ArchiveBuilder } from "../components/ArchiveBuilder";

/** Create a ZIP archive from staged files/folders via the native engine. */
export default function CreateZipPage() {
  return (
    <ArchiveBuilder
      toolId="compress.zip"
      defaultFormat="zip"
      formats={[{ value: "zip", label: "ZIP", extension: "zip" }]}
    />
  );
}
