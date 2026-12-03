/**
 * @agenix/storage — S3-compatible object storage (AWS SDK S3) + Nodemailer email providers.
 * No reinvented storage / email. File upload validation. Injectable.
 */

import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  HeadBucketCommand,
  type S3ClientConfig,
} from "@aws-sdk/client-s3";
import { createTransport, type Transporter, type SendMailOptions } from "nodemailer";

// ---- S3-compatible storage ----

export interface Storage {
  put(key: string, body: Uint8Array | string, contentType?: string): Promise<void>;
  get(key: string): Promise<Uint8Array | null>;
  delete(key: string): Promise<void>;
  healthCheck(): Promise<boolean>;
}

export class S3Storage implements Storage {
  readonly #client: S3Client;
  readonly #bucket: string;
  constructor(config: {
    bucket: string;
    region?: string;
    endpoint?: string;
    accessKeyId?: string;
    secretAccessKey?: string;
    forcePathStyle?: boolean;
    clientConfig?: S3ClientConfig;
  }) {
    this.#bucket = config.bucket;
    this.#client = new S3Client({
      region: config.region ?? process.env["AWS_REGION"] ?? "us-east-1",
      ...(config.endpoint ? { endpoint: config.endpoint } : {}),
      forcePathStyle: config.forcePathStyle ?? Boolean(config.endpoint),
      credentials: {
        accessKeyId: config.accessKeyId ?? process.env["AWS_ACCESS_KEY_ID"] ?? "",
        secretAccessKey: config.secretAccessKey ?? process.env["AWS_SECRET_ACCESS_KEY"] ?? "",
      },
      ...(config.clientConfig ?? {}),
    });
  }
  async put(key: string, body: Uint8Array | string, contentType?: string): Promise<void> {
    await this.#client.send(
      new PutObjectCommand({
        Bucket: this.#bucket,
        Key: key,
        Body: body,
        ...(contentType ? { ContentType: contentType } : {}),
      }),
    );
  }
  async get(key: string): Promise<Uint8Array | null> {
    try {
      const res = await this.#client.send(new GetObjectCommand({ Bucket: this.#bucket, Key: key }));
      const bytes = await res.Body?.transformToByteArray();
      return bytes ?? null;
    } catch {
      return null;
    }
  }
  async delete(key: string): Promise<void> {
    await this.#client.send(new DeleteObjectCommand({ Bucket: this.#bucket, Key: key }));
  }
  async healthCheck(): Promise<boolean> {
    try {
      await this.#client.send(new HeadBucketCommand({ Bucket: this.#bucket }));
      return true;
    } catch {
      return false;
    }
  }
  get client(): S3Client {
    return this.#client;
  }
}

// ---- File upload validation ----

export interface UploadValidation {
  readonly maxBytes?: number;
  readonly allowedMimeTypes?: readonly string[];
  readonly allowedExtensions?: readonly string[];
}

export class UploadValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UploadValidationError";
  }
}

export function validateUpload(
  file: { name: string; size: number; type?: string },
  rules: UploadValidation = {},
): void {
  const maxBytes = rules.maxBytes ?? 10 * 1024 * 1024;
  if (file.size > maxBytes)
    throw new UploadValidationError(`File too large: ${file.size} > ${maxBytes}`);
  if (rules.allowedMimeTypes && file.type && !rules.allowedMimeTypes.includes(file.type))
    throw new UploadValidationError(`MIME not allowed: ${file.type}`);
  if (rules.allowedExtensions) {
    const ext = file.name.includes(".")
      ? file.name.slice(file.name.lastIndexOf(".")).toLowerCase()
      : "";
    if (!rules.allowedExtensions.map((e) => e.toLowerCase()).includes(ext))
      throw new UploadValidationError(`Extension not allowed: ${ext}`);
  }
}

// ---- Email providers (Nodemailer) ----

export interface EmailProvider {
  send(message: SendMailOptions): Promise<void>;
}
export class NodemailerProvider implements EmailProvider {
  readonly #transport: Transporter;
  constructor(
    config:
      | (SendMailOptions & {
          host?: string;
          port?: number;
          secure?: boolean;
          auth?: { user: string; pass: string };
        })
      | string = {},
  ) {
    this.#transport =
      typeof config === "string" ? createTransport(config) : createTransport(config);
  }
  async send(message: SendMailOptions): Promise<void> {
    await this.#transport.sendMail(message);
  }
}
/** Email job payload for @agenix/queue. */
export interface EmailJob {
  readonly to: string;
  readonly subject: string;
  readonly text?: string;
  readonly html?: string;
  readonly from?: string;
}
export async function sendEmailJob(provider: EmailProvider, job: EmailJob): Promise<void> {
  await provider.send({
    to: job.to,
    subject: job.subject,
    ...(job.text ? { text: job.text } : {}),
    ...(job.html ? { html: job.html } : {}),
    ...(job.from ? { from: job.from } : {}),
  });
}

export { S3Client };
