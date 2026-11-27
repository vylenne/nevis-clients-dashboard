import { describe, expect, it } from 'vitest';
import { deepFreeze, readExpectedPayload } from '../../tests/helpers/fixtures';
import { parseClientsResponse, type ParseClientsResult, type ValidationIssue } from './parseClients';

const TWELVE = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

/** Minimal valid payload; tests replace parts of it to introduce one defect at a time. */
function validPayload() {
  return {
    id: 'company',
    name: 'Company',
    values: [...TWELVE],
    branches: [
      {
        id: 'branch-1',
        name: 'Branch 1',
        values: [...TWELVE],
        employees: [
          {
            id: 'employee-1',
            name: 'Employee 1',
            values: [...TWELVE],
            channels: [{ id: 'channel-1', name: 'Channel 1', values: [...TWELVE] }],
          },
        ],
      },
    ],
  };
}

function issuesOf(result: ParseClientsResult): readonly ValidationIssue[] {
  if (result.ok) throw new Error('Expected validation to fail');
  return result.issues;
}

describe('parseClientsResponse: valid payloads', () => {
  it('accepts the original payload and returns it with identical structure and values', () => {
    const result = parseClientsResponse(readExpectedPayload());

    expect(result.ok).toBe(true);
    // toStrictEqual also fails on keys that are present-but-undefined, so absent children stay absent.
    expect(result).toStrictEqual({ ok: true, data: readExpectedPayload() });
  });

  it('accepts parent totals that differ from the sum of their children', () => {
    const payload = {
      id: 'parent',
      name: 'Parent',
      values: [10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10],
      branches: [
        { id: 'a', name: 'A', values: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1] },
        { id: 'b', name: 'B', values: [2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2] },
      ],
    };

    expect(parseClientsResponse(payload)).toStrictEqual({ ok: true, data: payload });
  });

  it('keeps an absent child array absent and an empty child array empty', () => {
    const result = parseClientsResponse({
      id: 'company',
      name: 'Company',
      values: [...TWELVE],
      branches: [
        { id: 'no-key', name: 'No key', values: [...TWELVE] },
        { id: 'empty', name: 'Empty', values: [...TWELVE], employees: [] },
      ],
    });

    if (!result.ok) throw new Error('Expected success');
    const [absent, empty] = result.data.branches ?? [];
    expect(absent === undefined ? 'missing' : Object.hasOwn(absent, 'employees')).toBe(false);
    expect(empty?.employees).toStrictEqual([]);
  });

  it('accepts a company without a branches key', () => {
    expect(parseClientsResponse({ id: 'c', name: 'C', values: [...TWELVE] })).toStrictEqual({
      ok: true,
      data: { id: 'c', name: 'C', values: TWELVE },
    });
  });

  it('accepts zero, negative and fractional finite values unchanged', () => {
    const values = [0, -1, 0.5, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    const result = parseClientsResponse({ id: 'c', name: 'C', values });

    expect(result).toStrictEqual({ ok: true, data: { id: 'c', name: 'C', values } });
  });

  it('accepts an empty name (names are only required to be strings)', () => {
    expect(parseClientsResponse({ id: 'c', name: '', values: [...TWELVE] }).ok).toBe(true);
  });

  it('does not mutate its input and returns new objects', () => {
    const input = deepFreeze(validPayload());

    const result = parseClientsResponse(input);

    if (!result.ok) throw new Error('Expected success');
    expect(result.data).not.toBe(input);
    expect(result.data.values).not.toBe(input.values);
    expect(input).toStrictEqual(validPayload());
  });
});

