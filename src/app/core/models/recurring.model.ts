import { Category } from './expense.model';

export type Frequency = 'weekly' | 'monthly' | 'yearly';
export type RecurringKind = 'expense' | 'income';

export interface RecurringRule {
  id: string;
  kind: RecurringKind;
  title: string;            
  amount: number;
  category: Category;        
  frequency: Frequency;
  startDate: string;        
  endDate?: string;         
  paused: boolean;
  lastGenerated?: string;    
  createdAt: number;
}

export type NewRecurringRule = Omit<RecurringRule, 'id' | 'createdAt' | 'paused' | 'lastGenerated'>;