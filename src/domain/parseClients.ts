import { MONTH_COUNT, type MonthlyValues } from './months';
import type { BranchDto, ChannelDto, CompanyDto, EmployeeDto } from './transport';

/**
 * Runtime validation of the GET /api/clients payload at the client boundary.
 *
 * Checks shape only: required fields, non-empty unique string IDs, string names, exactly
 * 12 finite numbers per node, and optional child arrays per level. Unexpected properties are
 * rejected so a misspelled or misplaced child array is reported rather than silently dropped.
 * It does NOT check that parent totals equal the sum of their children: the supplied data
 * contains such discrepancies and they must reach the UI unchanged.
 */

export interface ValidationIssue {
  /** JSONPath-like location, e.g. `$.branches[0].employees[2].values[5]`. */
  readonly path: string;
  readonly message: string;
}

export type ParseClientsResult =
  | { readonly ok: true; readonly data: CompanyDto }
  | { readonly ok: false; readonly issues: readonly ValidationIssue[] };

interface Context {
  readonly issues: ValidationIssue[];
  /** First path at which each ID was seen, for duplicate reporting. */
  readonly idPaths: Map<string, string>;
}

interface NodeFields {
  readonly id: string;
  readonly name: string;
  readonly values: MonthlyValues;
}

type JsonObject = Readonly<Record<string, unknown>>;

const SPARSE_ENTRY_MESSAGE = 'is missing (sparse array entry)';

const CHANNEL_KEYS = ['id', 'name', 'values'] as const;
const EMPLOYEE_KEYS = ['id', 'name', 'values', 'channels'] as const;
const BRANCH_KEYS = ['id', 'name', 'values', 'employees'] as const;
const COMPANY_KEYS = ['id', 'name', 'values', 'branches'] as const;

export function parseClientsResponse(input: unknown): ParseClientsResult {
  const context: Context = { issues: [], idPaths: new Map() };
  const company = parseCompany(input, '$', context);
  if (company === undefined || context.issues.length > 0) {
    return { ok: false, issues: context.issues };
  }
  return { ok: true, data: company };
}

function parseCompany(input: unknown, path: string, context: Context): CompanyDto | undefined {
  const parsed = parseNode(input, path, COMPANY_KEYS, context);
  if (parsed === undefined) return undefined;
  const branches = parseChildren(parsed.object, 'branches', path, context, parseBranch);
  if (parsed.fields === undefined) return undefined;
  return { ...parsed.fields, ...(branches === undefined ? {} : { branches }) };
}

function parseBranch(input: unknown, path: string, context: Context): BranchDto | undefined {
  const parsed = parseNode(input, path, BRANCH_KEYS, context);
  if (parsed === undefined) return undefined;
  const employees = parseChildren(parsed.object, 'employees', path, context, parseEmployee);
  if (parsed.fields === undefined) return undefined;
  return { ...parsed.fields, ...(employees === undefined ? {} : { employees }) };
}

function parseEmployee(input: unknown, path: string, context: Context): EmployeeDto | undefined {
  const parsed = parseNode(input, path, EMPLOYEE_KEYS, context);
  if (parsed === undefined) return undefined;
  const channels = parseChildren(parsed.object, 'channels', path, context, parseChannel);
  if (parsed.fields === undefined) return undefined;
  return { ...parsed.fields, ...(channels === undefined ? {} : { channels }) };
}

function parseChannel(input: unknown, path: string, context: Context): ChannelDto | undefined {
  return parseNode(input, path, CHANNEL_KEYS, context)?.fields;
}

/**
 * Validates the fields shared by every node. Returns undefined only when the input is not an
 * object; otherwise returns the object (so children are still validated and all issues are
 * collected) and the fields when they are all valid.
 */
