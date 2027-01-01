export type Role = 'owner' | 'staff';
export interface User { id: number; name: string; role: Role; commission_rate: number; discount_cap_pct: number | null; cap_pct: number }
export interface Product {
  id: number; sku: string; name: string; category: string; brand: string; style_detail: string;
  color: string; size: string; cost_price?: number; selling_price: number; stock_qty: number;
  low_stock_threshold: number; is_active: boolean; sold_qty: number;
}
export interface SaleItem {
  id: number; sku: string; name: string; detail: string; qty: number; unit_price: number; unit_cost?: number;
  discount_amount: number; gross_line_total: number; net_line_total: number; line_profit?: number; line_commission: number;
}
export interface Sale {
  id: number; receipt_no: string; user_id: number; staff_name: string; payment_method: PaymentMethod;
  gross_total: number; discount_total: number; net_total: number; cogs_total?: number; profit_total?: number;
  commission_total: number; commission_status: 'paid' | 'unpaid'; customer_note: string; created_at: string;
  sale_date: string; items: SaleItem[]; voided_at: string | null; void_reason: string | null;
}
export type PaymentMethod = 'cash' | 'mobile_money' | 'card' | 'bank_transfer';
export interface Expense { id: number; expense_date: string; category: string; description: string; amount: number }
