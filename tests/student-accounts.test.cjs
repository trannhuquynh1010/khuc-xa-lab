/* eslint-disable @typescript-eslint/no-require-imports -- Compile the TypeScript modules directly. */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

const loaded = new Map();
function load(name) {
  const file = path.resolve(__dirname, "../lib", `${name}.ts`);
  if (loaded.has(file)) return loaded.get(file).exports;
  const compiled = { exports: {} };
  loaded.set(file, compiled);
  const code = ts.transpileModule(fs.readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  new Function("module", "exports", "require", code)(compiled, compiled.exports, (id) => (id.startsWith("./") ? load(id.slice(2)) : require(id)));
  return compiled.exports;
}
const { parseRoster } = load("roster-parse");
const { readDelimited } = load("xlsx-read");
const { normalizeClassName, isWeakPin } = load("student-types");
const { createStudentToken, readStudentToken } = load("student-token");

test("class names are written one way", () => {
  for (const value of ["9H4", "9h04", " 9 H 04 "]) assert.equal(normalizeClassName(value), "9H04");
  for (const value of ["", "9H", "Lớp", "12A1", "9H00"]) assert.equal(normalizeClassName(value), null);
});

test("a title above the header and split name columns are understood", () => {
  const sheet = readDelimited("DANH SÁCH\n\nSTT\tMã HS\tHọ và tên đệm\tTên\tLớp\n1\t230001\tNguyễn Văn\tAn\t9H4\n2\t230002\tTrần Thị\tBình\t9H4\n");
  const { students, skipped, renumbered } = parseRoster(sheet);
  assert.deepEqual(students[0], { code: "230001", name: "Nguyễn Văn An", className: "9H04", studentNumber: 1 });
  assert.equal(students.length, 2);
  assert.deepEqual([skipped, renumbered], [[], []]);
});

test("a running number for the whole school is replaced by the order within each class", () => {
  const lines = ["STT,Mã số học sinh,Họ và tên,Lớp"];
  for (let i = 1; i <= 90; i += 1) lines.push(`${i},M${1000 + i},Học sinh ${i},${i <= 45 ? "9H04" : "9H05"}`);
  const { students, renumbered } = parseRoster(readDelimited(lines.join("\n")));
  assert.deepEqual(renumbered, ["9H05"]);
  assert.equal(students.find((s) => s.code === "M1046").studentNumber, 1);
});

test("one sheet per class works without a class column", () => {
  const rows = (code) => [["STT", "Mã HS", "Họ tên"], ["1", code, "Lê Thị Chi"]];
  const { students } = parseRoster([{ name: "Lớp 8H1", rows: rows("A1") }, { name: "6H02", rows: rows("A2") }]);
  assert.deepEqual(students.map((s) => s.className), ["8H01", "6H02"]);
});

test("unusable and repeated rows are reported, not silently dropped", () => {
  const { students, skipped } = parseRoster(readDelimited("Mã HS;Họ tên;Lớp;STT\nA1;An;9H04;1\nA1;Bình;9H04;2\n;Chi;9H04;3\nA4;Dũng;?;4"));
  assert.equal(students.length, 1);
  assert.deepEqual(skipped.map((s) => s.reason), ["trùng mã số", "thiếu hoặc sai mã số", "không đọc được lớp"]);
});

test("a token is valid only unmodified, with the same secret, and for a limited time", () => {
  const now = Date.now();
  const token = createStudentToken({ schoolYear: "26-27", code: "A1", pinVersion: 3 }, "secret", now);
  assert.deepEqual(readStudentToken(token, "secret", now), { schoolYear: "26-27", code: "A1", pinVersion: 3 });
  const [body, signature] = token.split(".");
  const forged = Buffer.from(Buffer.from(body, "base64url").toString().replace("A1", "A2")).toString("base64url");
  assert.equal(readStudentToken(`${forged}.${signature}`, "secret", now), null);
  assert.equal(readStudentToken(token, "other", now), null);
  assert.equal(readStudentToken(token, "", now), null);
  assert.equal(readStudentToken(token, "secret", now + 61 * 24 * 3600 * 1000), null);
});

test("easy PINs are refused", () => {
  for (const pin of ["111111", "123456", "654321"]) assert.ok(isWeakPin(pin));
  assert.ok(isWeakPin("230001", "HS230001"));
  assert.ok(!isWeakPin("482913", "HS230001"));
});

test("taught classes keep the school's spelling", () => {
  assert.equal(normalizeClassName("6A06"), "6A6");
  assert.equal(normalizeClassName("6a10"), "6A10");
  assert.equal(normalizeClassName("8A 1"), "8A1");
  assert.equal(normalizeClassName("9H4"), "9H04");
  assert.equal(normalizeClassName("7A3"), "7A03");
});

test("the later of two STT columns and an internal student code are used", () => {
  const { students, renumbered } = parseRoster(readDelimited("STT\tSTT\tMã số nội bộ\tHọ và tên\tTên\tLớp CN 26.27\n41\t1\t6123\tLê Văn An\tAn\t6A06\n42\t2\t6124\tLý Thị Bé\tBé\t6A6\n"));
  assert.deepEqual(renumbered, []);
  assert.deepEqual(students.map((s) => [s.code, s.name, s.className, s.studentNumber]), [["6123", "Lê Văn An", "6A6", 1], ["6124", "Lý Thị Bé", "6A6", 2]]);
});

test("the school e-mail account gives the student code", () => {
  const { normalizeStudentCode } = load("student-types");
  assert.equal(normalizeStudentCode("23000001@lsts.edu.vn"), "23000001");
  assert.equal(normalizeStudentCode(" 23000001 "), "23000001");
});
