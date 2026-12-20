export type EntityClassification =
  | 'Holding'
  | 'Trading'
  | 'Manufacturing'
  | 'Distribution'
  | 'Intellectual Property Holding'
  | 'Research & Development'
  | 'Services'
  | 'Financing / Treasury'
  | 'Procurement'
  | 'Regional Headquarters'
  | 'Dormant'
  | 'SPV'
  | 'Partnership'
  | 'Branch'
  | 'Other';

export type EntityStatus = 'Active' | 'Dormant' | 'In Liquidation' | 'Struck Off' | 'Proposed';

export type VerificationStatus =
  | 'Verified'
  | 'User entered'
  | 'AI extracted'
  | 'Rejected'
  | 'Unresolved';

export type RelationshipType =
  | 'Ownership'
  | 'Trade'
  | 'Services'
  | 'Royalty / IP'
  | 'Dividend'
  | 'Loan / Financing'
  | 'Guarantee'
  | 'Other';

export interface MonetaryAmount {
  amount: number;
  currency: string;
  financialYear: number;
}

export interface StudioGroup {
  id: string;
  name: string;
  description?: string;
  reportingCurrency: string;
  isDemo: boolean;
  demoLabel?: string;
  createdAt: string;
  updatedAt: string;
}

export interface StudioScenario {
  id: string;
  groupId: string;
  name: string;
  description?: string;
  isBaseline: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface StudioEntity {
  id: string;
  groupId: string;
  scenarioId: string;
  entityCode?: string;
  legalName: string;
  previousNames?: string[];
  jurisdiction: string;
  taxResidence: string;
  classification: EntityClassification;
  registrationNumber?: string;
  incorporationDate?: string;
  financialYearEnd?: string;
  businessActivity: string;
  principalFunction?: string;
  status: EntityStatus;
  headcount: number;
  annualRevenue: MonetaryAmount;
  annualExpenses: MonetaryAmount;
  totalAssets: MonetaryAmount;
  complianceCost: MonetaryAmount;
  ipOwnership?: string;
  taxRegistrations?: string[];
  taxId?: string;
  directors?: string[];
  managementLocation?: string;
  boardMeetingLocation?: string;
  operationalLocation?: string;
  outsourcedActivities?: string;
  annualFilingObligations?: string[];
  notes?: string;
  verificationStatus: VerificationStatus;
  isDemo?: boolean;
  effectiveDate?: string;
  lastUpdated: string;
}

export interface StudioRelationship {
  id: string;
  groupId: string;
  scenarioId: string;
  sourceEntityId: string;
  targetEntityId: string;
  type: RelationshipType;
  amount?: number;
  currency?: string;
  annualAmount?: number;
  financialYear?: number;
  effectiveStartDate?: string;
  effectiveEndDate?: string;
  grossOrNet?: 'Gross' | 'Net';
  ownershipPct?: number;
  votingPct?: number;
  shareClass?: string;
  description?: string;
  evidenceRef?: string;
  verificationStatus: VerificationStatus;
  isDemo?: boolean;
  lastUpdated: string;
}

export interface StudioLayout {
  scenarioId: string;
  positions: Record<string, { x: number; y: number }>;
  updatedAt: string;
}

export interface AuditLogEntry {
  id: string;
  groupId: string;
  scenarioId?: string;
  action: string;
  entityType: string;
  targetId?: string;
  previousValue?: string;
  newValue?: string;
  timestamp: string;
}

export interface StudioBackupPayload {
  schemaVersion: 1;
  appVersion: '0.1.0';
  exportedAt: string;
  groups: StudioGroup[];
  scenarios: StudioScenario[];
  entities: StudioEntity[];
  relationships: StudioRelationship[];
  layouts: StudioLayout[];
  auditLog: AuditLogEntry[];
}
