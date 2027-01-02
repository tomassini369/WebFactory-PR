export type RecurringExpense={id:string;description:string;cents:number;day:number;next:string}
export function withRecurring<T>(entries:T[],today:string):T[]
export function activeRecurring(entries:unknown[],today:string):RecurringExpense[]
