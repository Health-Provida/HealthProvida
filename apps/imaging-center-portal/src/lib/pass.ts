export async function readPass(file: File, center: number) {
  const { default: decode } = await import("jsqr");
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1400 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas"),
    ctx = canvas.getContext("2d")!;
  canvas.width = bitmap.width * scale;
  canvas.height = bitmap.height * scale;
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const result = decode(
    ctx.getImageData(0, 0, canvas.width, canvas.height).data,
    canvas.width,
    canvas.height,
  );
  const match = /^HP:(\d+):([A-Z0-9]{6})$/.exec(result?.data ?? "");
  if (!match || Number(match[1]) !== center)
    throw new Error("Use a valid pass for this imaging center.");
  return match[2];
}
