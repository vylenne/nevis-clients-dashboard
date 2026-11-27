import type { MonthlyValues } from './months';

/**
 * Transport types for GET /api/clients, mirroring the payload exactly.
 * Child arrays are optional: an absent key means "no breakdown supplied", which is distinct
 * from an explicitly empty array. Values are only typed as `MonthlyValues` after validation.
 */

export interface ChannelDto {
  readonly id: string;
  readonly name: string;
  readonly values: MonthlyValues;
}

export interface EmployeeDto {
  readonly id: string;
  readonly name: string;
  readonly values: MonthlyValues;
  readonly channels?: readonly ChannelDto[];
}

export interface BranchDto {
  readonly id: string;
  readonly name: string;
  readonly values: MonthlyValues;
  readonly employees?: readonly EmployeeDto[];
}

export interface CompanyDto {
  readonly id: string;
  readonly name: string;
  readonly values: MonthlyValues;
  readonly branches?: readonly BranchDto[];
}
