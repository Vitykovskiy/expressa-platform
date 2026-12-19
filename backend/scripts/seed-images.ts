import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { imageSeedFiles } from "./seed-images.constants";

export function readSeedImages() {
  return Promise.all(
    imageSeedFiles.map((name) => readFile(join("seed-data", "coffee", name))),
  );
}
