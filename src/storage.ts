export interface InvoiceItem {
  id: string;
  productName: string;
  modelSku: string;
  description: string;
  quantity: number;
  rate: number; // rate pre-GST or post-GST depending on setting, we will support either and calculate!
  gstRate: number; // e.g. 18 for 18%
}

export interface Invoice {
  id: string;
  invoiceNumber: string;
  date: string;
  type: 'Sale' | 'Purchase';
  paymentMode: 'Cash' | 'Credit' | 'Debit';
  
  // Store details
  storeName: string;
  storeAddress: string;
  storePhone: string;
  storeGst: string;
  
  // Customer/Supplier details
  customerName: string;
  customerAddress: string;
  customerPhone: string;
  
  // Items
  items: InvoiceItem[];
  
  // Financial breakdown
  basicAmount: number; // Total amount before tax
  cgstAmount: number;  // State half of GST
  sgstAmount: number;  // Central half of GST
  totalGst: number;    // cgstAmount + sgstAmount
  discountPercentage: number;
  discountAmount: number;
  grandTotal: number;  // Total with GST and discount
  
  // Signatures
  customerSignature: string; // Base64 or Text representation
  dealerSignature: string;   // Base64 or Text representation
  
  notes?: string;
  paidAmount: number;
  balanceAmount: number;

  createdAt?: string;
  updatedAt?: string;
}

export interface StoreSettings {
  storeName: string;
  storeAddress: string;
  storePhone: string;
  storeGst: string;
  dealerSignature: string;
}

export interface UserSession {
  uid: string;
  email?: string;
  phoneNumber?: string;
  displayName?: string;
  provider: 'google' | 'email' | 'phone' | 'guest';
}

const DEFAULT_STORE: StoreSettings = {
  storeName: 'D Billify Pro Hub',
  storeAddress: '123 Market Road, Blue Arcade Suite B, Mumbai, India',
  storePhone: '+91 98765 43210',
  storeGst: '27AABCU1234D1Z5',
  dealerSignature: 'Authorized Dealer',
};

// Initial dummy database data for a great starting look!
const DUMMY_INVOICES: Invoice[] = [
  {
    id: 'inv-001',
    invoiceNumber: 'DBP-2026-001',
    date: '2026-06-08',
    type: 'Sale',
    paymentMode: 'Credit',
    storeName: 'D Billify Pro Hub',
    storeAddress: '123 Market Road, Blue Arcade Suite B, Mumbai, India',
    storePhone: '+91 98765 43210',
    storeGst: '27AABCU1234D1Z5',
    customerName: 'Aman Kumar Sharma',
    customerAddress: 'Sector 15, Vashi, Navi Mumbai',
    customerPhone: '9820012345',
    items: [
      {
        id: 'item-1',
        productName: 'Samsung Galaxy S24 Ultra',
        modelSku: 'SM-S928B',
        description: 'Titanium Gray, 512GB ROM, 12GB RAM',
        quantity: 1,
        rate: 110000,
        gstRate: 18,
      },
      {
        id: 'item-2',
        productName: 'Super Charge Adaptor',
        modelSku: 'EP-T4510',
        description: '45W Fast Charging Wall Charger',
        quantity: 2,
        rate: 2500,
        gstRate: 18,
      }
    ],
    basicAmount: 97457.63,
    cgstAmount: 8771.18,
    sgstAmount: 8771.18,
    totalGst: 17542.37,
    discountPercentage: 0,
    discountAmount: 0,
    grandTotal: 115000,
    customerSignature: 'Aman Sharma',
    dealerSignature: 'Authorized Dealer',
    notes: 'Sold on dual-device credit schedule. Active sync enabled.',
    paidAmount: 50000,
    balanceAmount: 65000,
  },
  {
    id: 'inv-002',
    invoiceNumber: 'DBP-PUR-101',
    date: '2026-06-05',
    type: 'Purchase',
    paymentMode: 'Cash',
    storeName: 'D Billify Pro Hub',
    storeAddress: '123 Market Road, Blue Arcade Suite B, Mumbai, India',
    storePhone: '+91 98765 43210',
    storeGst: '27AABCU1234D1Z5',
    customerName: 'Apex Wholesale Electronics',
    customerAddress: 'Lamington Road, Grant Road East, Mumbai',
    customerPhone: '9321155443',
    items: [
      {
        id: 'pitem-1',
        productName: 'OnePlus Nord CE 4',
        modelSku: 'CE4-256',
        description: 'Wholesale Purchase of smart devices',
        quantity: 5,
        rate: 22000,
        gstRate: 12,
      }
    ],
    basicAmount: 98214.29,
    cgstAmount: 5892.86,
    sgstAmount: 5892.86,
    totalGst: 11785.71,
    discountPercentage: 0,
    discountAmount: 0,
    grandTotal: 110000,
    customerSignature: 'Apex Warehouse',
    dealerSignature: 'Procurement Specialist',
    notes: 'Bulk stock procurement. Paid in full via Cash.',
    paidAmount: 110000,
    balanceAmount: 0,
  }
];

export function getStoredInvoices(): Invoice[] {
  const data = localStorage.getItem('dbillify_invoices');
  if (data) {
    try {
      return JSON.parse(data);
    } catch (e) {
      return DUMMY_INVOICES;
    }
  }
  localStorage.setItem('dbillify_invoices', JSON.stringify(DUMMY_INVOICES));
  return DUMMY_INVOICES;
}

export function saveStoredInvoices(invoices: Invoice[]) {
  localStorage.setItem('dbillify_invoices', JSON.stringify(invoices));
}

export function getStoredSettings(): StoreSettings {
  const data = localStorage.getItem('dbillify_settings');
  if (data) {
    try {
      return JSON.parse(data);
    } catch (e) {
      return DEFAULT_STORE;
    }
  }
  localStorage.setItem('dbillify_settings', JSON.stringify(DEFAULT_STORE));
  return DEFAULT_STORE;
}

export function saveStoredSettings(settings: StoreSettings) {
  localStorage.setItem('dbillify_settings', JSON.stringify(settings));
}

export function getStoredSession(): UserSession | null {
  const data = localStorage.getItem('dbillify_session');
  if (data) {
    try {
      return JSON.parse(data);
    } catch (e) {
      return null;
    }
  }
  return null;
}

export function saveStoredSession(session: UserSession | null) {
  if (session) {
    localStorage.setItem('dbillify_session', JSON.stringify(session));
  } else {
    localStorage.removeItem('dbillify_session');
  }
}
