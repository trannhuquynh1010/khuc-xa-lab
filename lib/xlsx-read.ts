/**
 * A small .xlsx/.xlsm reader that runs in the teacher's browser, so the
 * whole-school file is never uploaded: only the chosen classes are sent.
 */
export type Sheet = { name: string; rows: string[][] };

async function inflate(data: Uint8Array<ArrayBuffer>) {
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function openZip(buffer: ArrayBuffer) {
  const view = new DataView(buffer);
  let end = buffer.byteLength - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end -= 1;
  if (end < 0) throw new Error("not-xlsx");
  const entries = new Map<string, { method: number; size: number; offset: number }>();
  let at = view.getUint32(end + 16, true);
  for (let i = view.getUint16(end + 10, true); i > 0; i -= 1) {
    const nameLength = view.getUint16(at + 28, true);
    const name = new TextDecoder().decode(new Uint8Array(buffer, at + 46, nameLength));
    entries.set(name, { method: view.getUint16(at + 10, true), size: view.getUint32(at + 20, true), offset: view.getUint32(at + 42, true) });
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
  return async (name: string) => {
    const entry = entries.get(name);
    if (!entry) return null;
    const start = entry.offset + 30 + view.getUint16(entry.offset + 26, true) + view.getUint16(entry.offset + 28, true);
    const data = new Uint8Array(buffer, start, entry.size);
    return new TextDecoder().decode(entry.method === 0 ? data : await inflate(data));
  };
}

function decode(text: string) {
  return text.replace(/&(?:#x([\da-f]+)|#(\d+)|(amp|lt|gt|quot|apos));/gi, (_, hex, dec, name) =>
    hex ? String.fromCodePoint(parseInt(hex, 16)) : dec ? String.fromCodePoint(Number(dec)) : ({ amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" } as Record<string, string>)[String(name).toLowerCase()]);
}
const attr = (tag: string, name: string) => decode(new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(tag)?.[1] ?? "");
/** Joins the runs of a rich-text cell, skipping phonetic hints. */
function textOf(xml: string) {
  return [...xml.replace(/<(?:\w+:)?rPh[\s\S]*?<\/(?:\w+:)?rPh>/g, "").matchAll(/<(?:\w+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?t>/g)].map((m) => decode(m[1])).join("");
}
function columnIndex(reference: string) {
  let index = 0;
  for (const letter of /^[A-Z]+/.exec(reference)?.[0] ?? "A") index = index * 26 + letter.charCodeAt(0) - 64;
  return index - 1;
}

function parseSheet(xml: string, shared: string[]) {
  const rows: string[][] = [];
  for (const row of xml.matchAll(/<(?:\w+:)?row(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?row>/g)) {
    const cells: string[] = [];
    let next = 0;
    for (const cell of row[1].matchAll(/<(?:\w+:)?c(\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g)) {
      const tag = cell[1] ?? "";
      const reference = attr(tag, "r");
      const column = reference ? columnIndex(reference) : next;
      next = column + 1;
      const body = cell[2] ?? "";
      const type = attr(tag, "t");
      const raw = decode(/<(?:\w+:)?v(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?v>/.exec(body)?.[1] ?? "");
      let value = type === "s" ? shared[Number(raw)] ?? "" : type === "inlineStr" ? textOf(body) : raw;
      // Long codes typed as numbers may be stored as 2.3012345E7.
      if (!type && /e/i.test(value) && Number.isSafeInteger(Number(value))) value = String(Number(value));
      cells[column] = value.trim();
    }
    rows.push(Array.from(cells, (value) => value ?? ""));
  }
  return rows;
}

export async function readXlsx(buffer: ArrayBuffer): Promise<Sheet[]> {
  const file = await openZip(buffer);
  const workbook = await file("xl/workbook.xml");
  const relations = await file("xl/_rels/workbook.xml.rels");
  if (!workbook || !relations) throw new Error("not-xlsx");
  const targets = new Map([...relations.matchAll(/<(?:\w+:)?Relationship\s[^>]*>/g)].map(([tag]) => [attr(tag, "Id"), attr(tag, "Target")]));
  const sharedXml = await file("xl/sharedStrings.xml") ?? "";
  const shared = [...sharedXml.matchAll(/<(?:\w+:)?si(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?si>/g)].map((m) => textOf(m[1]));
  const sheets: Sheet[] = [];
  for (const [tag] of workbook.matchAll(/<(?:\w+:)?sheet\s[^>]*>/g)) {
    const target = targets.get(attr(tag, "r:id")) ?? "";
    const xml = await file(target.startsWith("/") ? target.slice(1) : `xl/${target}`);
    if (xml) sheets.push({ name: attr(tag, "name"), rows: parseSheet(xml, shared) });
  }
  return sheets;
}

/** CSV, or cells pasted straight from Excel (tab-separated). */
export function readDelimited(text: string): Sheet[] {
  const clean = text.replace(/^\uFEFF/, "");
  // Judge by several lines: the first is often a title without any separator.
  const sample = clean.split(/\r?\n/, 20).join("\n");
  const delimiter = ["\t", ";", ","].reduce((best, char) => (sample.split(char).length > sample.split(best).length ? char : best));
  const rows: string[][] = [];
  let row: string[] = [], value = "", quoted = false;
  for (let i = 0; i < clean.length; i += 1) {
    const char = clean[i];
    if (quoted) {
      if (char === '"' && clean[i + 1] === '"') { value += '"'; i += 1; }
      else if (char === '"') quoted = false;
      else value += char;
    } else if (char === '"' && !value) quoted = true;
    else if (char === delimiter) { row.push(value.trim()); value = ""; }
    else if (char === "\n") { row.push(value.trim()); rows.push(row); row = []; value = ""; }
    else if (char !== "\r") value += char;
  }
  if (value || row.length) { row.push(value.trim()); rows.push(row); }
  return [{ name: "", rows }];
}
