const maxDownload = 8 * 1024 * 1024;
const maxExpanded = 16 * 1024 * 1024;
const fallback =
  "Check that the provider allows direct downloads, or download the file and use Choose a file.";
const textExtension = /\.(?:txt|tab|cho|crd|chordpro|chopro|pro|chords)$/i;
const scoreExtension = /\.(?:gp[x345]?|musicxml|xml|mxl)$/i;
const localSuffix =
  /\.(?:localhost|local|localdomain|internal|lan|home|corp|test|invalid|example|onion|arpa)$/i;

export function scoreLinkURL(value: string) {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    throw Error("Enter a direct HTTPS link to a score file.");
  }
  const host = url.hostname.replace(/\.$/, "");
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.port ||
    !/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z][a-z0-9-]+$/i.test(host) ||
    localSuffix.test(host)
  )
    throw Error(
      "Use a public HTTPS score link without credentials or a custom port.",
    );
  let name: string;
  try {
    name = decodeURIComponent(url.pathname.split("/").pop() ?? "");
  } catch {
    throw Error("Enter a valid score filename in the link.");
  }
  if (
    /[\/\\\x00-\x1f\x7f]/.test(name) ||
    (!scoreExtension.test(name) && !textExtension.test(name))
  )
    throw Error(
      "Use a direct link ending in a Guitar Pro, MusicXML, text or ChordPro file extension.",
    );
  url.hash = "";
  return { url, name };
}

async function readBytes(stream: ReadableStream<Uint8Array>, limit: number) {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > limit) {
        void reader.cancel().catch(() => {});
        throw Error("This score exceeds the size limit for link imports.");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  return new Uint8Array(await new Blob(chunks).arrayBuffer());
}

function xmlScore(bytes: Uint8Array) {
  const source = new TextDecoder().decode(bytes).trimStart();
  const preamble =
    /^(?:\s+|<\?[\s\S]*?\?>|<!--[\s\S]*?-->|<!DOCTYPE\s+score-(?:partwise|timewise)[^<>\[]*>)*\s*/i;
  return /^<score-(?:partwise|timewise)(?:\s|>)/.test(
    source.replace(preamble, ""),
  );
}

async function checkArchive(bytes: Uint8Array, musicXML: boolean) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 0;
  let remaining = maxExpanded;
  let entries = 0;
  let containsScore = false;
  while (
    offset + 30 <= bytes.length &&
    view.getUint32(offset, true) === 0x04034b50
  ) {
    const flags = view.getUint16(offset + 6, true);
    const method = view.getUint16(offset + 8, true);
    const size = view.getUint32(offset + 18, true);
    const expandedSize = view.getUint32(offset + 22, true);
    const nameSize = view.getUint16(offset + 26, true);
    const extraSize = view.getUint16(offset + 28, true);
    const start = offset + 30 + nameSize + extraSize;
    const end = start + size;
    if (++entries > 128 || expandedSize > remaining)
      throw Error("This score exceeds the size limit for link imports.");
    if (
      flags & 9 ||
      nameSize > 0x7fff ||
      extraSize > 0x7fff ||
      end > bytes.length ||
      (method !== 0 && method !== 8)
    )
      throw Error(
        "This compressed score needs to be downloaded and opened with Choose a file.",
      );
    const name = new TextDecoder().decode(
      bytes.subarray(offset + 30, offset + 30 + nameSize),
    );
    const data = bytes.subarray(start, end);
    const expanded =
      method === 0
        ? data
        : await readBytes(
            new Blob([data])
              .stream()
              .pipeThrough(new DecompressionStream("deflate-raw")),
            expandedSize,
          );
    if (expanded.length !== expandedSize)
      throw Error("The compressed score has an invalid file size.");
    remaining -= expandedSize;
    if (
      musicXML
        ? /\.(?:musicxml|xml)$/i.test(name) && xmlScore(expanded)
        : /(?:^|\/)score\.gpif$/i.test(name)
    )
      containsScore = true;
    offset = end;
  }
  if (!containsScore)
    throw Error("The compressed file does not contain a supported score.");
}

export async function fetchScoreFile(value: string, signal?: AbortSignal) {
  const { url, name } = scoreLinkURL(value);
  const timeout = AbortSignal.timeout(12000);
  let response: Response;
  let bytes: Uint8Array;
  try {
    response = await fetch(url, {
      credentials: "omit",
      referrerPolicy: "no-referrer",
      redirect: "error",
      mode: "cors",
      cache: "no-store",
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
    if (!response.ok || !response.body) throw Error();
    if (Number(response.headers.get("Content-Length")) > maxDownload) {
      void response.body.cancel().catch(() => {});
      throw Error("This score exceeds the size limit for link imports.");
    }
    bytes = await readBytes(response.body, maxDownload);
  } catch (error) {
    if (error instanceof Error && error.message.includes("size limit"))
      throw error;
    throw Error(
      timeout.aborted
        ? `The score download timed out. ${fallback}`
        : `Could not download that score. ${fallback}`,
    );
  }
  const type = response.headers.get("Content-Type") || "";
  if (/^(?:text\/html|application\/xhtml\+xml)\b/i.test(type))
    throw Error(
      "The link opened a webpage. Copy the direct download link or use Choose a file.",
    );
  if (textExtension.test(name)) {
    let source: string;
    try {
      source = new TextDecoder("utf-8", { fatal: true }).decode(bytes).trim();
    } catch {
      throw Error("Use a UTF-8 text or ChordPro file.");
    }
    if (
      !source ||
      source.length > 100000 ||
      /[\x00-\x08\x0b\x0c\x0e-\x1f]|^\s*<(?:!|\?|\/?[a-z])/i.test(source)
    )
      throw Error(
        "Use a plain text or ChordPro chart under 100,000 characters.",
      );
    return new File([bytes], name, { type: "text/plain" });
  }
  if (/\.(?:xml|musicxml)$/i.test(name)) {
    if (!xmlScore(bytes))
      throw Error("The link did not return a MusicXML score.");
  } else if (/\.(?:mxl|gp)$/i.test(name)) {
    await checkArchive(bytes, /\.mxl$/i.test(name));
  } else {
    const header = new TextDecoder().decode(bytes.subarray(0, 24));
    if (/\.gpx$/i.test(name)) {
      if (!/^BCF[ZS]/.test(header))
        throw Error("The link did not return a Guitar Pro score.");
      if (
        header.startsWith("BCFZ") &&
        (bytes.length < 8 ||
          new DataView(bytes.buffer).getUint32(4, true) > maxExpanded)
      )
        throw Error("This score exceeds the size limit for link imports.");
    } else if (bytes.length < 31 || !/^.FICHIER GUITAR PRO /s.test(header)) {
      throw Error("The link did not return a Guitar Pro score.");
    }
  }
  return new File([bytes], name, { type: "application/octet-stream" });
}
