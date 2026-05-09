/**
 * @fileoverview Yahoo Finance company profile types.
 * Defines types for company profile data from Yahoo Finance API.
 */

export interface YahooCompanyOfficer {
  name?: string;
  age?: number;
  title?: string;
  yearBorn?: number;
  fiscalYear?: number;
  totalPay?: YahooRawValue<number>;
  exercisedValue?: YahooRawValue<number>;
  unexercisedValue?: YahooRawValue<number>;
}

export interface YahooAssetProfileModule {
  address1?: string;
  address2?: string;
  city?: string;
  state?: string;
  zip?: string;
  country?: string;
  phone?: string;
  fax?: string;
  website?: string;
  industry?: string;
  industryKey?: string;
  industryDisp?: string;
  sector?: string;
  sectorKey?: string;
  sectorDisp?: string;
  longBusinessSummary?: string;
  fullTimeEmployees?: number;
  companyOfficers?: YahooCompanyOfficer[];
  auditRisk?: number;
  boardRisk?: number;
  compensationRisk?: number;
  shareHolderRightsRisk?: number;
  overallRisk?: number;
  governanceEpochDate?: number;
  compensationAsOfEpochDate?: number;
  maxAge?: number;
}

export interface YahooRawValue<T = number> {
  raw?: T;
  fmt?: string;
}
