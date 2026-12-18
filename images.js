import sharp from "sharp";

export async function processImage(image, check) {
  check(
    typeof image === "string" &&
      /^data:image\/(jpeg|png|webp);base64,/.test(image),
    "Use a JPEG, PNG or WebP image",
  );
  const bytes = Buffer.from(image.slice(image.indexOf(",") + 1), "base64");
  check(bytes.length <= 5 * 1024 * 1024, "Images must be 5 MB or smaller");
  const hex = bytes.subarray(0, 12).toString("hex");
  check(
    hex.startsWith("ffd8ff") ||
      hex.startsWith("89504e470d0a1a0a") ||
      /^52494646.{8}57454250/.test(hex),
    "Invalid image format",
  );
  try {
    return await sharp(bytes, { limitInputPixels: 40000000, failOn: "warning" })
      .rotate()
      .resize(1600, 1600, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 88 })
      .toBuffer();
  } catch {
    check(
      false,
      "Could not decode image. Choose a valid image under 40 megapixels.",
    );
  }
}
