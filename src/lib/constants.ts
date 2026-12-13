import type { PaymentMethod } from './types';

export const CATEGORIES = ['Dresses', 'Shirts', 'Trousers', 'Skirts', 'Tops', 'Shoes', 'Accessories'];
export const SLEEVES = ['Long Sleeve', 'Short Sleeve', 'Sleeveless', 'Cropped', 'Tailored', 'Pleated', 'Wide Leg'];
export const SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL', '30', '32', '34', '36', '38', '40', '42', 'One Size'];
export const COLORS = ['Black', 'White', 'Red', 'Blue', 'Navy', 'Green', 'Pink', 'Beige', 'Brown', 'Yellow', 'Grey', 'Purple', 'Orange'];
export const BASE_BRANDS = ['Zara', 'Mango', 'Local Label'];
export const EXPENSE_CATEGORIES = ['Rent', 'Utilities', 'Packaging', 'Transport', 'Internet', 'Salaries', 'Commissions', 'Marketing', 'Other'];

export const PAYMENT_METHODS: { id: PaymentMethod; label: string }[] = [
  { id: 'cash', label: 'Cash' },
  { id: 'mobile_money', label: 'Mobile money' },
  { id: 'card', label: 'Card' },
  { id: 'bank_transfer', label: 'Bank transfer' },
];
export const methodLabel = (m: string) => PAYMENT_METHODS.find((p) => p.id === m)?.label ?? m;

const HEX: Record<string, string> = {
  black: '#1f1f24', white: '#f4f4f4', red: '#c8283c', blue: '#3a6fd8', navy: '#1e2c55', green: '#2f8f5b', pink: '#ee8fb0',
  beige: '#d8c3a5', brown: '#7a5233', yellow: '#e8c33a', grey: '#9a9aa3', gray: '#9a9aa3', purple: '#7a4cb0', orange: '#e8833a',
};
export const colorHex = (name: string) => HEX[name.trim().toLowerCase()] ?? '#c9c3d4';

export const SHOP_NAME = import.meta.env.VITE_SHOP_NAME || 'Your Boutique';
export const CURRENCY = import.meta.env.VITE_CURRENCY || 'UGX';
export const SHOP_TZ = import.meta.env.VITE_SHOP_TZ || 'Africa/Kampala';
