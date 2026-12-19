import sharp from "sharp";
import { ProductAdminError } from "../domain/product-admin.policy";
import {
  pngSignature,
  productImageMaxPixels,
  productImageMaxSide,
} from "./prepare-product-image.constants";

export async function prepareProductImage(source: Buffer): Promise<Buffer> {
  if (!hasSupportedSignature(source)) {
    throw invalidImage();
  }

  try {
    const image = sharp(source, { limitInputPixels: productImageMaxPixels });
    const { format, pages } = await image.metadata();

    if (!["jpeg", "png", "webp"].includes(format) || (pages ?? 1) > 1) {
      throw invalidImage();
    }

    return await image
      .autoOrient()
      .resize(productImageMaxSide, productImageMaxSide, {
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: 85 })
      .toBuffer();
  } catch {
    // Never expose decoder diagnostics or persist the original upload.
    throw invalidImage();
  }
}

function hasSupportedSignature(source: Buffer): boolean {
  if (source.subarray(0, pngSignature.length).equals(pngSignature)) {
    // The PNG decoder may silently return the first frame of an APNG.
    for (let offset = pngSignature.length; offset + 12 <= source.length;) {
      const chunk = source.toString("latin1", offset + 4, offset + 8);

      if (chunk === "acTL") {
        return false;
      }

      if (chunk === "IDAT") {
        return true;
      }

      offset += 12 + source.readUInt32BE(offset);
    }

    return false;
  }

  return (
    (source[0] === 0xff && source[1] === 0xd8 && source[2] === 0xff) ||
    (source.toString("latin1", 0, 4) === "RIFF" &&
      source.toString("latin1", 8, 12) === "WEBP")
  );
}

function invalidImage(): ProductAdminError {
  return new ProductAdminError("PRODUCT_INVALID", [
    {
      path: "image",
      reason: "Expected a static JPEG, PNG or WebP up to 40 megapixels",
    },
  ]);
}
