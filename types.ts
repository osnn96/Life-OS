// Enums
export enum Priority {
  HIGH = 'HIGH',
  MEDIUM = 'MEDIUM',
  LOW = 'LOW',
}

export enum JobStatus {
  FOUND = 'Found Link',
  APPLIED = 'Applied',
  HR_RESEARCH = 'HR/Lead Research',
  CONTACT_SENT = 'Contact Request Sent',
  MESSAGE_SENT = 'Message Sent',
  ASSESSMENT = 'Assessment',
  RESULT = 'Result',
  REJECTED = 'Rejected',
}

export enum MasterAppType {
  ERASMUS_MUNDUS = 'Erasmus Mundus',
  SCHOLARSHIP = 'Scholarship',
  NON_SCHOLARSHIP = 'Non-Scholarship',
}

export enum EnglishReq {
  MOI = 'MOI Accepted',
  IELTS = 'IELTS Only',
  TOEFL = 'TOEFL',
  NONE = 'None',
}

export enum ErasmusStatus {
  APPLIED = 'Applied',
  WAITING = 'Waiting',
  ACCEPTED = 'Accepted',
}

export enum ScholarshipStatus {
  NOT_APPLIED = 'Not Applied',
  APPLIED = 'Applied',
  ACCEPTED = 'Accepted',
  REJECTED = 'Rejected',
}

export enum LinkCategory {
  DATA_SCIENCE = 'Data Science',
  AI = 'AI',
  FRONTEND = 'Frontend',
  BACKEND = 'Backend',
  AI_SERVICES = 'AI Services',
  TOOLS = 'Tools',
  LEARNING = 'Learning',
  OTHER = 'Other',
}

export enum NotePriority {
  IMPORTANT = 'important',
  MID = 'mid',
  LOW = 'low',
}

// Finance
export enum TransactionType {
  INCOME = 'INCOME',
  EXPENSE = 'EXPENSE',
}

export enum FinanceCategory {
  // Expenses
  FOOD = 'Food & Grocery',
  CLEANING = 'Cleaning & Household',
  SHOPPING = 'Shopping',
  RENT = 'Rent',
  BILLS = 'Bills & Utilities',
  TRANSPORT = 'Transport',
  HEALTH = 'Health',
  ENTERTAINMENT = 'Entertainment',
  OTHER_EXPENSE = 'Other Expense',
  // Income
  SALARY = 'Salary',
  FREELANCE = 'Freelance',
  OTHER_INCOME = 'Other Income',
}

export type RecurrenceInterval = 'weekly' | 'monthly';

export interface FinanceTransaction {
  id: string;
  userId: string;
  type: TransactionType;
  amount: number;
  category: FinanceCategory;
  title: string;
  date: string; // YYYY-MM-DD
  notes?: string;
  recurringId?: string; // Link to the recurring template that generated it
  createdAt: string;
  updatedAt: string;
}

export interface RecurringExpense {
  id: string;
  userId: string;
  title: string;
  amount: number;
  category: FinanceCategory;
  interval: RecurrenceInterval;
  nextDueDate: string; // YYYY-MM-DD
  lastPaidDate?: string;
  notes?: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface FinanceSettings {
  id: string;
  userId: string;
  openingBalance: number;
  currency: string;
  createdAt: string;
  updatedAt: string;
}

// Interfaces

export interface BaseItem {
  id: string;
  userId: string; // User who owns this item
  createdAt: string;
  updatedAt: string;
  priority: Priority;
}

export interface Task extends BaseItem {
  title: string;
  description?: string;
  isDaily: boolean; // True = Daily View, False = Backlog
  isCompleted: boolean;
  dueDate?: string;
  overdueFromDaily?: boolean; // Marked when moved from daily to backlog due to overdue
  isRecurring?: boolean;
  recurrenceType?: 'daily' | 'weekly' | 'monthly' | 'weekdays'; // weekdays = specific days of week
  recurrenceDays?: number[]; // For weekdays: [0,1,2,3,4,5,6] = Sun-Sat
  lastCompletedDate?: string; // Track when last completed for recurring tasks
  order?: number; // For drag & drop ordering
  fullTaskSourceId?: string; // Link to originating FullTaskItem
}

export interface JobApplication extends BaseItem {
  company: string;
  position: string;
  link?: string;
  status: JobStatus;
  hrContactName?: string;
  hrContactLink?: string;
  notes?: string;
}

export interface DocumentItem {
  id: string;
  name: string;
  isCompleted: boolean;
  isRequired: boolean;
  notes?: string;
}

export interface MasterApplication extends BaseItem {
  university: string;
  program: string;
  location: string;
  country?: string; // Extracted from location for grouping
  type: MasterAppType;
  deadline: string;
  documents: DocumentItem[];
  englishReq: EnglishReq;
  probability: number; // 0-100
  professorName?: string;
  professorEmail?: string;
  professorContacted: boolean;
  contactBoxOpen: boolean; // Have we communicated?
  notes?: string;
  isDone?: boolean; // Whether application is completed (accepted/rejected)
  isRejected?: boolean; // Whether application was rejected
  scholarshipProgramId?: string; // Link to scholarship program if applicable
}

export interface ScholarshipProgram extends BaseItem {
  name: string; // e.g., "Erasmus Mundus Joint Masters in Data Science"
  type: MasterAppType;
  description?: string;
  deadline: string;
  fundingAmount?: string;
  documents: DocumentItem[];
  linkedUniversities: {
    universityName: string;
    location: string;
    status: ScholarshipStatus;
  }[];
  notes?: string;
}

export interface ErasmusInternship extends BaseItem {
  company: string;
  role: string;
  location: string;
  contactPerson?: string;
  contactNotes?: string;
  status: ErasmusStatus;
  visaRequired: boolean;
  grantAmount?: string;
}

export interface UsefulLink {
  id: string;
  userId: string;
  title: string;
  url: string;
  category: LinkCategory;
  description?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Note {
  id: string;
  userId: string;
  title: string;
  content?: string;
  priority: NotePriority;
  date?: string; // Optional date in YYYY-MM-DD format
  createdAt: string;
  updatedAt: string;
}

// Full-Task (Notion-like master task board)
export interface FullTaskItem {
  id: string;
  text: string;
  isCompleted: boolean;
  notes?: string;
  dueDate?: string;
  priority?: Priority;
  isRecurring?: boolean;
  recurrenceType?: 'daily' | 'weekly' | 'monthly' | 'weekdays';
  recurrenceDays?: number[];
  scheduledTaskId?: string;
}

export interface FullTaskSection {
  id: string;
  title: string;
  color?: 'blue' | 'purple' | 'amber' | 'emerald' | 'rose' | 'cyan' | 'slate';
  isCollapsed?: boolean;
  items: FullTaskItem[];
}

export interface FullTaskPage {
  id: string;
  userId: string;
  title?: string;
  sections: FullTaskSection[];
  createdAt: string;
  updatedAt: string;
}

// App View Type
export type AppView = 'DASHBOARD' | 'TASKS' | 'FULL_TASKS' | 'JOBS' | 'MASTERS' | 'ERASMUS' | 'LINKS' | 'NOTES' | 'FINANCE';