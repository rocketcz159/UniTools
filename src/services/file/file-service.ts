import { classifyExtension, type ManagedFile } from "@/types";

let counter = 0;
const nextId = () => `file_${Date.now().toString(36)}_${(counter++).toString(36)}`;

function getExtension(nameOrPath: string): string {
  const base = nameOrPath.split(/[\\/]/).pop() ?? nameOrPath;
  const dot = base.lastIndexOf(".");
  return dot >= 0 ? base.slice(dot + 1).toLowerCase() : "";
}

function getBaseName(nameOrPath: string): string {
  return nameOrPath.split(/[\\/]/).pop() ?? nameOrPath;
}

/**
 * Pure helpers to normalise raw OS paths or browser `File` objects into the
 * app's {@link ManagedFile} model. Kept side-effect free for easy testing.
 */
export const fileService = {
  fromPath(path: string, size?: number): ManagedFile {
    const extension = getExtension(path);
    return {
      id: nextId(),
      name: getBaseName(path),
      path,
      extension,
      kind: classifyExtension(extension),
      size,
      addedAt: Date.now(),
    };
  },

  fromFile(file: File): ManagedFile {
    const extension = getExtension(file.name);
    return {
      id: nextId(),
      name: file.name,
      // Browsers do not expose real paths; use the name as a synthetic path.
      path: file.name,
      extension,
      kind: classifyExtension(extension),
      size: file.size,
      mimeType: file.type || undefined,
      addedAt: Date.now(),
    };
  },

  formatSize(bytes?: number): string {
    if (bytes == null) return "—";
    const units = ["B", "KB", "MB", "GB", "TB"];
    let value = bytes;
    let unit = 0;
    while (value >= 1024 && unit < units.length - 1) {
      value /= 1024;
      unit++;
    }
    return `${value.toFixed(value < 10 && unit > 0 ? 1 : 0)} ${units[unit]}`;
  },
};
