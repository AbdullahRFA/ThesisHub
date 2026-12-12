import "server-only";

import { createConnection } from "node:net";

export type ScanResult = { clean: true } | { clean: false; reason: string };

/** ClamAV's clamd INSTREAM protocol. An unavailable or unconfigured scanner is a failure. */
export async function scanWithClamAV(bytes: Uint8Array): Promise<ScanResult> {
  const host = process.env.CLAMAV_HOST;
  const port = Number(process.env.CLAMAV_PORT ?? "3310");
  if (!host || !Number.isInteger(port) || port < 1 || port > 65535) throw new Error("ClamAV is not configured.");

  return new Promise((resolve, reject) => {
    const socket = createConnection({ host, port });
    const chunks: Buffer[] = [];
    let settled = false;
    const finish = (error?: Error, response?: string) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      if (error) reject(error);
      else if (response?.endsWith(" OK")) resolve({ clean: true });
      else if (response?.includes(" FOUND")) resolve({ clean: false, reason: "Malware detected by ClamAV." });
      else reject(new Error(`ClamAV returned an unexpected result: ${response ?? "no response"}`));
    };
    socket.setTimeout(30_000, () => finish(new Error("ClamAV scan timed out.")));
    socket.on("error", (error) => finish(error));
    socket.on("data", (chunk: Buffer) => {
      chunks.push(chunk);
      const response = Buffer.concat(chunks).toString("utf8");
      if (response.includes("\n")) finish(undefined, response.trim());
    });
    socket.on("connect", () => {
      socket.write("zINSTREAM\0");
      const frameLimit = 64 * 1024;
      for (let offset = 0; offset < bytes.length; offset += frameLimit) {
        const part = Buffer.from(bytes.subarray(offset, Math.min(offset + frameLimit, bytes.length)));
        const frame = Buffer.allocUnsafe(4);
        frame.writeUInt32BE(part.length);
        socket.write(frame);
        socket.write(part);
      }
      socket.write(Buffer.alloc(4));
    });
  });
}