function parseNode(
  input: unknown,
  path: string,
  allowedKeys: readonly string[],
  context: Context,
): { readonly object: JsonObject; readonly fields: NodeFields | undefined } | undefined {
  if (!isJsonObject(input)) {
    report(context, path, 'must be an object');
    return undefined;
  }
  for (const key of Object.keys(input)) {
    if (!allowedKeys.includes(key)) {
      report(context, `${path}.${key}`, 'is not an expected property');
    }
  }
  const id = parseId(input, path, context);
  const name = parseName(input, path, context);
  const values = parseValues(input, path, context);
  const fields = id === undefined || name === undefined || values === undefined ? undefined : { id, name, values };
  return { object: input, fields };
}

function parseId(object: JsonObject, parentPath: string, context: Context): string | undefined {
  const path = `${parentPath}.id`;
  if (!Object.hasOwn(object, 'id')) {
    report(context, path, 'is required');
    return undefined;
  }
  const id = object['id'];
  if (typeof id !== 'string' || id.trim() === '') {
    report(context, path, 'must be a non-empty string');
    return undefined;
  }
  const firstPath = context.idPaths.get(id);
  if (firstPath !== undefined) {
    report(context, path, `duplicates the id at ${firstPath}`);
    return undefined;
  }
  context.idPaths.set(id, path);
  return id;
}

function parseName(object: JsonObject, parentPath: string, context: Context): string | undefined {
  const path = `${parentPath}.name`;
  if (!Object.hasOwn(object, 'name')) {
    report(context, path, 'is required');
    return undefined;
  }
  const name = object['name'];
  if (typeof name !== 'string') {
    report(context, path, 'must be a string');
    return undefined;
  }
  return name;
}

function parseValues(object: JsonObject, parentPath: string, context: Context): MonthlyValues | undefined {
  const path = `${parentPath}.values`;
  if (!Object.hasOwn(object, 'values')) {
    report(context, path, 'is required');
    return undefined;
  }
  const values = object['values'];
  if (!Array.isArray(values)) {
    report(context, path, `must be an array of ${String(MONTH_COUNT)} numbers`);
    return undefined;
  }
  const items: readonly unknown[] = values;
  if (items.length !== MONTH_COUNT) {
    report(context, path, `must contain exactly ${String(MONTH_COUNT)} values, found ${String(items.length)}`);
  }
  // Index loop, not forEach/every: those skip holes in sparse arrays (e.g. `Array(12)`).
  for (let index = 0; index < items.length; index += 1) {
    const itemPath = `${path}[${String(index)}]`;
    if (!Object.hasOwn(items, index)) {
      report(context, itemPath, SPARSE_ENTRY_MESSAGE);
    } else if (!isFiniteNumber(items[index])) {
      report(context, itemPath, 'must be a finite number');
    }
  }
  return isMonthlyValues(items) ? [...items] : undefined;
}

/**
 * Optional child array. Returns undefined when the key is absent (no breakdown supplied),
 * and an array (possibly empty) when present. Invalid entries are reported and skipped.
 */
function parseChildren<T>(
  object: JsonObject,
  key: string,
  parentPath: string,
  context: Context,
  parseChild: (input: unknown, path: string, context: Context) => T | undefined,
): readonly T[] | undefined {
  if (!Object.hasOwn(object, key)) return undefined;
  const path = `${parentPath}.${key}`;
  const children = object[key];
  if (!Array.isArray(children)) {
    report(context, path, 'must be an array when present');
    return [];
  }
  const items: readonly unknown[] = children;
  const parsed: T[] = [];
  // Index loop, not forEach: it would skip holes in sparse arrays.
  for (let index = 0; index < items.length; index += 1) {
    const itemPath = `${path}[${String(index)}]`;
    if (!Object.hasOwn(items, index)) {
      report(context, itemPath, SPARSE_ENTRY_MESSAGE);
      continue;
    }
    const child = parseChild(items[index], itemPath, context);
    if (child !== undefined) parsed.push(child);
  }
  return parsed;
}

function isJsonObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isMonthlyValues(items: readonly unknown[]): items is MonthlyValues {
  if (items.length !== MONTH_COUNT) return false;
  for (let index = 0; index < items.length; index += 1) {
    if (!Object.hasOwn(items, index) || !isFiniteNumber(items[index])) return false;
  }
  return true;
}

function report(context: Context, path: string, message: string): void {
  context.issues.push({ path, message });
}
