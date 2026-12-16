import { getS3Storage, isS3Configured as hasS3Config, readS3EnvConfig } from "@yasserzakywafaa/server-core";
import { mkdir, readFile, writeFile } from "fs/promises";

import CONFIG from "../../config";
import path from "path";

/**
 * Object storage for snapshots, screenshots and images (never MongoDB).
 * AWS S3 (server-core) when HOST_AWS_* is set; a local folder otherwise (local dev only).
 * Keys are relative to the env prefix (HOST_AWS_S3_KEY_PREFIX_DEV/_PROD).
 */
export const isS3Configured = (): boolean => hasS3Config(readS3EnvConfig());

const LOCAL_DIR = path.resolve(process.env.LOCAL_OBJECT_DIR ?? ".data/objects");

export const putObject = async (key: string, body: Buffer | string, contentType: string): Promise<string> => {
  const buffer = typeof body === "string" ? Buffer.from(body) : body;
  if (isS3Configured()) return (await getS3Storage().upload({ key, body: buffer, contentType })).url;
  if (CONFIG.IS_PROD) throw new Error("Object storage (S3) is not configured");
  const filePath = path.join(LOCAL_DIR, key);
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, buffer);
  return `file://${filePath}`;
};

export const getObject = async (key: string): Promise<Buffer> => {
  if (isS3Configured()) return (await getS3Storage().getObjectBuffer(key)).body;
  return readFile(path.join(LOCAL_DIR, key));
};

export const putJson = (key: string, value: unknown) =>
  putObject(key, JSON.stringify(value, null, 2), "application/json");

export const getJson = async <T>(key: string): Promise<T> =>
  JSON.parse((await getObject(key)).toString("utf8")) as T;
