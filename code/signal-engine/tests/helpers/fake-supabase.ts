import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

/** An in-memory stand-in for the slice of Supabase this app uses, driven by
 * the real migration files so it enforces the real table definitions:
 * unknown columns, types, NOT NULL, uniqueness, CHECK lists, foreign keys,
 * and Postgres's refusal to upsert the same row twice in one statement. */

interface Col {
  name: string;
  type: string;
  notNull: boolean;
  hasDefault: boolean;
  makeDefault?: () => unknown;
  checkIn?: string[];
  references?: string;
}
interface Table {
  cols: Map<string, Col>;
  unique: string[][];
  rows: Record<string, unknown>[];
}

const MIGRATIONS = path.resolve(__dirname, "../../supabase/migrations");

function splitTopLevel(body: string): string[] {
  const items: string[] = [];
  let depth = 0, quote = false, cur = "";
  for (const ch of body) {
    if (ch === "'") quote = !quote;
    if (!quote) {
      if (ch === "(") depth++;
      if (ch === ")") depth--;
      if (ch === "," && depth === 0) { items.push(cur); cur = ""; continue; }
    }
    cur += ch;
  }
  if (cur.trim()) items.push(cur);
  return items.map((s) => s.trim()).filter(Boolean);
}

function defaultFor(def: string): (() => unknown) | undefined {
  if (/^now\(\)/i.test(def)) return () => new Date().toISOString();
  if (/^gen_random_uuid\(\)/i.test(def)) return () => randomUUID();
  if (/^(true|false)/i.test(def)) return () => /^true/i.test(def);
  if (/^-?\d+(\.\d+)?/.test(def)) return () => Number(def.match(/^-?\d+(\.\d+)?/)![0]);
  const quoted = def.match(/^'((?:[^']|'')*)'(?:::(\w+))?/s);
  if (quoted) {
    const [, text, cast] = quoted;
    if (cast === "jsonb") return () => JSON.parse(text!);
    if (text === "{}") return () => [];
    return () => text!.replace(/''/g, "'");
  }
  return undefined;
}

