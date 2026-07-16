import { ArchiveBuilder } from "../components/ArchiveBuilder";

/** Create TAR, TAR.GZ or single-file GZIP archives via the native engine. */
export default function CreateTarPage() {
  return (
    <ArchiveBuilder
      toolId="compress.tar"
      defaultFormat="targz"
      formats={[
        { value: "targz", label: "TAR.GZ", extension: "tar.gz" },
        { value: "tar", label: "TAR", extension: "tar" },
        { value: "gz", label: "GZIP", extension: "gz" },
      ]}
    />
  );
}
