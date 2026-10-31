import { getObjectStream, uploadFileToS3 } from "../amazonS3";
import { mkdir, readFile, writeFile } from "fs/promises";

import CONFIG from "../../config";
import path from "path";

/**
 * Object storage for snapshots, screenshots and images (never MongoDB).
 * AWS S3 when HOST_AWS_* is set; a local folder otherwise (local dev only).
 */
export const isS3Configured = (): boolean =>
  Boolean(CONFIG.HOST_AWS_S3_BUCKET_NAME && CONFIG.HOST_AWS_ACCESS_KEY && CONFIG.HOST_AWS_SECRET_KEY);

const LOCAL_DIR = path.resolve(process.env.LOCAL_OBJECT_DIR ?? ".data/objects");

export const putObject = async (key: string, body: Buffer | string, contentType: string): Promise<string> => {
  const buffer = typeof body === "string" ? Buffer.from(body) : body;
  if (isS3Configured()) return uploadFileToS3(key, buffer, contentType);
  if (CONFIG.IS_PROD) throw new Error("Object storage (S3) is not configured");
  const filePath = path.join(LOCAL_DIR, key);
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, buffer);
  return `file://${filePath}`;
};

export const getObject = async (key: string): Promise<Buffer> => {
  if (isS3Configured()) {
    const { body } = await getObjectStream(key);
    const chunks: Buffer[] = [];
    for await (const chunk of body) chunks.push(Buffer.from(chunk));
    return Buffer.concat(chunks);
  }
  return readFile(path.join(LOCAL_DIR, key));
};

export const putJson = (key: string, value: unknown) =>
  putObject(key, JSON.stringify(value, null, 2), "application/json");

export const getJson = async <T>(key: string): Promise<T> =>
  JSON.parse((await getObject(key)).toString("utf8")) as T;
