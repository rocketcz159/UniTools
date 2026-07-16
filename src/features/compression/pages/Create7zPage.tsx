import { ArchiveBuilder } from "../components/ArchiveBuilder";

/** Create a high-ratio 7Z (LZMA2) archive via the native engine. */
export default function Create7zPage() {
  return (
    <ArchiveBuilder
      toolId="compress.7z"
      defaultFormat="7z"
      formats={[{ value: "7z", label: "7Z", extension: "7z" }]}
    />
  );
}