function parseSchema(): Map<string, Table> {
  const tables = new Map<string, Table>();
  const sql = readdirSync(MIGRATIONS)
    .filter((f) => f.endsWith(".sql"))
    .sort()
    .map((f) => readFileSync(path.join(MIGRATIONS, f), "utf8").replace(/--[^\n]*/g, ""))
    .join("\n");

  for (const m of sql.matchAll(/create table if not exists (\w+) \(([\s\S]*?)\n\);/g)) {
    const table: Table = { cols: new Map(), unique: [], rows: [] };
    for (const item of splitTopLevel(m[2]!)) {
      const uniq = item.match(/^unique\s*\(([^)]+)\)/i);
      if (uniq) { table.unique.push(uniq[1]!.split(",").map((c) => c.trim())); continue; }
      const [, name, type, rest = ""] = item.match(/^(\w+)\s+([\w\[\]]+)\s*([\s\S]*)$/) ?? [];
      if (!name || !type) continue;
      const def = rest.match(/default\s+([\s\S]*?)(?=\s+(?:not null|null|references|check|unique|primary key)\b|$)/i)?.[1]?.trim();
      const col: Col = {
        name,
        type: type.toLowerCase(),
        notNull: /not null/i.test(rest) || /primary key/i.test(rest),
        hasDefault: Boolean(def),
        makeDefault: def ? defaultFor(def) : undefined,
        checkIn: rest.match(/check\s*\(\s*\w+\s+in\s*\(([^)]*)\)/i)?.[1]?.split(",").map((v) => v.trim().replace(/'/g, "")),
        references: rest.match(/references\s+(\w+)\s*\(/i)?.[1],
      };
      if (/\bunique\b/i.test(rest) && !/references/i.test(rest.split(/unique/i)[0]!)) table.unique.push([name]);
      table.cols.set(name, col);
      if (/primary key/i.test(rest)) table.unique.push([name]);
    }
    tables.set(m[1]!, table);
  }
  for (const m of sql.matchAll(/alter table (\w+) add constraint \w+ unique \(([^)]+)\)/gi)) {
    tables.get(m[1]!)?.unique.push(m[2]!.split(",").map((c) => c.trim()));
  }
  return tables;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function checkType(table: string, col: Col, value: unknown): string | null {
  const bad = (why: string) => `invalid input for column "${col.name}" of ${table} (${col.type}): ${why}`;
  switch (col.type) {
    case "uuid": return typeof value === "string" && UUID.test(value) ? null : bad(`"${String(value)}" is not a uuid`);
    case "int": case "bigint": return Number.isInteger(value) ? null : bad(`${String(value)} is not an integer`);
    case "numeric": return typeof value === "number" ? null : bad("not a number");
    case "boolean": return typeof value === "boolean" ? null : bad("not a boolean");
    case "text": return typeof value === "string" ? null : bad("not a string");
    case "text[]": return Array.isArray(value) && value.every((v) => typeof v === "string") ? null : bad("not a text array");
    case "timestamptz": return typeof value === "string" && !Number.isNaN(Date.parse(value)) ? null : bad("not a timestamp");
    default: return null; // jsonb
  }
}

type DbError = { message: string; code: string };
type Result = { data: unknown; error: DbError | null };

class Query implements PromiseLike<Result> {
  private op: "select" | "insert" | "upsert" | "update" = "select";
  private payload: Record<string, unknown>[] = [];
  private patch: Record<string, unknown> = {};
  private onConflict: string[] = [];
  private filters: Array<(r: Record<string, unknown>) => boolean> = [];
  private orderBy: { col: string; asc: boolean } | null = null;
  private max = Infinity;
  private cols = "*";
  private returning = false;
  private mode: "many" | "single" | "maybe" = "many";

  constructor(private db: FakeSupabase, private name: string) {}

  private get table(): Table {
    const t = this.db.tables.get(this.name);
    if (!t) throw new Error(`relation "${this.name}" does not exist`);
    return t;
  }

  select(cols = "*") { if (this.op === "select") this.cols = cols; else { this.returning = true; this.cols = cols; } return this; }
  insert(rows: Record<string, unknown> | Record<string, unknown>[]) { this.op = "insert"; this.payload = [rows].flat(); return this; }
  upsert(rows: Record<string, unknown> | Record<string, unknown>[], opts?: { onConflict?: string }) {
    this.op = "upsert"; this.payload = [rows].flat(); this.onConflict = (opts?.onConflict ?? "id").split(",").map((c) => c.trim()); return this;
  }
  update(patch: Record<string, unknown>) { this.op = "update"; this.patch = patch; return this; }
  eq(col: string, val: unknown) { this.filters.push((r) => r[col] === val); return this; }
  in(col: string, vals: unknown[]) { this.filters.push((r) => vals.includes(r[col])); return this; }
  order(col: string, o?: { ascending?: boolean }) { this.orderBy = { col, asc: o?.ascending !== false }; return this; }
  limit(n: number) { this.max = n; return this; }
  maybeSingle() { this.mode = "maybe"; return this; }
  single() { this.mode = "single"; return this; }

  private project(rows: Record<string, unknown>[]) {
    const wanted = this.cols === "*" ? null : this.cols.split(",").map((c) => c.trim());
    return rows.map((r) => structuredClone(wanted ? Object.fromEntries(wanted.map((c) => [c, r[c]])) : r));
  }

  private fail(message: string, code = "23000"): Result { return { data: null, error: { message, code } }; }

  private prepare(row: Record<string, unknown>): { row?: Record<string, unknown>; error?: string } {
    const t = this.table;
    for (const k of Object.keys(row)) {
      if (!t.cols.has(k)) return { error: `column "${k}" of relation "${this.name}" does not exist` };
    }
    const out: Record<string, unknown> = {};
    for (const col of t.cols.values()) {
      let v = row[col.name];
      if (v === undefined) {
        if (col.hasDefault && col.makeDefault) v = col.makeDefault();
        else if (col.notNull) return { error: `null value in column "${col.name}" of relation "${this.name}" violates not-null constraint` };
        else v = null;
      }
      if (v === null) {
        if (col.notNull) return { error: `null value in column "${col.name}" of relation "${this.name}" violates not-null constraint` };
      } else {
        const typeErr = checkType(this.name, col, v);
        if (typeErr) return { error: typeErr };
        if (col.checkIn && !col.checkIn.includes(String(v))) return { error: `new row for relation "${this.name}" violates check constraint on "${col.name}"` };
        if (col.references && !this.db.tables.get(col.references)!.rows.some((r) => r.id === v)) {
          return { error: `insert or update on table "${this.name}" violates foreign key constraint: ${col.name} -> ${col.references}` };
        }
      }
      out[col.name] = v;
    }
    return { row: out };
  }

  private uniqueClash(row: Record<string, unknown>, ignore?: Record<string, unknown>) {
    return this.table.unique.find((cols) =>
      cols.every((c) => row[c] !== null && row[c] !== undefined) &&
      this.table.rows.some((r) => r !== ignore && cols.every((c) => r[c] === row[c]))
    );
  }

  private run(): Result {
    const t = this.table;
    let affected: Record<string, unknown>[] = [];

    if (this.op === "insert" || this.op === "upsert") {
      const seen = new Set<string>();
      for (const raw of this.payload) {
        const prepared = this.prepare(raw);
        if (prepared.error) return this.fail(prepared.error);
        const row = prepared.row!;
        if (this.op === "insert") {
          const clash = this.uniqueClash(row);
          if (clash) return this.fail(`duplicate key value violates unique constraint on (${clash.join(", ")})`, "23505");
          t.rows.push(row);
          affected.push(row);
          continue;
        }
        const key = this.onConflict.map((c) => String(row[c])).join("|");
        if (seen.has(key)) return this.fail("ON CONFLICT DO UPDATE command cannot affect row a second time", "21000");
        seen.add(key);
        const existing = t.rows.find((r) => this.onConflict.every((c) => r[c] === row[c]));
        if (existing) {
          const merged = { ...existing, ...Object.fromEntries(Object.keys(raw).map((k) => [k, row[k]])) };
          const clash = this.uniqueClash(merged, existing);
          if (clash) return this.fail(`duplicate key value violates unique constraint on (${clash.join(", ")})`, "23505");
          Object.assign(existing, merged);
          affected.push(existing);
        } else {
          const clash = this.uniqueClash(row);
          if (clash) return this.fail(`duplicate key value violates unique constraint on (${clash.join(", ")})`, "23505");
          t.rows.push(row);
          affected.push(row);
        }
      }
      if (!this.returning) return { data: null, error: null };
    } else if (this.op === "update") {
      affected = t.rows.filter((r) => this.filters.every((f) => f(r)));
      for (const r of affected) {
        for (const k of Object.keys(this.patch)) if (!t.cols.has(k)) return this.fail(`column "${k}" of relation "${this.name}" does not exist`);
        Object.assign(r, this.patch);
      }
      return { data: null, error: null };
    } else {
      affected = t.rows.filter((r) => this.filters.every((f) => f(r)));
    }

    if (this.orderBy) {
      const { col, asc } = this.orderBy;
      affected = [...affected].sort((a, b) => {
        const x = a[col] as string | number, y = b[col] as string | number;
        return (x < y ? -1 : x > y ? 1 : 0) * (asc ? 1 : -1);
      });
    }
    const rows = this.project(affected.slice(0, this.max));
    if (this.mode === "many") return { data: rows, error: null };
    if (this.mode === "maybe") return { data: rows[0] ?? null, error: null };
    return rows[0] ? { data: rows[0], error: null } : this.fail("no rows returned", "PGRST116");
  }

  then<R1 = Result, R2 = never>(ok?: (v: Result) => R1 | PromiseLike<R1>, bad?: (e: unknown) => R2 | PromiseLike<R2>) {
    try { return Promise.resolve(this.run()).then(ok, bad); } catch (e) { return Promise.reject(e).then(ok, bad); }
  }
}

export class FakeSupabase {
  tables = parseSchema();
  from(name: string) { return new Query(this, name); }
  rows(name: string) { return this.tables.get(name)!.rows; }
}
