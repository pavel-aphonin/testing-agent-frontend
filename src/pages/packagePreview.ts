// Read only manifest metadata, locally. Submission and validation remain separate.
export async function packagePreview(file: File) {
  if (file.size > 20 * 1024 * 1024) throw Error("Archive exceeds 20 MB");
  const { unzipSync, strFromU8 } = await import("fflate");
  let count = 0;
  const manifests = unzipSync(new Uint8Array(await file.arrayBuffer()), {
    filter(entry) {
      if (!/^(?:[^/\\]+\/)?manifest\.json$/.test(entry.name)) return false;
      if (++count > 1 || entry.originalSize > 256 * 1024 || entry.size > 256 * 1024)
        throw Error("Invalid manifest");
      return true;
    },
  });
  const data = Object.values(manifests)[0];
  if (!data) throw Error("Missing manifest");
  const { version, category = "utility" } = JSON.parse(strFromU8(data));
  if (typeof version !== "string" || !/^\d+\.\d+\.\d+$/.test(version) ||
      typeof category !== "string" || !category.trim()) throw Error("Invalid manifest");
  return { version, category };
}