describe('parseClientsResponse: invalid payloads', () => {
  it.each([
    ['null', null],
    ['an array', [validPayload()]],
    ['a string', '{"id":"company"}'],
    ['a number', 42],
  ])('rejects %s at the root', (_label, input) => {
    expect(issuesOf(parseClientsResponse(input))).toStrictEqual([{ path: '$', message: 'must be an object' }]);
  });

  it('reports missing required fields', () => {
    expect(issuesOf(parseClientsResponse({}))).toStrictEqual([
      { path: '$.id', message: 'is required' },
      { path: '$.name', message: 'is required' },
      { path: '$.values', message: 'is required' },
    ]);
  });

  it.each([
    ['an empty string', ''],
    ['whitespace', '   '],
    ['a number', 7],
    ['null', null],
  ])('rejects an id that is %s', (_label, id) => {
    const payload = { ...validPayload(), id };

    expect(issuesOf(parseClientsResponse(payload))).toStrictEqual([
      { path: '$.id', message: 'must be a non-empty string' },
    ]);
  });

  it('rejects a non-string name', () => {
    const payload = { ...validPayload(), name: 3 };

    expect(issuesOf(parseClientsResponse(payload))).toStrictEqual([{ path: '$.name', message: 'must be a string' }]);
  });

  it('rejects IDs that are duplicated anywhere in the tree', () => {
    const payload = validPayload();
    const duplicated = {
      ...payload,
      branches: [
        ...payload.branches,
        { id: 'branch-1', name: 'Branch 2', values: [...TWELVE] },
        { id: 'company', name: 'Branch 3', values: [...TWELVE] },
      ],
    };

    expect(issuesOf(parseClientsResponse(duplicated))).toStrictEqual([
      { path: '$.branches[1].id', message: 'duplicates the id at $.branches[0].id' },
      { path: '$.branches[2].id', message: 'duplicates the id at $.id' },
    ]);
  });

  it.each([
    ['11 values', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], 'must contain exactly 12 values, found 11'],
    ['13 values', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13], 'must contain exactly 12 values, found 13'],
    ['no values', [], 'must contain exactly 12 values, found 0'],
  ])('rejects %s', (_label, values, message) => {
    const payload = { ...validPayload(), values };

    expect(issuesOf(parseClientsResponse(payload))).toStrictEqual([{ path: '$.values', message }]);
  });

  it('rejects values that are not an array', () => {
    const payload = { ...validPayload(), values: { 0: 1 } };

    expect(issuesOf(parseClientsResponse(payload))).toStrictEqual([
      { path: '$.values', message: 'must be an array of 12 numbers' },
    ]);
  });

  it('reports each non-finite or non-numeric value by index', () => {
    const payload = { ...validPayload(), values: [1, '2', 3, null, 5, Number.NaN, 7, Number.POSITIVE_INFINITY, 9, 10, 11, 12] };

    expect(issuesOf(parseClientsResponse(payload))).toStrictEqual([
      { path: '$.values[1]', message: 'must be a finite number' },
      { path: '$.values[3]', message: 'must be a finite number' },
      { path: '$.values[5]', message: 'must be a finite number' },
      { path: '$.values[7]', message: 'must be a finite number' },
    ]);
  });

  describe('sparse arrays (regression: forEach/every skip holes)', () => {
    const SPARSE = 'is missing (sparse array entry)';

    /** A sparse array of `length` whose only own entries are those in `entries`. */
    function sparse(length: number, entries: Readonly<Record<number, unknown>>): unknown[] {
      const array = new Array<unknown>(length);
      for (const [index, value] of Object.entries(entries)) {
        array[Number(index)] = value;
      }
      return array;
    }

    it('rejects values: Array(12), reporting every missing month', () => {
      const payload = { ...validPayload(), values: new Array<unknown>(12) };

      expect(issuesOf(parseClientsResponse(payload))).toStrictEqual([
        { path: '$.values[0]', message: SPARSE },
        { path: '$.values[1]', message: SPARSE },
        { path: '$.values[2]', message: SPARSE },
        { path: '$.values[3]', message: SPARSE },
        { path: '$.values[4]', message: SPARSE },
        { path: '$.values[5]', message: SPARSE },
        { path: '$.values[6]', message: SPARSE },
        { path: '$.values[7]', message: SPARSE },
        { path: '$.values[8]', message: SPARSE },
        { path: '$.values[9]', message: SPARSE },
        { path: '$.values[10]', message: SPARSE },
        { path: '$.values[11]', message: SPARSE },
      ]);
    });

    it('rejects a single hole in otherwise valid monthly values', () => {
      const values = sparse(12, { 0: 1, 1: 2, 2: 3, 3: 4, 4: 5, 6: 7, 7: 8, 8: 9, 9: 10, 10: 11, 11: 12 });
      const payload = { ...validPayload(), values };

      expect(issuesOf(parseClientsResponse(payload))).toStrictEqual([{ path: '$.values[5]', message: SPARSE }]);
    });

    it('rejects holes in a child array', () => {
      const payload = validPayload();
      const branches = sparse(2, { 1: payload.branches[0] });

      expect(issuesOf(parseClientsResponse({ ...payload, branches }))).toStrictEqual([
        { path: '$.branches[0]', message: SPARSE },
      ]);
    });

    it('rejects holes in a nested child array with its full path', () => {
      const payload = validPayload();
      const employee = payload.branches[0]?.employees[0];
      if (employee === undefined) throw new Error('fixture shape changed');
      const channels = sparse(3, {
        0: employee.channels[0],
        2: { id: 'channel-3', name: 'Channel 3', values: [...TWELVE] },
      });
      const broken = {
        ...payload,
        branches: [{ ...payload.branches[0], employees: [{ ...employee, channels }] }],
      };

      expect(issuesOf(parseClientsResponse(broken))).toStrictEqual([
        { path: '$.branches[0].employees[0].channels[1]', message: SPARSE },
      ]);
    });

    it('rejects a sparse child array of only holes', () => {
      const payload = { ...validPayload(), branches: new Array<unknown>(1) };

      expect(issuesOf(parseClientsResponse(payload))).toStrictEqual([{ path: '$.branches[0]', message: SPARSE }]);
    });
  });

  it.each([
    ['an object', {}],
    ['null', null],
    ['a string', 'Branch 1'],
  ])('rejects a child array that is %s', (_label, branches) => {
    const payload = { ...validPayload(), branches };

    expect(issuesOf(parseClientsResponse(payload))).toStrictEqual([
      { path: '$.branches', message: 'must be an array when present' },
    ]);
  });

  it('reports nested defects with their full path', () => {
    const payload = validPayload();
    const employee = payload.branches[0]?.employees[0];
    if (employee === undefined) throw new Error('fixture shape changed');
    const broken = {
      ...payload,
      branches: [
        {
          ...payload.branches[0],
          employees: [
            {
              ...employee,
              channels: [...employee.channels, { id: 'channel-2', name: 'Channel 2', values: [1, 2, 3] }, 'oops'],
            },
          ],
        },
      ],
    };

    expect(issuesOf(parseClientsResponse(broken))).toStrictEqual([
      {
        path: '$.branches[0].employees[0].channels[1].values',
        message: 'must contain exactly 12 values, found 3',
      },
      { path: '$.branches[0].employees[0].channels[2]', message: 'must be an object' },
    ]);
  });

  it('rejects unexpected properties, including child arrays at the wrong level', () => {
    const payload = validPayload();
    const misplaced = {
      ...payload,
      extra: true,
      branches: [{ ...payload.branches[0], channels: [] }],
    };

    expect(issuesOf(parseClientsResponse(misplaced))).toStrictEqual([
      { path: '$.extra', message: 'is not an expected property' },
      { path: '$.branches[0].channels', message: 'is not an expected property' },
    ]);
  });

  it('collects issues from several nodes in one pass', () => {
    const payload = {
      id: '',
      name: 'Company',
      values: [...TWELVE],
      branches: [{ name: 1, values: [...TWELVE] }],
    };

    expect(issuesOf(parseClientsResponse(payload))).toStrictEqual([
      { path: '$.id', message: 'must be a non-empty string' },
      { path: '$.branches[0].id', message: 'is required' },
      { path: '$.branches[0].name', message: 'must be a string' },
    ]);
  });
});
