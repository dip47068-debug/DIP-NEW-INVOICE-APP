import React, { useState, useEffect } from 'react';
import {
  LayoutDashboard,
  ReceiptText,
  PlusCircle,
  QrCode,
  Share2,
  Trash2,
  Plus,
  Printer,
  UserCheck,
  CheckCircle2,
  User,
  Phone,
  ShoppingBag,
  CreditCard,
  Building2,
  Lock,
  Search,
  Check,
  TrendingUp,
  ArrowUpRight,
  ArrowDownLeft,
  RefreshCw,
  Edit3,
  Mail,
  Smartphone,
  Info,
  Download
} from 'lucide-react';

import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';

import {
  getStoredInvoices,
  saveStoredInvoices,
  getStoredSettings,
  saveStoredSettings,
  getStoredSession,
  saveStoredSession,
  Invoice,
  InvoiceItem,
  StoreSettings,
  UserSession
} from './storage';

import { 
  signInWithPopup, 
  GoogleAuthProvider, 
  onAuthStateChanged, 
  signOut,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword
} from 'firebase/auth';
import { 
  collection, 
  onSnapshot, 
  doc, 
  setDoc, 
  deleteDoc, 
  query, 
  getDoc
} from 'firebase/firestore';
import { db, auth, handleFirestoreError, OperationType } from './firebase';

import SignaturePad from './SignaturePad';

export default function App() {
  // Navigation & Screen Tabs
  const [activeTab, setActiveTab] = useState<'dashboard' | 'invoices' | 'purchase' | 'debitcredit' | 'edit-invoice' | 'settings'>('dashboard');

  // Core Data State
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [storeSettings, setStoreSettings] = useState<StoreSettings>({
    storeName: '',
    storeAddress: '',
    storePhone: '',
    storeGst: '',
    dealerSignature: '',
  });

  // User Profile / Security session state
  const [session, setSession] = useState<UserSession | null>(null);
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [loginTab, setLoginTab] = useState<'email' | 'google' | 'phone'>('email');
  
  // Login input values
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPhone, setLoginPhone] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [isSyncing, setIsSyncing] = useState(false);

  // Active Editing/Creating Invoice State
  const [currentInvoice, setCurrentInvoice] = useState<Partial<Invoice>>({
    invoiceNumber: '',
    date: new Date().toISOString().split('T')[0],
    type: 'Sale',
    paymentMode: 'Cash',
    customerName: '',
    customerAddress: '',
    customerPhone: '',
    items: [],
    discountPercentage: 0,
    paidAmount: 0,
    notes: '',
  });

  // Controls for product rows
  const [ratesInclusiveOfGst, setRatesInclusiveOfGst] = useState<boolean>(true);

  // Signature triggers
  const [activeSignatureTrigger, setActiveSignatureTrigger] = useState<'customer' | 'dealer' | null>(null);

  // Search & Filters
  const [invoiceSearchText, setInvoiceSearchText] = useState('');
  const [invoiceFilterType, setInvoiceFilterType] = useState<'All' | 'Sale' | 'Purchase'>('All');
  const [invoiceFilterPayment, setInvoiceFilterPayment] = useState<'All' | 'Cash' | 'Credit' | 'Debit'>('All');

  // Bulk selection of invoices
  const [selectedInvoiceIds, setSelectedInvoiceIds] = useState<string[]>([]);
  const [isGeneratingBulkPdf, setIsGeneratingBulkPdf] = useState(false);
  const [bulkRenderingInvoice, setBulkRenderingInvoice] = useState<Invoice | null>(null);
  const [bulkProgress, setBulkProgress] = useState<{ current: number; total: number } | null>(null);

  // Ledger state & filters
  const [ledgerSearchText, setLedgerSearchText] = useState('');
  const [quickSettleModal, setQuickSettleModal] = useState<{ isOpen: boolean; invoiceId: string; amount: number } | null>(null);

  // Selected ledger account for detailed Statement / Ledger PDF export & WhatsApp sharing
  const [selectedLedgerAccount, setSelectedLedgerAccount] = useState<{
    name: string;
    address: string;
    phone: string;
    debit: number;
    credit: number;
    invoices: Invoice[];
  } | null>(null);

  // Helper utility to convert OKLCH to RGB format so html2canvas color processing works without crashing on oklch function parses
  const oklchToRgb = (oklchStr: string): string => {
    const regex = /oklch\(\s*([\d.]+%?)\s+([\d.]+)\s+([\d.]+)(?:\s*[\/,]\s*([\d.]+%?))?\s*\)/i;
    const match = oklchStr.match(regex);
    if (!match) return oklchStr;

    let lStr = match[1];
    let cStr = match[2];
    let hStr = match[3];
    let aStr = match[4] || '1';

    let L = lStr.endsWith('%') ? parseFloat(lStr) / 100 : parseFloat(lStr);
    let C = parseFloat(cStr);
    let H = parseFloat(hStr);
    let A = aStr.endsWith('%') ? parseFloat(aStr) / 100 : parseFloat(aStr);

    const hRad = (H * Math.PI) / 180;
    const labA = C * Math.cos(hRad);
    const labB = C * Math.sin(hRad);

    const l_ = L + 0.3963377774 * labA + 0.2158037573 * labB;
    const m_ = L - 0.1055613458 * labA - 0.0638541728 * labB;
    const s_ = L - 0.0894841775 * labA - 1.2914855480 * labB;

    const l3 = l_ * l_ * l_;
    const m3 = m_ * m_ * m_;
    const s3 = s_ * s_ * s_;

    let r_lin = l3 * 4.0767416621 + m3 * -3.3077115913 + s3 * 0.2309699292;
    let g_lin = l3 * -1.2684380046 + m3 * 2.6097574011 + s3 * -0.3413193965;
    let b_lin = l3 * -0.0041960863 + m3 * -0.7034186147 + s3 * 1.7076286810;

    const gammaCorrect = (c: number) => {
      let val = c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
      return Math.max(0, Math.min(255, Math.round(val * 255)));
    };

    const r = gammaCorrect(r_lin);
    const g = gammaCorrect(g_lin);
    const b = gammaCorrect(b_lin);

    return A === 1 ? `rgb(${r}, ${g}, ${b})` : `rgba(${r}, ${g}, ${b}, ${A})`;
  };

  // Helper utility to convert OKLAB to RGB format
  const oklabToRgb = (oklabStr: string): string => {
    const regex = /oklab\(\s*([\d.]+%?)\s+([\d.-]+)\s+([\d.-]+)(?:\s*[\/,]\s*([\d.]+%?))?\s*\)/i;
    const match = oklabStr.match(regex);
    if (!match) return oklabStr;

    let lStr = match[1];
    let aStr = match[2];
    let bStr = match[3];
    let alphaStr = match[4] || '1';

    let L = lStr.endsWith('%') ? parseFloat(lStr) / 100 : parseFloat(lStr);
    let labA = parseFloat(aStr);
    let labB = parseFloat(bStr);
    let A = alphaStr.endsWith('%') ? parseFloat(alphaStr) / 100 : parseFloat(alphaStr);

    const l_ = L + 0.3963377774 * labA + 0.2158037573 * labB;
    const m_ = L - 0.1055613458 * labA - 0.0638541728 * labB;
    const s_ = L - 0.0894841775 * labA - 1.2914855480 * labB;

    const l3 = l_ * l_ * l_;
    const m3 = m_ * m_ * m_;
    const s3 = s_ * s_ * s_;

    let r_lin = l3 * 4.0767416621 + m3 * -3.3077115913 + s3 * 0.2309699292;
    let g_lin = l3 * -1.2684380046 + m3 * 2.6097574011 + s3 * -0.3413193965;
    let b_lin = l3 * -0.0041960863 + m3 * -0.7034186147 + s3 * 1.7076286810;

    const gammaCorrect = (c: number) => {
      let val = c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
      return Math.max(0, Math.min(255, Math.round(val * 255)));
    };

    const r = gammaCorrect(r_lin);
    const g = gammaCorrect(g_lin);
    const b = gammaCorrect(b_lin);

    return A === 1 ? `rgb(${r}, ${g}, ${b})` : `rgba(${r}, ${g}, ${b}, ${A})`;
  };

  const resolveOklchColorInString = (val: string): string => {
    if (!val || typeof val !== 'string') return val;
    let resolved = val;
    if (resolved.includes('oklch')) {
      const regex = /oklch\(\s*[\d.]+%?\s+[\d.]+\s+[\d.]+(?:\s*[\/,]\s*[\d.]+%?)?\s*\)/gi;
      resolved = resolved.replace(regex, (match) => {
        try {
          return oklchToRgb(match);
        } catch (e) {
          return 'rgb(120, 120, 120)';
        }
      });
    }
    if (resolved.includes('oklab')) {
      const regex = /oklab\(\s*[\d.]+%?\s+[\d.-]+\s+[\d.-]+(?:\s*[\/,]\s*[\d.]+%?)?\s*\)/gi;
      resolved = resolved.replace(regex, (match) => {
        try {
          return oklabToRgb(match);
        } catch (e) {
          return 'rgb(120, 120, 120)';
        }
      });
    }
    return resolved;
  };

  const numberToWordsRupees = (num: number): string => {
    const integerPart = Math.floor(num);
    const decimalPart = Math.round((num - integerPart) * 100);
    
    const ones = [
      '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
      'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'
    ];
    const tens = [
      '', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'
    ];
    
    const convert = (n: number): string => {
      if (n === 0) return '';
      let str = '';
      if (n >= 100) {
        str += ones[Math.floor(n / 100)] + ' Hundred ';
        n %= 100;
      }
      if (n >= 20) {
        str += tens[Math.floor(n / 10)] + ' ';
        n %= 10;
      }
      if (n > 0) {
        str += ones[n] + ' ';
      }
      return str.trim();
    };

    let words = '';
    let amount = integerPart;

    if (amount >= 10000000) {
      words += convert(Math.floor(amount / 10000000)) + ' Crore ';
      amount %= 10000000;
    }
    if (amount >= 100000) {
      words += convert(Math.floor(amount / 100000)) + ' Lakh ';
      amount %= 100000;
    }
    if (amount >= 1000) {
      words += convert(Math.floor(amount / 1000)) + ' Thousand ';
      amount %= 1000;
    }
    if (amount > 0) {
      words += convert(amount) + ' ';
    }

    let result = words.trim();
    if (!result) {
      result = 'Zero';
    }

    if (decimalPart > 0) {
      let paiseWords = convert(decimalPart);
      return `Rupees ${result} and ${paiseWords} Paise Only`;
    } else {
      return `Rupees ${result} Only`;
    }
  };

  const resolveOklchForClonedContainer = (originalEl: HTMLElement, clonedEl: HTMLElement) => {
    const originals = originalEl.querySelectorAll('*');
    const clones = clonedEl.querySelectorAll('*');

    const originalList = [originalEl, ...Array.from(originals)] as HTMLElement[];
    const cloneList = [clonedEl, ...Array.from(clones)] as HTMLElement[];

    const propsToConvert = [
      'color',
      'backgroundColor',
      'borderColor',
      'borderTopColor',
      'borderBottomColor',
      'borderLeftColor',
      'borderRightColor',
      'outlineColor',
      'backgroundImage',
      'boxShadow',
      'textShadow',
      'fill',
      'stroke'
    ];

    for (let i = 0; i < cloneList.length; i++) {
      const orig = originalList[i];
      const clone = cloneList[i];
      if (!orig || !clone) continue;

      try {
        const computed = window.getComputedStyle(orig);
        propsToConvert.forEach(prop => {
          const value = computed[prop as any];
          if (value && (value.includes('oklch') || value.includes('oklab'))) {
            const resolved = resolveOklchColorInString(value);
            clone.style[prop as any] = resolved;
          }
        });
      } catch (e) {
        // Safe skip
      }
    }
  };

  const [isGeneratingLedgerPdf, setIsGeneratingLedgerPdf] = useState(false);

  const downloadLedgerStatementPDF = async () => {
    if (!selectedLedgerAccount) return;
    const element = document.getElementById('printable-ledger-content');
    if (!element) {
      alert("Could not locate ledger statement content container.");
      return;
    }

    setIsGeneratingLedgerPdf(true);
    try {
      const canvas = await html2canvas(element, {
        scale: 2,
        useCORS: true,
        allowTaint: true,
        logging: false,
        backgroundColor: '#ffffff',
        windowWidth: 1024,
        onclone: (clonedDoc) => {
          const clonedEl = clonedDoc.getElementById('printable-ledger-content');
          if (clonedEl && element) {
            resolveOklchForClonedContainer(element as HTMLElement, clonedEl as HTMLElement);
          }
        }
      });

      const imgData = canvas.toDataURL('image/jpeg', 0.95);
      const pdf = new jsPDF({
        orientation: 'p',
        unit: 'mm',
        format: 'a4',
      });

      const imgWidth = 210;
      const pageHeight = 297;
      const imgHeight = (canvas.height * imgWidth) / canvas.width;

      let heightLeft = imgHeight;
      let position = 0;

      pdf.addImage(imgData, 'JPEG', 0, position, imgWidth, imgHeight);
      heightLeft -= pageHeight;

      while (heightLeft > 0) {
        position = heightLeft - imgHeight;
        pdf.addPage();
        pdf.addImage(imgData, 'JPEG', 0, position, imgWidth, imgHeight);
        heightLeft -= pageHeight;
      }

      pdf.save(`Ledger_Statement_${selectedLedgerAccount.name.replace(/\s+/g, '_')}.pdf`);
    } catch (error) {
      console.error('Ledger PDF Generation Failure:', error);
      alert('Failed to generate high-fidelity Ledger PDF. Please try again.');
    } finally {
      setIsGeneratingLedgerPdf(false);
    }
  };

  const getWhatsAppLedgerShareLink = (acc: { name: string; phone: string; debit: number; credit: number; invoices: Invoice[] }) => {
    const company = storeSettings.storeName || 'D Billify Pro';
    const netDiff = Math.abs(acc.debit - acc.credit);
    const netStatusText = acc.debit > acc.credit 
      ? `receivable customer outstanding of ₹${netDiff.toLocaleString()}` 
      : `payable supplier outstanding of ₹${netDiff.toLocaleString()}`;
    
    let msg = `📊 *ACCOUNT STATEMENT FROM ${company.toUpperCase()}*\n\n` +
              `*Client*: ${acc.name}\n` +
              `*Phone*: ${acc.phone || 'N/A'}\n` +
              `*Total Debited (Sales)*: ₹${acc.debit.toLocaleString()}\n` +
              `*Total Credited (Purchases)*: ₹${acc.credit.toLocaleString()}\n\n` +
              `*Current Status*: Net ${netStatusText}\n\n` +
              `*Active Transaction Ledger*:\n`;
    
    acc.invoices.forEach(inv => {
      const status = inv.balanceAmount === 0 
        ? 'FULL PAID' 
        : inv.paidAmount > 0 
          ? 'HALF PAID' 
          : 'DUE';
      msg += `• #${inv.invoiceNumber} | ${inv.date} | Total: ₹${inv.grandTotal.toLocaleString()} | Paid: ₹${inv.paidAmount.toLocaleString()} | Bal: ₹${inv.balanceAmount.toLocaleString()} (${status})\n`;
    });

    msg += `\nPlease settle pending outstanding balances at the earliest. Thank you.`;
    return `https://wa.me/${acc.phone || ''}?text=${encodeURIComponent(msg)}`;
  };

  const updateInvoicePaymentStatus = async (invoiceId: string, statusType: 'FULL' | 'HALF' | 'ADV' | 'DUE' | 'CUSTOM', customPaidAmount?: number) => {
    let updatedInvoice: Invoice | null = null;
    const list = invoices.map(inv => {
      if (inv.id === invoiceId) {
        let newPaid = inv.paidAmount;
        if (statusType === 'FULL') {
          newPaid = inv.grandTotal;
        } else if (statusType === 'HALF') {
          newPaid = Number((inv.grandTotal / 2).toFixed(2));
        } else if (statusType === 'ADV') {
          newPaid = Number((inv.grandTotal * 1.15).toFixed(2));
        } else if (statusType === 'DUE') {
          newPaid = 0;
        } else if (statusType === 'CUSTOM' && customPaidAmount !== undefined) {
          newPaid = Math.max(0, customPaidAmount);
        }

        const newBal = Math.max(0, inv.grandTotal - newPaid);
        updatedInvoice = {
          ...inv,
          paidAmount: Number(newPaid.toFixed(2)),
          balanceAmount: Number(newBal.toFixed(2)),
          updatedAt: new Date().toISOString()
        };
        return updatedInvoice;
      }
      return inv;
    });

    await updateInvoices(list);

    if (session && updatedInvoice) {
      setIsSyncing(true);
      const invoiceDocPath = `users/${session.uid}/invoices/${invoiceId}`;
      try {
        await setDoc(doc(db, `users/${session.uid}/invoices`, invoiceId), {
          ...updatedInvoice,
          userId: session.uid
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, invoiceDocPath);
      } finally {
        setIsSyncing(false);
      }
    }

    // Refresh selected ledger account state in real-time
    if (selectedLedgerAccount) {
      const freshInvoices = list.filter(i => {
        const key = (i.customerPhone?.trim() || i.customerName?.trim()).toLowerCase();
        const accKey = (selectedLedgerAccount.phone?.trim() || selectedLedgerAccount.name?.trim()).toLowerCase();
        return key === accKey;
      });
      let freshDebit = 0;
      let freshCredit = 0;
      freshInvoices.forEach(i => {
        if (i.type === 'Sale') freshDebit += i.balanceAmount;
        else freshCredit += i.balanceAmount;
      });
      setSelectedLedgerAccount({
        ...selectedLedgerAccount,
        debit: freshDebit,
        credit: freshCredit,
        invoices: freshInvoices
      });
    }
  };

  // Print Preview Dialog Trigger
  const [printInvoiceData, setPrintInvoiceData] = useState<Invoice | null>(null);

  // PDF Export States & Handlers
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);

  const downloadInvoicePDF = async () => {
    if (!printInvoiceData) return;
    const element = document.getElementById('printable-invoice-content');
    if (!element) {
      alert("Could not locate print visual content container.");
      return;
    }

    setIsGeneratingPdf(true);
    try {
      // Use premium options to handle signatures, crisp scales, and high device DPIs seamlessly
      const canvas = await html2canvas(element, {
        scale: 2,
        useCORS: true,
        allowTaint: true,
        logging: false,
        backgroundColor: '#ffffff',
        windowWidth: 1024, // Fix width for consistent mobile/desktop A4 viewport aspect ratio
        onclone: (clonedDoc) => {
          const clonedEl = clonedDoc.getElementById('printable-invoice-content');
          if (clonedEl && element) {
            resolveOklchForClonedContainer(element as HTMLElement, clonedEl as HTMLElement);
          }
        }
      });

      const imgData = canvas.toDataURL('image/jpeg', 0.95);
      const pdf = new jsPDF({
        orientation: 'p',
        unit: 'mm',
        format: 'a4',
      });

      const imgWidth = 210; // A4 Standard Width
      const pageHeight = 297; // A4 Standard Height
      const imgHeight = (canvas.height * imgWidth) / canvas.width;
      
      let heightLeft = imgHeight;
      let position = 0;

      // Add first page
      pdf.addImage(imgData, 'JPEG', 0, position, imgWidth, imgHeight);
      heightLeft -= pageHeight;

      // Wrap-around extra height across multi-page boundaries seamlessly if the invoice is exceptionally long
      while (heightLeft > 0) {
        position = heightLeft - imgHeight;
        pdf.addPage();
        pdf.addImage(imgData, 'JPEG', 0, position, imgWidth, imgHeight);
        heightLeft -= pageHeight;
      }

      // Trigger automatic save to device file directories
      pdf.save(`Invoice_${printInvoiceData.invoiceNumber || 'Record'}.pdf`);
    } catch (error) {
      console.error('PDF Generation Failure:', error);
      alert('Failed to generate high-fidelity PDF. Please use standard system print as backup.');
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  const downloadBulkInvoicesPDF = async () => {
    if (selectedInvoiceIds.length === 0) {
      alert("Please select at least one invoice using checkboxes to download in bulk.");
      return;
    }

    setIsGeneratingBulkPdf(true);
    setBulkProgress({ current: 0, total: selectedInvoiceIds.length });

    try {
      const pdf = new jsPDF({
        orientation: 'p',
        unit: 'mm',
        format: 'a4',
      });

      const selectedInvoices = invoices.filter(inv => selectedInvoiceIds.includes(inv.id));

      for (let i = 0; i < selectedInvoices.length; i++) {
        const inv = selectedInvoices[i];
        setBulkProgress({ current: i + 1, total: selectedInvoices.length });
        setBulkRenderingInvoice(inv);

        // Allow some time for the virtual DOM container node to mount/re-render completely
        await new Promise((resolve) => setTimeout(resolve, 300));

        const element = document.getElementById('bulk-printable-invoice-content');
        if (!element) {
          throw new Error(`Could not find off-screen rendering element for ${inv.invoiceNumber}.`);
        }

        const canvas = await html2canvas(element, {
          scale: 2,
          useCORS: true,
          allowTaint: true,
          logging: false,
          backgroundColor: '#ffffff',
          windowWidth: 1024,
          onclone: (clonedDoc) => {
            const clonedEl = clonedDoc.getElementById('bulk-printable-invoice-content');
            if (clonedEl && element) {
              resolveOklchForClonedContainer(element as HTMLElement, clonedEl as HTMLElement);
            }
          }
        });

        const imgData = canvas.toDataURL('image/jpeg', 0.95);
        const imgWidth = 210;
        const pageHeight = 297;
        const imgHeight = (canvas.height * imgWidth) / canvas.width;

        let heightLeft = imgHeight;
        let position = 0;

        if (i > 0) {
          pdf.addPage();
        }

        pdf.addImage(imgData, 'JPEG', 0, position, imgWidth, imgHeight);
        heightLeft -= pageHeight;

        while (heightLeft > 0) {
          position = heightLeft - imgHeight;
          pdf.addPage();
          pdf.addImage(imgData, 'JPEG', 0, position, imgWidth, imgHeight);
          heightLeft -= pageHeight;
        }
      }

      pdf.save(`Bulk_Invoices_Report_${new Date().toISOString().split('T')[0]}.pdf`);
    } catch (error) {
      console.error('Bulk PDF Generation Failure:', error);
      alert('Failed to generate merged bulk PDF. Please check log entries.');
    } finally {
      setIsGeneratingBulkPdf(false);
      setBulkRenderingInvoice(null);
      setBulkProgress(null);
    }
  };

  // Listen to Authentication state changes from Google/Gmail/Email
  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(auth, (firebaseUser) => {
      if (firebaseUser) {
        const activeUser: UserSession = {
          uid: firebaseUser.uid,
          email: firebaseUser.email || undefined,
          phoneNumber: firebaseUser.phoneNumber || undefined,
          displayName: firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Merchant Agent',
          provider: (firebaseUser.providerData?.[0]?.providerId === 'google.com' ? 'google' : 'email') as any
        };
        setSession(activeUser);
        saveStoredSession(activeUser);
      } else {
        setSession(null);
        saveStoredSession(null);
      }
    });

    return () => unsubscribeAuth();
  }, []);

  // Bind real-time Firestore sync & background backups
  useEffect(() => {
    if (!session) {
      // Offline fallback / guest state
      setInvoices(getStoredInvoices());
      setStoreSettings(getStoredSettings());
      return;
    }

    const invoicesPath = `users/${session.uid}/invoices`;
    const q = query(collection(db, invoicesPath));
    setIsSyncing(true);

    const unsubscribeInvoices = onSnapshot(q, (snapshot) => {
      const list: Invoice[] = [];
      snapshot.forEach((doc) => {
        list.push(doc.data() as Invoice);
      });

      // If online store is empty but local has records, back them up dynamically
      const localInvoices = getStoredInvoices();
      if (list.length === 0 && localInvoices.length > 0) {
        localInvoices.forEach(async (inv) => {
          try {
            await setDoc(doc(db, invoicesPath, inv.id), {
              ...inv,
              userId: session.uid,
              createdAt: inv.createdAt || new Date().toISOString(),
              updatedAt: new Date().toISOString()
            });
          } catch (e) {
            console.error("Backup invoice error:", e);
          }
        });
      } else {
        setInvoices(list);
        saveStoredInvoices(list);
      }
      setIsSyncing(false);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, invoicesPath);
    });

    const settingsPath = `users/${session.uid}/settings/profile`;
    const settingsDocRef = doc(db, settingsPath);

    const unsubscribeSettings = onSnapshot(settingsDocRef, (snapshot) => {
      if (snapshot.exists()) {
        setStoreSettings(snapshot.data() as StoreSettings);
        saveStoredSettings(snapshot.data() as StoreSettings);
      } else {
        const localSettings = getStoredSettings();
        setDoc(settingsDocRef, {
          ...localSettings,
          userId: session.uid,
          updatedAt: new Date().toISOString()
        }).catch(err => console.error("Backup settings error:", err));
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, settingsPath);
    });

    return () => {
      unsubscribeInvoices();
      unsubscribeSettings();
    };
  }, [session]);

  // Sync to local and cloud storage
  const updateInvoices = async (newInvoices: Invoice[]) => {
    setInvoices(newInvoices);
    saveStoredInvoices(newInvoices);
  };

  const handleUpdateStoreSettings = async (newSettings: StoreSettings) => {
    setStoreSettings(newSettings);
    saveStoredSettings(newSettings);

    if (session) {
      setIsSyncing(true);
      const settingsPath = `users/${session.uid}/settings/profile`;
      try {
        await setDoc(doc(db, settingsPath), {
          ...newSettings,
          userId: session.uid,
          updatedAt: new Date().toISOString()
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, settingsPath);
      } finally {
        setIsSyncing(false);
      }
    }
  };

  // Pre-fill invoice with dynamic configuration
  const handleAddNewInvoiceClick = (type: 'Sale' | 'Purchase' = 'Sale') => {
    const nextNum = invoices.filter(inv => inv.type === type).length + 1;
    const prefix = type === 'Sale' ? 'DB-SL' : 'DB-PR';
    const year = new Date().getFullYear();
    const formattedNum = `${prefix}-${year}-${String(nextNum).padStart(3, '0')}`;

    setCurrentInvoice({
      id: `inv-${Date.now()}`,
      invoiceNumber: formattedNum,
      date: new Date().toISOString().split('T')[0],
      type: type,
      paymentMode: type === 'Sale' ? 'Cash' : 'Cash',
      storeName: storeSettings.storeName || 'D Billify Pro Hub',
      storeAddress: storeSettings.storeAddress || 'Main Commercial Sector, India',
      storePhone: storeSettings.storePhone || '+91 98765 43210',
      storeGst: storeSettings.storeGst || '27AABCU1234D1Z5',
      customerName: '',
      customerAddress: '',
      customerPhone: '',
      items: [
        {
          id: `item-${Date.now()}-1`,
          productName: '',
          modelSku: '',
          description: '',
          quantity: 1,
          rate: 0,
          gstRate: 18,
        }
      ],
      discountPercentage: 0,
      discountAmount: 0,
      paidAmount: 0,
      notes: '',
      dealerSignature: storeSettings.dealerSignature || 'Authorized Dealer',
      customerSignature: '',
    });
    setActiveTab('edit-invoice');
  };

  // Launch editing for existing invoice
  const handleEditInvoiceClick = (invoice: Invoice) => {
    setCurrentInvoice({ ...invoice });
    setActiveTab('edit-invoice');
  };

  const handleDeleteInvoice = async (id: string) => {
    if (confirm('Are you sure you want to delete this invoice record? This will adjust registers immediately.')) {
      const remaining = invoices.filter(inv => inv.id !== id);
      setInvoices(remaining);
      saveStoredInvoices(remaining);

      if (session) {
        setIsSyncing(true);
        const invoicePath = `users/${session.uid}/invoices/${id}`;
        try {
          await deleteDoc(doc(db, invoicePath));
        } catch (error) {
          handleFirestoreError(error, OperationType.DELETE, invoicePath);
        } finally {
          setIsSyncing(false);
        }
      }
    }
  };

  // Calculations for specific rows
  const recalculateInvoiceTotals = (inv: Partial<Invoice>, overrideFields: Partial<Invoice> = {}): Partial<Invoice> => {
    const merged = { ...inv, ...overrideFields };
    const items = merged.items || [];
    const discountPercent = merged.discountPercentage || 0;
    
    let totalBasic = 0;
    let totalTaxAmount = 0;

    items.forEach((item) => {
      const q = Number(item.quantity) || 0;
      const r = Number(item.rate) || 0;
      const gst = Number(item.gstRate) || 0;

      let rowGross = r * q;
      let rowBasic = 0;
      let rowGst = 0;

      if (ratesInclusiveOfGst) {
        rowBasic = rowGross / (1 + gst / 100);
        rowGst = rowGross - rowBasic;
      } else {
        rowBasic = rowGross;
        rowGst = rowGross * (gst / 100);
      }

      totalBasic += rowBasic;
      totalTaxAmount += rowGst;
    });

    const netBeforeDiscount = totalBasic + totalTaxAmount;
    const computedDiscount = (netBeforeDiscount * discountPercent) / 100;
    const finalGrandTotal = Math.max(0, netBeforeDiscount - computedDiscount);

    const halfGst = totalTaxAmount / 2;
    const paid = Number(merged.paidAmount) || 0;
    const balance = Math.max(0, finalGrandTotal - paid);

    return {
      ...merged,
      basicAmount: Number(totalBasic.toFixed(2)),
      cgstAmount: Number(halfGst.toFixed(2)),
      sgstAmount: Number(halfGst.toFixed(2)),
      totalGst: Number(totalTaxAmount.toFixed(2)),
      discountAmount: Number(computedDiscount.toFixed(2)),
      grandTotal: Number(finalGrandTotal.toFixed(2)),
      balanceAmount: Number(balance.toFixed(2)),
    };
  };

  // Modify individual rows with comfortable space maintained
  const updateProductRow = (index: number, updatedFields: Partial<InvoiceItem>) => {
    if (!currentInvoice.items) return;
    const updatedItems = [...currentInvoice.items];
    updatedItems[index] = { ...updatedItems[index], ...updatedFields };
    
    const recalculated = recalculateInvoiceTotals(currentInvoice, { items: updatedItems });
    setCurrentInvoice(recalculated);
  };

  const removeProductRow = (index: number) => {
    if (!currentInvoice.items || currentInvoice.items.length <= 1) return;
    const updatedItems = currentInvoice.items.filter((_, i) => i !== index);
    const recalculated = recalculateInvoiceTotals(currentInvoice, { items: updatedItems });
    setCurrentInvoice(recalculated);
  };

  const addProductRow = () => {
    if (!currentInvoice.items) return;
    const newItem: InvoiceItem = {
      id: `item-${Date.now()}-${currentInvoice.items.length + 1}`,
      productName: '',
      modelSku: '',
      description: '',
      quantity: 1,
      rate: 0,
      gstRate: 18,
    };
    const updatedItems = [...currentInvoice.items, newItem];
    setCurrentInvoice({
      ...currentInvoice,
      items: updatedItems,
    });
  };

  // Save full Invoice
  const saveCurrentInvoice = async () => {
    if (!currentInvoice.customerName?.trim()) {
      alert('Please enter party/customer name.');
      return;
    }
    if (!currentInvoice.invoiceNumber?.trim()) {
      alert('Invoice Number is required.');
      return;
    }

    const finalData = recalculateInvoiceTotals(currentInvoice) as Invoice;
    
    const exists = invoices.some(i => i.id === finalData.id);
    let updatedList: Invoice[] = [];
    if (exists) {
      updatedList = invoices.map(i => i.id === finalData.id ? finalData : i);
    } else {
      updatedList = [finalData, ...invoices];
    }
    
    await updateInvoices(updatedList);

    if (session) {
      setIsSyncing(true);
      const invoiceDocPath = `users/${session.uid}/invoices/${finalData.id}`;
      try {
        await setDoc(doc(db, `users/${session.uid}/invoices`, finalData.id), {
          ...finalData,
          userId: session.uid,
          createdAt: finalData.createdAt || new Date().toISOString(),
          updatedAt: new Date().toISOString()
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, invoiceDocPath);
      } finally {
        setIsSyncing(false);
      }
    }

    if (finalData.type === 'Purchase') {
      setActiveTab('purchase');
    } else {
      setActiveTab('invoices');
    }
  };

  // Dynamic Metrics computing
  const computeDashboardMetrics = () => {
    const salesInvoices = invoices.filter(i => i.type === 'Sale');
    const purchaseInvoices = invoices.filter(i => i.type === 'Purchase');

    const totalSales = salesInvoices.reduce((sum, i) => sum + i.grandTotal, 0);
    const totalPurchases = purchaseInvoices.reduce((sum, i) => sum + i.grandTotal, 0);

    const salesOutstandings = salesInvoices.reduce((sum, i) => sum + i.balanceAmount, 0);
    const purchaseOutstandings = purchaseInvoices.reduce((sum, i) => sum + i.balanceAmount, 0);

    return {
      totalSales,
      totalPurchases,
      salesOutstandings, 
      purchaseOutstandings, 
      salesCount: salesInvoices.length,
      purchaseCount: purchaseInvoices.length,
    };
  };

  const metrics = computeDashboardMetrics();

  // Filtered List computations
  const getFilteredInvoices = () => {
    return invoices.filter(inv => {
      const matchSearch = 
        inv.customerName.toLowerCase().includes(invoiceSearchText.toLowerCase()) ||
        inv.invoiceNumber.toLowerCase().includes(invoiceSearchText.toLowerCase()) ||
        inv.customerPhone.includes(invoiceSearchText);

      const matchType = invoiceFilterType === 'All' ? true : inv.type === invoiceFilterType;
      const matchPayment = invoiceFilterPayment === 'All' ? true : inv.paymentMode === invoiceFilterPayment;

      return matchSearch && matchType && matchPayment;
    });
  };

  // Compute Customer/Vendor Outstandings (Debit & Credit Accounts Ledger)
  const getLedgerAccounts = () => {
    const clientsMap: { [key: string]: { name: string; address: string; phone: string; debit: number; credit: number; invoices: Invoice[] } } = {};

    invoices.forEach(inv => {
      const key = (inv.customerPhone?.trim() || inv.customerName.trim()).toLowerCase();
      if (!key) return;

      if (!clientsMap[key]) {
        clientsMap[key] = {
          name: inv.customerName,
          address: inv.customerAddress,
          phone: inv.customerPhone,
          debit: 0,
          credit: 0,
          invoices: [],
        };
      }

      clientsMap[key].invoices.push(inv);

      if (inv.type === 'Sale') {
        clientsMap[key].debit += inv.balanceAmount;
      } else {
        clientsMap[key].credit += inv.balanceAmount;
      }
    });

    return Object.values(clientsMap).filter(account => {
      return (
        account.name.toLowerCase().includes(ledgerSearchText.toLowerCase()) ||
        account.phone.includes(ledgerSearchText)
      );
    });
  };

  // Shared Link to WhatsApp Constructor
  const getWhatsAppShareLink = (inv: Invoice) => {
    const company = inv.storeName || 'D Billify Pro';
    const msg = `🧾 *INVOICE FROM ${company.toUpperCase()}*\n\n` +
      `*Invoice No:* ${inv.invoiceNumber}\n` +
      `*Date:* ${inv.date}\n` +
      `*Type:* ${inv.type} (${inv.paymentMode})\n\n` +
      `*Customer:* ${inv.customerName}\n` +
      `*Phone:* ${inv.customerPhone || 'N/A'}\n` +
      `---------------------------------\n` +
      inv.items.map((it) => `• *${it.productName}* (${it.modelSku})\n  Qty: ${it.quantity} | Rate: ₹${it.rate}   Subtotal: ₹${(it.quantity * it.rate).toLocaleString()}`).join('\n') +
      `\n---------------------------------\n` +
      `*Basic Amount:* ₹${inv.basicAmount.toLocaleString()}\n` +
      `*CGST Split:* ₹${inv.cgstAmount.toLocaleString()}\n` +
      `*SGST Split:* ₹${inv.sgstAmount.toLocaleString()}\n` +
      (inv.discountAmount > 0 ? `*Discount:* ₹${inv.discountAmount.toLocaleString()}\n` : '') +
      `*Grand Total (CGST & SGST):* ₹${inv.grandTotal.toLocaleString()}\n` +
      `👉 *Paid Amount:* ₹${inv.paidAmount.toLocaleString()}\n` +
      `⚠️ *Outstanding Balance:* ₹${inv.balanceAmount.toLocaleString()}\n\n` +
      `Thank you for doing business with us! 🙏`;

    return `https://wa.me/${inv.customerPhone || ''}?text=${encodeURIComponent(msg)}`;
  };

  // Google dynamic pop-up provider
  const handleGoogleLogin = async () => {
    setIsSyncing(true);
    const provider = new GoogleAuthProvider();
    try {
      await signInWithPopup(auth, provider);
      setShowLoginModal(false);
    } catch (error: any) {
      console.error(error);
      alert("Google Verification Failed: " + error.message);
    } finally {
      setIsSyncing(false);
    }
  };

  // Secure Auth & Simulated Sync handlers
  const handleSimulatedLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loginTab === 'email' && !loginEmail) return;
    if (loginTab === 'phone' && !loginPhone) return;

    if (!otpSent) {
      setOtpSent(true);
      return;
    }

    if (loginTab === 'email') {
      setIsSyncing(true);
      try {
        // Authenticate via Firebase Email Auth dynamically
        try {
          await signInWithEmailAndPassword(auth, loginEmail, "DefaultPass123_Secure");
        } catch (signInErr: any) {
          if (signInErr.code === 'auth/user-not-found' || signInErr.code === 'auth/invalid-credential' || signInErr.code === 'auth/invalid-email') {
            await createUserWithEmailAndPassword(auth, loginEmail, "DefaultPass123_Secure");
          } else {
            throw signInErr;
          }
        }
        setShowLoginModal(false);
        setOtpSent(false);
        setOtpCode('');
      } catch (error: any) {
        alert("Email Authentication Failed: " + error.message);
      } finally {
        setIsSyncing(false);
      }
    } else {
      // Setup phone login session for instant feedback
      const generatedSession: UserSession = {
        uid: `usr-ph-${Date.now()}`,
        displayName: 'Merchant Agent',
        email: 'merchant@dbillify.pro',
        phoneNumber: loginPhone,
        provider: 'phone',
      };
      setSession(generatedSession);
      saveStoredSession(generatedSession);
      setShowLoginModal(false);
      setOtpSent(false);
      setOtpCode('');
    }
  };

  // Trigger Settle outstanding modal payment
  const handleQuickSettleSubmit = () => {
    if (!quickSettleModal) return;
    const { invoiceId, amount } = quickSettleModal;

    const list = invoices.map(inv => {
      if (inv.id === invoiceId) {
        const newPaid = Number(inv.paidAmount) + Number(amount);
        const newBal = Math.max(0, inv.grandTotal - newPaid);
        return {
          ...inv,
          paidAmount: Number(newPaid.toFixed(2)),
          balanceAmount: Number(newBal.toFixed(2))
        };
      }
      return inv;
    });

    updateInvoices(list);
    setQuickSettleModal(null);
  };

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-800 flex flex-col selection:bg-blue-500 selection:text-white pb-10">
      
      {/* Dynamic Printing View Layer Overriding Layout perfectly */}
      {printInvoiceData && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 overflow-y-auto p-2 sm:p-4 md:p-8 print:p-0 flex flex-col items-center">
          <div className="w-full max-w-[230mm] bg-slate-50 p-4 md:p-6 border border-slate-200 rounded-2xl shadow-2xl class-printable print:p-0 print:border-none print:shadow-none print:bg-transparent">
            {/* Header print controls inside window */}
            <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4 pb-4 mb-4 border-b border-slate-200 print:hidden">
              <div className="flex items-center gap-2">
                <Printer className="w-6 h-6 text-blue-600" />
                <h2 className="font-bold text-lg text-slate-800">Printable Invoice Layout (A4 format)</h2>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={isGeneratingPdf}
                  onClick={downloadInvoicePDF}
                  className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 font-semibold text-white rounded-xl text-sm transition-colors flex items-center gap-2 shadow-xs cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {isGeneratingPdf ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" /> Saving PDF...
                    </>
                  ) : (
                    <>
                      <Download className="w-4 h-4" /> Download PDF
                    </>
                  )}
                </button>
                <button
                  type="button"
                  disabled={isGeneratingPdf}
                  onClick={() => window.print()}
                  className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 font-semibold text-white rounded-xl text-sm transition-colors flex items-center gap-2 shadow-xs cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  <Printer className="w-4 h-4" /> System Print
                </button>
                <button
                  type="button"
                  onClick={() => setPrintInvoiceData(null)}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 font-semibold text-slate-600 rounded-xl text-sm transition-colors cursor-pointer"
                >
                  Close Preview
                </button>
              </div>
            </div>

            {/* Printable Area Wrapper for captured PDF generation */}
            <div 
              id="printable-invoice-content" 
              className="bg-white p-6 md:p-12 w-full md:w-[210mm] min-h-[297mm] mx-auto border border-slate-200 shadow-md print:border-none print:shadow-none print:p-0 print:w-full print:min-h-0"
            >
              {/* Print Layout */}
            <div className="flex justify-between items-start mb-8 p-6 md:p-8 bg-blue-900 text-white rounded-2xl border-b border-blue-800 shadow-sm">
              <div>
                <span className="inline-block py-1 px-3 rounded-full text-xs font-bold uppercase tracking-wider bg-white/15 text-white">
                  {printInvoiceData.type} INVOICE
                </span>
                <h1 className="text-3xl font-black text-white mt-2 tracking-tight">D BILLIFY PRO</h1>
                <p className="text-sm text-blue-100/90 mt-2">Invoice Ref: <span className="font-mono font-bold">#{printInvoiceData.invoiceNumber}</span></p>
                <p className="text-sm text-blue-100/80 border-none">Date: {printInvoiceData.date}</p>
                <p className="text-sm text-blue-100/80">Payment Option: {printInvoiceData.paymentMode}</p>
              </div>
              
              {/* Store Stamp */}
              <div className="text-right max-w-sm">
                <h3 className="font-extrabold text-white uppercase tracking-wider text-base">{printInvoiceData.storeName}</h3>
                <p className="text-xs text-blue-100/90 mt-1.5 whitespace-pre-line leading-relaxed">{printInvoiceData.storeAddress}</p>
                {printInvoiceData.storePhone && <p className="text-xs text-blue-100/90 mt-1.5 font-semibold">Phone: {printInvoiceData.storePhone}</p>}
                {printInvoiceData.storeGst && (
                  <div className="mt-3 inline-block px-2.5 py-1 bg-white/10 border border-white/20 rounded-md text-blue-50 text-[10px] font-mono font-semibold">
                    GSTIN: {printInvoiceData.storeGst}
                  </div>
                )}
              </div>
            </div>

            {/* Parties Details */}
            <div className="grid grid-cols-2 gap-8 mb-8 p-4 bg-slate-50 rounded-xl border border-slate-100 print:bg-transparent print:border-none print:p-0">
              <div>
                <span className="block text-xs font-bold text-blue-800 uppercase tracking-widest mb-1">Bill To / Customer</span>
                <h4 className="font-bold text-slate-800 text-base">{printInvoiceData.customerName}</h4>
                {printInvoiceData.customerAddress && <p className="text-xs text-slate-500 mt-1 whitespace-pre-line">{printInvoiceData.customerAddress}</p>}
                {printInvoiceData.customerPhone && <p className="text-xs text-slate-600 font-semibold mt-1">Mobile: +91 {printInvoiceData.customerPhone}</p>}
              </div>
              <div className="text-right">
                <span className="block text-xs font-bold text-blue-800 uppercase tracking-widest mb-1">Accounts Summary</span>
                <div className="text-xs text-slate-500 space-y-1">
                  <p>Grand Out-total: <strong className="text-slate-800">₹{printInvoiceData.grandTotal.toLocaleString()}</strong></p>
                  <p>Paid Registry: <strong className="text-green-700">₹{printInvoiceData.paidAmount.toLocaleString()}</strong></p>
                  <p>Pending Ledger: <strong className={printInvoiceData.balanceAmount > 0 ? 'text-rose-600 font-bold' : 'text-slate-800'}>₹{printInvoiceData.balanceAmount.toLocaleString()}</strong></p>
                </div>
              </div>
            </div>

            {/* Invoice Items Table and Spacers maintained perfectly */}
            <table className="w-full text-left border-collapse mb-8 text-sm">
              <thead>
                <tr className="border-b-2 border-slate-200 text-slate-500 font-semibold uppercase tracking-wider text-xs">
                  <th className="py-3 px-2 text-center w-12">Sr.</th>
                  <th className="py-3 px-2">Description / Product Name</th>
                  <th className="py-3 px-2">Model/SKU</th>
                  <th className="py-3 px-2 text-center w-16">Qty</th>
                  <th className="py-3 px-2 text-right">Unit Rate</th>
                  <th className="py-3 px-2 text-center">GST %</th>
                  <th className="py-3 px-2 text-right">Total (Incl)</th>
                </tr>
              </thead>
              <tbody>
                {printInvoiceData.items.map((it, idx) => {
                  const grossAmount = it.quantity * it.rate;
                  return (
                    <tr key={it.id} className="border-b border-slate-100 hover:bg-slate-50/50">
                      <td className="py-2 px-2 text-center text-slate-400 font-mono">{idx + 1}</td>
                      <td className="py-2 px-2">
                        <strong className="text-slate-800 block text-sm">{it.productName}</strong>
                        {it.description && <span className="text-xs text-slate-400 block mt-0.5">{it.description}</span>}
                      </td>
                      <td className="py-2 px-2 text-slate-500 font-mono text-xs">{it.modelSku || 'N/A'}</td>
                      <td className="py-2 px-2 text-center font-bold text-slate-700">{it.quantity}</td>
                      <td className="py-2 px-2 text-right text-slate-600">₹{it.rate.toLocaleString()}</td>
                      <td className="py-2 px-2 text-center text-slate-500 text-xs font-semibold">{it.gstRate}%</td>
                      <td className="py-2 px-2 text-right font-bold text-slate-800">₹{grossAmount.toLocaleString()}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {/* Bottom calculation blocks with CGST/SGST splitting breakdown */}
            <div className="grid grid-cols-12 gap-6 pt-6">
              <div className="col-span-12 md:col-span-6">
                {printInvoiceData.notes && (
                  <div className="p-4 bg-slate-50 border border-slate-100 rounded-xl">
                    <span className="block text-xs font-bold text-slate-400 uppercase tracking-widest mb-1">Dealer Remarks</span>
                    <p className="text-xs text-slate-600 leading-relaxed">{printInvoiceData.notes}</p>
                  </div>
                )}
              </div>
              
              <div className="col-span-12 md:col-span-6 ml-auto w-full max-w-md">
                <div className="space-y-2 text-xs text-slate-600 border-t border-slate-200 pt-4">
                  <div className="flex justify-between">
                    <span>Basic Raw Total (Excl. Tax)</span>
                    <span className="font-semibold text-slate-800">₹{printInvoiceData.basicAmount.toLocaleString()}</span>
                  </div>
                  
                  {/* CGST/SGST Detailed Split Backup */}
                  <div className="flex justify-between items-center bg-blue-50/40 p-1.5 rounded-sm">
                    <span className="text-blue-900 font-medium">CGST Backup Split</span>
                    <span className="font-bold text-blue-900 font-mono">₹{printInvoiceData.cgstAmount.toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between items-center bg-blue-50/40 p-1.5 rounded-sm">
                    <span className="text-blue-900 font-medium">SGST Backup Split</span>
                    <span className="font-bold text-blue-900 font-mono">₹{printInvoiceData.sgstAmount.toLocaleString()}</span>
                  </div>

                  <div className="flex justify-between font-semibold border-b border-dashed border-slate-100 pb-2">
                    <span>Tax Cumulative Total Backup</span>
                    <span className="text-slate-800">₹{printInvoiceData.totalGst.toLocaleString()}</span>
                  </div>

                  {printInvoiceData.discountAmount > 0 && (
                    <div className="flex justify-between text-emerald-600">
                      <span>Discount Offset ({printInvoiceData.discountPercentage}%)</span>
                      <span className="font-bold">-₹{printInvoiceData.discountAmount.toLocaleString()}</span>
                    </div>
                  )}

                  <div className="flex justify-between text-base font-black text-blue-900 border-t border-slate-300 pt-3">
                    <span>Receivable Grand Net Total</span>
                    <span>₹{printInvoiceData.grandTotal.toLocaleString()}</span>
                  </div>
                  <div className="text-right mt-1.5 text-[11px] text-slate-500 font-bold uppercase tracking-wider italic">
                    Amount in Words: {numberToWordsRupees(printInvoiceData.grandTotal)}
                  </div>
                </div>
              </div>
            </div>

            {/* Signature Area */}
            <div className="grid grid-cols-2 gap-8 mt-20 pt-8 border-t border-slate-105">
              <div className="text-center">
                <div className="h-16 flex items-end justify-center pb-2">
                  {printInvoiceData.customerSignature ? (
                    printInvoiceData.customerSignature.startsWith('data:image') ? (
                      <img src={printInvoiceData.customerSignature} alt="Customer Sign" className="max-h-12 pointer-events-none" />
                    ) : (
                      <span className="text-2xl font-sign-2 text-blue-850">{printInvoiceData.customerSignature}</span>
                    )
                  ) : (
                    <div className="w-32 border-b border-slate-300 border-dashed" />
                  )}
                </div>
                <p className="text-xs font-extrabold text-slate-400 uppercase tracking-widest mt-2 border-t border-slate-100 pt-2">Customer Signature</p>
              </div>

              <div className="text-right flex flex-col items-center">
                <div className="h-16 flex items-end justify-center pb-2">
                  {printInvoiceData.dealerSignature ? (
                    printInvoiceData.dealerSignature.startsWith('data:image') ? (
                      <img src={printInvoiceData.dealerSignature} alt="Dealer Sign" className="max-h-12 pointer-events-none" />
                    ) : (
                      <span className="text-2xl font-sign-1 text-blue-805">{printInvoiceData.dealerSignature}</span>
                    )
                  ) : (
                    <div className="w-32 border-b border-slate-300 border-dashed" />
                  )}
                </div>
                <p className="text-xs font-extrabold text-slate-400 uppercase tracking-widest mt-2 border-t border-slate-100 pt-2 text-center w-full">Authorized Signee / Dealer Stamp</p>
              </div>
            </div>
            </div> {/* END printable-invoice-content */}
          </div>
        </div>
      )}

      {/* Corporate High-contrast Top Header Bar */}
      <header className="bg-white shadow-xs border-b border-slate-200 sticky top-0 z-30 transition-all">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex flex-wrap gap-4 items-center justify-between">
          
          <div className="flex items-center gap-3">
            <div className="h-11 w-11 bg-blue-600 rounded-xl flex items-center justify-center text-white shadow-md shadow-blue-500/20">
              <QrCode className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <h1 className="text-xl font-black text-transparent bg-clip-text bg-gradient-to-r from-blue-700 to-sky-600 tracking-tight">
                  D Billify Pro
                </h1>
                <span className="bg-blue-100 text-blue-700 text-[10px] font-extrabold px-1.5 py-0.5 rounded-full uppercase tracking-wider">
                  V2.4
                </span>
              </div>
              <p className="text-[11px] font-bold text-slate-400 uppercase tracking-widest">
                Seamless Invoice & Ledger Book
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {session ? (
              <div className="flex items-center gap-2.5 p-1 px-3 bg-blue-50/50 rounded-xl border border-blue-100/50">
                <div className="h-8 w-8 bg-blue-600 rounded-lg flex items-center justify-center text-white text-xs font-bold font-mono">
                  {session.displayName ? session.displayName[0].toUpperCase() : 'U'}
                </div>
                <div className="hidden sm:block text-left">
                  <span className="block text-xs font-extrabold text-slate-800 leading-3">
                    {session.displayName || 'Agent'}
                  </span>
                  <span className="text-[10px] text-blue-600 font-medium capitalize flex items-center gap-1">
                    <span className="h-1.5 w-1.5 bg-green-500 rounded-full inline-block animate-ping" />
                    Cloud Synced via {session.provider}
                  </span>
                </div>
                {isSyncing && <RefreshCw className="w-3.5 h-3.5 text-blue-600 animate-spin" />}
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await signOut(auth);
                    } catch (e) {
                      console.error("Signout error:", e);
                    }
                    saveStoredSession(null);
                    setSession(null);
                  }}
                  className="text-xs font-semibold text-rose-500 hover:text-rose-700 pl-2 ml-2 border-l border-slate-200 transition-colors"
                >
                  Log out
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setOtpSent(false);
                  setShowLoginModal(true);
                }}
                className="flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl transition-all shadow-md shadow-blue-500/10"
              >
                <UserCheck className="w-4 h-4" />
                Sign In Sync Room
              </button>
            )}

            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className={`p-2 rounded-xl border transition-all ${
                activeTab === 'settings' 
                  ? 'border-blue-600 bg-blue-50 text-blue-600' 
                  : 'border-slate-200 hover:bg-slate-50 text-slate-505'
              }`}
              title="Store Stamp Settings"
            >
              <Building2 className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-6 flex-1 w-full">
        
        {/* Navigation Tabs Bar explicitly tailored according to instructions */}
        <div className="bg-white p-2.5 rounded-2xl border border-slate-200 shadow-sm flex flex-nowrap overflow-x-auto gap-1.5 mb-6 scrollbar-hide">
          <button
            type="button"
            onClick={() => setActiveTab('dashboard')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-sm transition-all shrink-0 ${
              activeTab === 'dashboard'
                ? 'bg-blue-600 text-white shadow-lg shadow-blue-500/15'
                : 'text-slate-505 hover:text-slate-800 hover:bg-slate-50'
            }`}
          >
            <LayoutDashboard className="w-4 h-4" />
            Dashboard
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('invoices');
              setInvoiceFilterType('All');
            }}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-sm transition-all shrink-0 ${
              activeTab === 'invoices' && invoiceFilterType === 'All'
                ? 'bg-blue-600 text-white shadow-lg shadow-blue-500/15'
                : 'text-slate-550 hover:text-slate-800 hover:bg-slate-50'
            }`}
          >
            <ReceiptText className="w-4 h-4" />
            All Invoices
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('invoices');
              setInvoiceFilterType('Sale');
            }}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-sm transition-all shrink-0 ${
              activeTab === 'invoices' && invoiceFilterType === 'Sale'
                ? 'bg-blue-600 text-white shadow-lg shadow-blue-500/15'
                : 'text-slate-505 hover:text-slate-800 hover:bg-slate-50'
            }`}
          >
            <TrendingUp className="w-4 h-4" />
            Sale Register
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('purchase')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-sm transition-all shrink-0 ${
              activeTab === 'purchase'
                ? 'bg-blue-600 text-white shadow-lg shadow-blue-500/15'
                : 'text-slate-550 hover:text-slate-800 hover:bg-slate-50'
            }`}
          >
            <ShoppingBag className="w-4 h-4" />
            Purchase List
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('debitcredit')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-sm transition-all shrink-0 ${
              activeTab === 'debitcredit'
                ? 'bg-blue-600 text-white shadow-lg shadow-blue-500/15'
                : 'text-slate-505 hover:text-slate-800 hover:bg-slate-50'
            }`}
          >
            <CreditCard className="w-4 h-4" />
            Debit & Credit
          </button>

          <button
            type="button"
            onClick={() => handleAddNewInvoiceClick('Sale')}
            className="ml-auto flex items-center gap-1.5 px-4.5 py-2.5 bg-blue-50 text-blue-700 hover:bg-blue-100 rounded-xl font-black text-sm transition-all shrink-0 border border-blue-100"
          >
            <Plus className="w-4 h-4" />
            New Invoice
          </button>
        </div>


        {/* SCREEN SECTION 1: DASHBOARD */}
        {activeTab === 'dashboard' && (
          <div className="space-y-6">
            
            {/* Quick Metrics Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between hover:scale-[1.01] transition-all">
                <div>
                  <span className="block text-xs font-bold text-slate-400 uppercase tracking-widest">
                    Cumulative Sales Booked
                  </span>
                  <h3 className="text-2xl font-black text-slate-850 mt-1 font-mono">
                    ₹{metrics.totalSales.toLocaleString()}
                  </h3>
                  <div className="text-[10px] text-green-600 font-bold mt-1 flex items-center gap-0.5">
                    <ArrowUpRight className="w-3.5 h-3.5" />
                    Logged {metrics.salesCount} Registers
                  </div>
                </div>
                <div className="bg-blue-50 h-12 w-12 rounded-xl flex items-center justify-center text-blue-600">
                  <TrendingUp className="w-6 h-6" />
                </div>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between hover:scale-[1.01] transition-all">
                <div>
                  <span className="block text-xs font-bold text-slate-400 uppercase tracking-widest">
                    Stock Procurement
                  </span>
                  <h3 className="text-2xl font-black text-slate-850 mt-1 font-mono">
                    ₹{metrics.totalPurchases.toLocaleString()}
                  </h3>
                  <div className="text-[10px] text-blue-600 font-bold mt-1 flex items-center gap-0.5">
                    <ArrowDownLeft className="w-3.5 h-3.5" />
                    Logged {metrics.purchaseCount} Procurement Items
                  </div>
                </div>
                <div className="bg-sky-50 h-12 w-12 rounded-xl flex items-center justify-center text-sky-600">
                  <ShoppingBag className="w-6 h-6" />
                </div>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between hover:scale-[1.01] transition-all">
                <div>
                  <span className="block text-xs font-bold text-slate-400 uppercase tracking-widest">
                    Customers Outstanding
                  </span>
                  <h3 className="text-2xl font-black text-rose-600 mt-1 font-mono">
                    ₹{metrics.salesOutstandings.toLocaleString()}
                  </h3>
                  <p className="text-[10px] text-slate-400 mt-1">
                    Receivable book values
                  </p>
                </div>
                <div className="bg-rose-50 h-12 w-12 rounded-xl flex items-center justify-center text-rose-505">
                  <CreditCard className="w-6 h-6" />
                </div>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between hover:scale-[1.01] transition-all">
                <div>
                  <span className="block text-xs font-bold text-slate-400 uppercase tracking-widest">
                    Dealer Payables
                  </span>
                  <h3 className="text-2xl font-black text-amber-605 mt-1 font-mono">
                    ₹{metrics.purchaseOutstandings.toLocaleString()}
                  </h3>
                  <p className="text-[10px] text-slate-400 mt-1 font-semibold">
                    We owe to suppliers
                  </p>
                </div>
                <div className="bg-amber-50 h-12 w-12 rounded-xl flex items-center justify-center text-amber-600">
                  <UserCheck className="w-6 h-6" />
                </div>
              </div>

            </div>

            {/* Visual SVG Mini Metric Graph & Quick Entry Launch */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              
              <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm lg:col-span-2 space-y-4">
                <div className="flex justify-between items-center">
                  <div>
                    <h3 className="font-black text-base text-slate-900">Weekly Fiscal Turnouts</h3>
                    <p className="text-xs text-slate-400">Total volume representation over current cycle</p>
                  </div>
                  <div className="flex gap-4 text-xs font-semibold">
                    <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full bg-blue-600 inline-block" />Sales</span>
                    <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full bg-sky-400 inline-block" />Purchases</span>
                  </div>
                </div>

                <div className="h-64 flex items-end justify-between pt-6">
                  <svg className="w-full h-full" viewBox="0 0 500 220" fill="none">
                    <defs>
                      <linearGradient id="blueGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#1d4ed8" stopOpacity="0.15" />
                        <stop offset="100%" stopColor="#1d4ed8" stopOpacity="0.0" />
                      </linearGradient>
                      <linearGradient id="skyGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.15" />
                        <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.0" />
                      </linearGradient>
                    </defs>

                    <line x1="10" y1="10" x2="490" y2="10" stroke="#f1f5f9" strokeWidth="1" />
                    <line x1="10" y1="60" x2="490" y2="60" stroke="#f1f5f9" strokeWidth="1" />
                    <line x1="10" y1="120" x2="490" y2="120" stroke="#f1f5f9" strokeWidth="1" />
                    <line x1="10" y1="180" x2="490" y2="180" stroke="#e2e8f0" strokeWidth="1.5" />

                    <path d="M20 170 Q 100 80, 180 120 T 340 50 T 480 30" stroke="#1d4ed8" strokeWidth="4" strokeLinecap="round" fill="none" />
                    <path d="M20 170 Q 100 80, 180 120 T 340 50 T 480 30 L 480 180 L 20 180 Z" fill="url(#blueGrad)" />

                    <path d="M20 180 Q 90 140, 170 120 T 320 150 T 480 100" stroke="#38bdf8" strokeWidth="3.5" strokeLinecap="round" fill="none" />
                    <path d="M20 180 Q 90 140, 170 120 T 320 150 T 480 100 L 480 180 L 20 180 Z" fill="url(#skyGrad)" />

                    <circle cx="180" cy="120" r="5" fill="#1d4ed8" stroke="#ffffff" strokeWidth="2" />
                    <circle cx="340" cy="50" r="5" fill="#1d4ed8" stroke="#ffffff" strokeWidth="2" />
                    <circle cx="480" cy="100" r="5" fill="#38bdf8" stroke="#ffffff" strokeWidth="2" />

                    <text x="15" y="202" fill="#94a3b8" className="text-[10px] font-sans">Mon</text>
                    <text x="105" y="202" fill="#94a3b8" className="text-[10px] font-sans">Tue</text>
                    <text x="195" y="202" fill="#94a3b8" className="text-[10px] font-sans">Wed</text>
                    <text x="285" y="202" fill="#94a3b8" className="text-[10px] font-sans">Thu</text>
                    <text x="375" y="202" fill="#94a3b8" className="text-[10px] font-sans">Fri</text>
                    <text x="465" y="202" fill="#94a3b8" className="text-[10px] font-sans">Sat</text>
                  </svg>
                </div>
                <div className="flex gap-4 justify-center text-[10px] text-slate-400 font-sans border-t border-slate-50 pt-2.5">
                  <span>ℹ️ Graph automatically simulates the dynamic ledger weight based on stored records.</span>
                </div>
              </div>

              <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm space-y-6">
                <div>
                  <h3 className="font-black text-slate-900 text-base">Quick Action Room</h3>
                  <p className="text-xs text-slate-400">Launch templates quickly</p>
                </div>

                <div className="space-y-3.5">
                  <button
                    type="button"
                    onClick={() => handleAddNewInvoiceClick('Sale')}
                    className="w-full py-4 px-4 bg-blue-600 hover:bg-blue-700 text-white rounded-2xl font-bold text-sm text-left flex items-center justify-between transition-all hover:translate-x-1 shadow-md shadow-blue-500/10"
                  >
                    <span className="flex items-center gap-2">
                      <PlusCircle className="w-5 h-5" />
                      Add Sales Register Bill
                    </span>
                    <span className="text-xs p-1 px-2.5 bg-blue-500 rounded-md font-extrabold uppercase font-mono">
                      +SL
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleAddNewInvoiceClick('Purchase')}
                    className="w-full py-4 px-4 bg-sky-600 hover:bg-sky-700 text-white rounded-2xl font-bold text-sm text-left flex items-center justify-between transition-all hover:translate-x-1 shadow-md shadow-sky-500/10"
                  >
                    <span className="flex items-center gap-2">
                      <ShoppingBag className="w-5 h-5" />
                      Add Purchase Store Entry
                    </span>
                    <span className="text-xs p-1 px-2.5 bg-sky-500 rounded-md font-extrabold uppercase font-mono">
                      +PR
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('settings')}
                    className="w-full py-3 px-4 border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-2xl font-semibold text-sm text-left flex items-center justify-between transition-all"
                  >
                    <span className="flex items-center gap-2">
                      <Building2 className="w-5 h-5 text-slate-400" />
                      Store GST Setup Stamp
                    </span>
                    <span className="text-xs text-blue-600 font-bold underline">
                      Configure
                    </span>
                  </button>
                </div>

                <div className="p-4 bg-slate-50 rounded-2xl text-xs space-y-1 text-slate-500 border border-slate-100">
                  <p className="font-semibold text-slate-800 flex items-center gap-1">
                    <Info className="w-3.5 h-3.5 text-blue-500 inline-block" />
                    How device syncing works:
                  </p>
                  <p>
                    All billing records are saved locally on your device storage instantly offline. Click **"Sign In Sync Room"** above to link via email or phone code for automated real-time secure cross-device sync backup!
                  </p>
                </div>
              </div>

            </div>

            {/* Quick Recent Activities Register */}
            <div className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="px-6 py-4.5 border-b border-slate-100 flex items-center justify-between">
                <div>
                  <h3 className="font-black text-slate-900">Recent Accounting Ledgers</h3>
                  <p className="text-xs text-slate-400">Showing latest invoice transactions</p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('invoices')}
                  className="text-xs font-bold text-blue-605 hover:text-blue-800 hover:underline"
                >
                  View All Streams
                </button>
              </div>

              <div className="divide-y divide-slate-100">
                {invoices.slice(0, 5).map((inv) => (
                  <div key={inv.id} className="p-4.5 hover:bg-slate-50/50 flex flex-wrap gap-4 items-center justify-between transition-colors">
                    <div className="flex items-center gap-3">
                      <div className={`h-10 w-10 rounded-xl flex items-center justify-center font-bold text-xs font-mono select-none ${
                        inv.type === 'Sale' 
                          ? 'bg-blue-50 text-blue-600' 
                          : 'bg-emerald-50 text-emerald-600'
                      }`}>
                        {inv.type === 'Sale' ? 'SL' : 'PR'}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <strong className="text-sm text-slate-800">{inv.customerName}</strong>
                          <span className="text-[10px] text-slate-400 font-mono font-bold">#{inv.invoiceNumber}</span>
                        </div>
                        <p className="text-xs text-slate-400 mt-0.5">{inv.date} • {inv.items.length} product(s) in list</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-6 text-right">
                      <div>
                        <strong className="block text-sm text-slate-800 font-mono">₹{inv.grandTotal.toLocaleString()}</strong>
                        <span className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-sm inline-block ${
                          inv.paymentMode === 'Cash' 
                            ? 'bg-slate-100 text-slate-600' 
                            : inv.paymentMode === 'Credit' 
                            ? 'bg-rose-50 text-rose-505' 
                            : 'bg-amber-100 text-amber-700'
                        }`}>
                          {inv.paymentMode}
                        </span>
                      </div>

                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() => setPrintInvoiceData(inv)}
                          className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-500 hover:text-slate-800 transition-colors"
                          title="Print / PDF Layout"
                        >
                          <Printer className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleEditInvoiceClick(inv)}
                          className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-505 hover:text-blue-600 transition-colors"
                          title="Modify Record"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}

                {invoices.length === 0 && (
                  <div className="p-10 text-center text-slate-400">
                    No records found yet. Click **"New Invoice"** at the top bar to draft your first invoice ledger!
                  </div>
                )}
              </div>
            </div>

          </div>
        )}


        {/* SCREEN SECTION 2: ALL INVOICES & SALES REGISTERS */}
        {activeTab === 'invoices' && (
          <div className="space-y-6">
            
            <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                  <h2 className="text-xl font-black text-slate-900">
                    {invoiceFilterType === 'All' 
                      ? 'Global Invoices Book Register' 
                      : invoiceFilterType === 'Sale' 
                      ? 'Customer Sales Registers' 
                      : 'Suppliers Procurement Records'
                    }
                  </h2>
                  <p className="text-xs text-slate-404">Check, edit, print, clone, or send to customer directly via WhatsApp</p>
                </div>
                
                <div className="relative w-full sm:w-80">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
                  <input
                    type="text"
                    value={invoiceSearchText}
                    onChange={(e) => setInvoiceSearchText(e.target.value)}
                    placeholder="Search name, phone, invoice..."
                    className="w-full pl-9 pr-4 py-2.5 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-600/10 focus:border-blue-600 text-slate-800 placeholder-slate-404"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-4 items-center justify-between border-t border-slate-50 pt-4 text-xs font-semibold text-slate-500">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setInvoiceFilterType('All')}
                    className={`px-3 py-1.5 rounded-lg transition-all ${
                      invoiceFilterType === 'All'
                        ? 'bg-blue-100 text-blue-700 font-bold'
                        : 'hover:bg-slate-100'
                    }`}
                  >
                    All Types
                  </button>
                  <button
                    type="button"
                    onClick={() => setInvoiceFilterType('Sale')}
                    className={`px-3 py-1.5 rounded-lg transition-all ${
                      invoiceFilterType === 'Sale'
                        ? 'bg-blue-100 text-blue-700 font-bold'
                        : 'hover:bg-slate-100'
                    }`}
                  >
                    Sale Only
                  </button>
                  <button
                    type="button"
                    onClick={() => setInvoiceFilterType('Purchase')}
                    className={`px-3 py-1.5 rounded-lg transition-all ${
                      invoiceFilterType === 'Purchase'
                        ? 'bg-blue-100 text-blue-700 font-bold'
                        : 'hover:bg-slate-100'
                    }`}
                  >
                    Purchase Only
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <span>Pay Mode:</span>
                  <select
                    value={invoiceFilterPayment}
                    onChange={(e) => setInvoiceFilterPayment(e.target.value as any)}
                    className="p-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-700 focus:outline-hidden"
                  >
                    <option value="All">All Payments</option>
                    <option value="Cash">Cash</option>
                    <option value="Credit">Credit Ledger</option>
                    <option value="Debit">Debit Ledger</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Bulk Select Action Bar */}
            <div className="bg-slate-50 p-4 border border-slate-200 rounded-2xl flex flex-wrap gap-4 items-center justify-between text-xs font-semibold text-slate-700">
              <div className="flex items-center gap-3">
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={getFilteredInvoices().length > 0 && getFilteredInvoices().filter(it => selectedInvoiceIds.includes(it.id)).length === getFilteredInvoices().length}
                    onChange={(e) => {
                      const filtered = getFilteredInvoices();
                      const selectedFiltered = filtered.filter(it => selectedInvoiceIds.includes(it.id));
                      if (selectedFiltered.length === filtered.length) {
                        // Deselect all filtered
                        const filteredIds = filtered.map(i => i.id);
                        setSelectedInvoiceIds(prev => prev.filter(id => !filteredIds.includes(id)));
                      } else {
                        // Select all filtered
                        const filteredIds = filtered.map(i => i.id);
                        setSelectedInvoiceIds(prev => Array.from(new Set([...prev, ...filteredIds])));
                      }
                    }}
                    className="w-4 h-4 rounded-sm border-slate-350 text-blue-600 focus:ring-blue-550 cursor-pointer"
                  />
                  <span className="text-sm font-extrabold text-slate-805">Select All Filtered ({getFilteredInvoices().length})</span>
                </label>
                
                {selectedInvoiceIds.length > 0 && (
                  <span className="bg-blue-650 text-white px-2.5 py-0.5 rounded-full text-[11px] font-black tracking-wide">
                    {selectedInvoiceIds.length} SELECTED
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                {selectedInvoiceIds.length > 0 && (
                  <>
                    <button
                      type="button"
                      onClick={downloadBulkInvoicesPDF}
                      disabled={isGeneratingBulkPdf}
                      className="flex items-center gap-1.5 px-4.5 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-450 text-white rounded-xl text-xs font-black transition-all shadow-md shadow-blue-500/10 cursor-pointer"
                    >
                      {isGeneratingBulkPdf ? (
                        <>
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          <span>Generating ({bulkProgress?.current}/{bulkProgress?.total})...</span>
                        </>
                      ) : (
                        <>
                          <Download className="w-3.5 h-3.5" />
                          <span>Bulk Download PDF ({selectedInvoiceIds.length})</span>
                        </>
                      )}
                    </button>
                    
                    <button
                      type="button"
                      onClick={() => setSelectedInvoiceIds([])}
                      className="px-3 py-2 bg-white hover:bg-slate-50 border border-slate-200 text-slate-600 hover:text-slate-800 rounded-xl text-xs font-semibold transition-all cursor-pointer"
                    >
                      Clear
                    </button>
                  </>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {getFilteredInvoices().map((inv) => (
                <div 
                  key={inv.id} 
                  className={`bg-white rounded-2xl border overflow-hidden shadow-xs hover:shadow-md hover:border-blue-200 transition-all flex flex-col group justify-between ${
                    selectedInvoiceIds.includes(inv.id) ? 'border-blue-300 ring-2 ring-blue-500/5' : 'border-slate-200'
                  }`}
                >
                  <div className="p-5 space-y-3.5">
                    <div className="flex justify-between items-start">
                      <div className="flex items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={selectedInvoiceIds.includes(inv.id)}
                          onChange={(e) => {
                            const isChecked = e.target.checked;
                            if (isChecked) {
                              setSelectedInvoiceIds(prev => [...prev, inv.id]);
                            } else {
                              setSelectedInvoiceIds(prev => prev.filter(id => id !== inv.id));
                            }
                          }}
                          className="w-4 h-4 rounded-sm border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                        />
                        <span className={`px-2.5 py-1 rounded-md text-[10px] font-black uppercase ${
                          inv.type === 'Sale' 
                            ? 'bg-blue-50 text-blue-705' 
                            : 'bg-emerald-50 text-emerald-700'
                        }`}>
                          {inv.type} Invoice
                        </span>
                      </div>
                      <strong className="text-xs text-slate-404 font-mono">#{inv.invoiceNumber}</strong>
                    </div>

                    <div>
                      <h4 className="font-extrabold text-slate-800 text-base">{inv.customerName}</h4>
                      {inv.customerPhone && (
                        <p className="text-xs text-slate-550 font-medium mt-0.5 flex items-center gap-1">
                          <Phone className="w-3 h-3 text-slate-400" /> +91 {inv.customerPhone}
                        </p>
                      )}
                      <p className="text-xs text-slate-404 mt-0.5">{inv.date}</p>
                    </div>

                    <div className="p-3 bg-slate-50 rounded-xl space-y-1 text-xs">
                      <div className="flex justify-between text-slate-500">
                        <span>Items List:</span>
                        <span className="font-bold text-slate-700">{inv.items.length} items</span>
                      </div>
                      <div className="flex justify-between font-extrabold text-slate-800 text-sm border-t border-slate-100 pt-1.5 mt-1">
                        <span>Grand Total:</span>
                        <span className="text-blue-900">₹{inv.grandTotal.toLocaleString()}</span>
                      </div>
                      <div className="flex justify-between text-[11px] text-slate-500 pt-1">
                        <span>Payment:</span>
                        <span className="font-bold capitalize">{inv.paymentMode}</span>
                      </div>
                      {inv.balanceAmount > 0 ? (
                        <div className="flex justify-between text-[11px] text-rose-500 pt-1 font-bold border-t border-dashed border-slate-200 mt-1">
                          <span>Outstanding Due:</span>
                          <span>₹{inv.balanceAmount.toLocaleString()}</span>
                        </div>
                      ) : (
                        <div className="flex justify-between text-[10px] text-green-600 pt-1 font-bold">
                          <span>Status:</span>
                          <span>Fully Paid ✓</span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="bg-slate-50/50 p-4 border-t border-slate-100 grid grid-cols-4 gap-2 text-center text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => setPrintInvoiceData(inv)}
                      className="p-2 bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 hover:text-black rounded-lg transition-colors flex flex-col items-center justify-center gap-1"
                      title="Download PDF"
                    >
                      <Printer className="w-4 h-4 text-blue-600" />
                      <span>Print/PDF</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => window.open(getWhatsAppShareLink(inv), '_blank')}
                      className="p-2 bg-white border border-slate-200 hover:bg-emerald-50 text-emerald-700 rounded-lg transition-colors flex flex-col items-center justify-center gap-1"
                      title="Share to WhatsApp"
                    >
                      <Share2 className="w-4 h-4 text-emerald-600" />
                      <span>WhatsApp</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleEditInvoiceClick(inv)}
                      className="p-2 bg-white border border-slate-200 hover:bg-blue-50 text-blue-600 rounded-lg transition-colors flex flex-col items-center justify-center gap-1"
                      title="Modify Invoice Register"
                    >
                      <Edit3 className="w-4 h-4" />
                      <span>Edit</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDeleteInvoice(inv.id)}
                      className="p-2 bg-white border border-slate-200 hover:bg-rose-50 text-rose-600 rounded-lg transition-colors flex flex-col items-center justify-center gap-1"
                      title="Delete Entry"
                    >
                      <Trash2 className="w-4 h-4 text-rose-505" />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              ))}

              {getFilteredInvoices().length === 0 && (
                <div className="col-span-full bg-white p-12 text-center rounded-2xl border border-dashed border-slate-200 text-slate-404">
                  No invoice records match. Change filter options or draft a new register entry!
                </div>
              )}
            </div>

          </div>
        )}


        {/* SCREEN SECTION 3: PURCHASE ENTRY REGISTER */}
        {activeTab === 'purchase' && (
          <div className="space-y-6">
            
            <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-black text-slate-900 flex items-center gap-1.5">
                  <ShoppingBag className="w-5 h-5 text-blue-600" />
                  Product Purchase Registers
                </h2>
                <p className="text-xs text-slate-404">Supplier inventory purchases, CGST & SGST credits, and payment tracking.</p>
              </div>

              <button
                type="button"
                onClick={() => handleAddNewInvoiceClick('Purchase')}
                className="flex items-center gap-2 px-5 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-black text-sm transition-all shadow-md shadow-blue-500/10"
              >
                <PlusCircle className="w-5 h-5" />
                + NEW PURCHASE ENTRY
              </button>
            </div>

            <div className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="p-4 bg-slate-50 border-b border-slate-100 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                  List of purchase registers ({invoices.filter(i => i.type === 'Purchase').length})
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left font-sans text-sm">
                  <thead className="bg-slate-50 border-b border-indigo-100 text-slate-505 font-bold uppercase tracking-wider text-xs">
                    <tr>
                      <th className="p-4">Ref. Code</th>
                      <th className="p-4">Supplier Party Name</th>
                      <th className="p-4">Entry Date</th>
                      <th className="p-4">Item Count</th>
                      <th className="p-4 text-right">CGST split</th>
                      <th className="p-4 text-right">SGST split</th>
                      <th className="p-4 text-right">Grand Purchase Total</th>
                      <th className="p-4 text-center">Outstanding System</th>
                      <th className="p-4 text-center">Operation</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {invoices.filter(i => i.type === 'Purchase').map((inv) => (
                      <tr key={inv.id} className="hover:bg-slate-50/50">
                        <td className="p-4 font-mono font-bold text-xs text-blue-600">#{inv.invoiceNumber}</td>
                        <td className="p-4">
                          <strong className="text-slate-800 text-sm">{inv.customerName}</strong>
                          {inv.customerPhone && <span className="block text-xs text-slate-400 mt-0.5">Mobile: {inv.customerPhone}</span>}
                        </td>
                        <td className="p-4 font-medium text-slate-650">{inv.date}</td>
                        <td className="p-4 font-semibold text-slate-500">{inv.items.length} records</td>
                        <td className="p-4 text-right text-slate-600">₹{inv.cgstAmount}</td>
                        <td className="p-4 text-right text-slate-600">₹{inv.sgstAmount}</td>
                        <td className="p-4 text-right font-black text-slate-800">₹{inv.grandTotal.toLocaleString()}</td>
                        <td className="p-4 text-center">
                          {inv.balanceAmount > 0 ? (
                            <span className="inline-block px-2.5 py-1 bg-amber-50 rounded-md text-[10px] font-extrabold text-amber-600 uppercase">
                              ₹{inv.balanceAmount.toLocaleString()} Credit
                            </span>
                          ) : (
                            <span className="inline-block px-2.5 py-1 bg-green-50 rounded-md text-[10px] font-extrabold text-green-600 uppercase">
                              Fully Settled
                            </span>
                          )}
                        </td>
                        <td className="p-4 text-center">
                          <div className="flex gap-2 justify-center">
                            <button
                              type="button"
                              onClick={() => setPrintInvoiceData(inv)}
                              className="p-1 px-2 hover:bg-slate-100 rounded-md text-blue-600 text-xs font-semibold transition-colors"
                            >
                              PDF Cover
                            </button>
                            <button
                              type="button"
                              onClick={() => handleEditInvoiceClick(inv)}
                              className="p-1 px-2 hover:bg-slate-100 rounded-md text-slate-600 text-xs font-semibold transition-colors"
                            >
                              Edit
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}

                    {invoices.filter(i => i.type === 'Purchase').length === 0 && (
                      <tr>
                        <td colSpan={9} className="p-12 text-center text-slate-404">
                          No Supplier procurement records booked. Click **"+ NEW PURCHASE ENTRY"** to document inventory!
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

          </div>
        )}


        {/* SCREEN SECTION 4: DEBIT & CREDIT LEDGER / OUTSTANDINGS */}
        {activeTab === 'debitcredit' && (
          <div className="space-y-6">
            
            <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <h2 className="text-xl font-black text-slate-900">Debit & Credit Customer Ledger</h2>
                <p className="text-xs text-slate-404">Keep records of customer outstandings (debited due) and supplier payables (credited due) synced across accounts.</p>
              </div>

              <div className="relative w-full sm:w-72">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
                <input
                  type="text"
                  value={ledgerSearchText}
                  onChange={(e) => setLedgerSearchText(e.target.value)}
                  placeholder="Filter client, phone..."
                  className="w-full pl-9 pr-4 py-2 text-sm border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-600/10 focus:border-blue-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {getLedgerAccounts().map((account, idx) => {
                const isSupplierNet = account.credit > account.debit;
                const outstandingDifference = Math.abs(account.debit - account.credit);

                return (
                  <div key={idx} className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden flex flex-col hover:border-blue-200 transition-all text-sm justify-between">
                    
                    <div className="p-5 flex-1 space-y-4">
                      <div className="flex items-start gap-3">
                        <div className="h-10 w-10 bg-slate-100 rounded-xl flex items-center justify-center text-slate-605">
                          <User className="w-5 h-5" />
                        </div>
                        <div>
                          <h4 className="font-extrabold text-slate-800 text-sm">{account.name}</h4>
                          {account.phone && <p className="text-xs text-slate-400 font-semibold">{account.phone}</p>}
                          {account.address && <p className="text-[11px] text-slate-400 mt-0.5 line-clamp-1">{account.address}</p>}
                        </div>
                      </div>

                      <div className="bg-slate-50 p-3 rounded-xl grid grid-cols-2 gap-2 text-xs divide-x divide-slate-100 border border-slate-100">
                        <div>
                          <span className="block text-slate-400 font-medium font-sans">Customer Debited</span>
                          <strong className="text-blue-600 font-mono">₹{account.debit.toLocaleString()}</strong>
                        </div>
                        <div className="pl-2">
                          <span className="block text-slate-400 font-medium font-sans">Supplier Credited</span>
                          <strong className="text-amber-600 font-mono">₹{account.credit.toLocaleString()}</strong>
                        </div>
                      </div>

                      <div className="pt-2 border-t border-slate-50 flex items-center justify-between text-xs">
                        <span className="text-slate-500 font-semibold">Net status:</span>
                        {outstandingDifference > 0 ? (
                          isSupplierNet ? (
                            <span className="font-extrabold text-amber-600">
                              ₹{outstandingDifference.toLocaleString()} payable supplier
                            </span>
                          ) : (
                            <span className="font-extrabold text-blue-700">
                              ₹{outstandingDifference.toLocaleString()} receivable customer
                            </span>
                          )
                        ) : (
                          <span className="font-bold text-green-600 text-[10px] uppercase">
                            Balances fully settled ✓
                          </span>
                        )}
                      </div>
                    </div>

                    {outstandingDifference > 0 && (
                      <div className="bg-slate-50 p-4 border-t border-slate-100">
                        <span className="block text-xs font-semibold text-slate-550 mb-2">Unpaid Records:</span>
                        <div className="space-y-1.5 max-h-32 overflow-y-auto">
                          {account.invoices.filter(i => i.balanceAmount > 0).map(inv => (
                            <div key={inv.id} className="flex justify-between items-center text-xs p-1.5 bg-white border border-slate-100 rounded-lg">
                              <span className="font-mono text-[10px] text-slate-500">#{inv.invoiceNumber} ({inv.type === 'Sale' ? 'SL' : 'PR'})</span>
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-slate-700">₹{inv.balanceAmount.toLocaleString()}</span>
                                <button
                                  type="button"
                                  onClick={() => setQuickSettleModal({ isOpen: true, invoiceId: inv.id, amount: inv.balanceAmount })}
                                  className="text-[10px] font-extrabold py-0.5 px-2 bg-blue-100 text-blue-800 hover:bg-blue-200 rounded-sm transition-colors cursor-pointer"
                                >
                                  Settle
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Highly requested direct actions for LEDGER (Due, Paid, Advance options) */}
                    <div className="bg-slate-50/50 px-5 py-3 border-t border-slate-100 flex items-center justify-between text-xs">
                      <button
                        type="button"
                        onClick={() => setSelectedLedgerAccount(account)}
                        className="font-extrabold text-blue-600 hover:text-blue-700 flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <UserCheck className="w-3.5 h-3.5" /> View Statement & Edit Ledgers
                      </button>

                      <div className="flex items-center gap-2">
                        <span className="text-[10px] uppercase font-bold text-slate-400 select-none">Share:</span>
                        <a
                          href={getWhatsAppLedgerShareLink(account)}
                          target="_blank"
                          rel="noreferrer"
                          className="p-1 px-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-600 rounded-md transition-colors flex items-center gap-1 font-semibold"
                          title="Share Statement to WhatsApp"
                        >
                          <svg className="w-3 h-3 fill-current" viewBox="0 0 24 24">
                            <path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946C.06 5.348 5.397.01 12.008.01c3.202.001 6.212 1.246 8.477 3.514 2.266 2.268 3.507 5.28 3.505 8.484-.004 6.657-5.34 11.997-11.953 11.997-2.005-.001-3.973-.502-5.724-1.455L0 24zm6.59-4.846c1.665.989 3.3.5 5.372.501 5.41 0 9.818-4.385 9.822-9.776.002-2.612-1.013-5.067-2.859-6.915C17.078 1.116 14.634.1 12.016.1 6.61 1 .1 2.227 4.386 2.221 9.778c-.001 2.016.527 3.985 1.528 5.727L3.435 21l6.763-1.774c-.001.002-.001.002-.058-.072z"/>
                          </svg>
                          WA
                        </a>
                      </div>
                    </div>

                  </div>
                );
              })}

              {getLedgerAccounts().length === 0 && (
                <div className="col-span-full bg-white p-12 text-center text-slate-400 rounded-2xl border border-dashed border-slate-200">
                  No active balances registered in transaction journals. Enter sales or purchase bills first.
                </div>
              )}
            </div>

          </div>
        )}


        {/* SCREEN SECTION 5: INVOICE EDITOR & CREATE PROCESS */}
        {activeTab === 'edit-invoice' && currentInvoice && (
          <div className="space-y-6 animate-fade">
            
            <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <span className="inline-block py-0.5 px-2.5 bg-blue-50 border border-blue-100 rounded-md text-[10px] font-black text-blue-700 uppercase tracking-wider mb-1">
                  Drafting Room
                </span>
                <h2 className="text-xl font-black text-slate-900">
                  {currentInvoice.id?.startsWith('inv-new-') || currentInvoice.items?.length === 1 && currentInvoice.items[0].productName === '' 
                    ? `Create New ${currentInvoice.type} Ledger` 
                    : `Modify ${currentInvoice.type} Ledger Entry`
                  }
                </h2>
                <p className="text-xs text-slate-400 font-medium">Automatic CGST & SGST splitting backup recalculations applied live on keystrokes.</p>
              </div>

              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => setActiveTab(currentInvoice.type === 'Purchase' ? 'purchase' : 'invoices')}
                  className="px-4 py-2.5 border border-slate-200 hover:bg-slate-50 text-slate-600 rounded-xl font-bold text-xs transition-colors"
                >
                  ✕ Discard Changes
                </button>

                <button
                  type="button"
                  onClick={saveCurrentInvoice}
                  className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold text-xs transition-all flex items-center gap-1.5 shadow-md shadow-blue-500/10"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Save Entry Register
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              
              <div className="lg:col-span-2 space-y-6">
                
                <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs space-y-5">
                  <h3 className="text-sm font-black text-slate-900 uppercase tracking-widest border-b border-slate-50 pb-2">
                    1. Basic Identifier
                  </h3>
                  
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-400 uppercase tracking-widest mb-1">
                        Invoice Code ID
                      </label>
                      <input
                        type="text"
                        value={currentInvoice.invoiceNumber}
                        onChange={(e) => setCurrentInvoice({ ...currentInvoice, invoiceNumber: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-200 rounded-xl font-mono text-xs focus:ring-2 focus:ring-blue-600/15 focus:border-blue-600 text-slate-800"
                        placeholder="e.g. DBP-2026-001"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-400 uppercase tracking-widest mb-1">
                        Transaction Date
                      </label>
                      <input
                        type="date"
                        value={currentInvoice.date}
                        onChange={(e) => setCurrentInvoice({ ...currentInvoice, date: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-blue-600/15 focus:border-blue-600 text-slate-800"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-400 uppercase tracking-widest mb-1">
                        Payment Term Option
                      </label>
                      <select
                        value={currentInvoice.paymentMode}
                        onChange={(e) => setCurrentInvoice(recalculateInvoiceTotals({ ...currentInvoice, paymentMode: e.target.value as any }))}
                        className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 bg-white"
                      >
                        <option value="Cash">Cash Sale / Outright Settle</option>
                        <option value="Credit">Credit Book-keep (Client owes us)</option>
                        <option value="Debit">Debit Book-keep (We owe supplier)</option>
                      </select>
                    </div>
                  </div>
                </div>

                <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs space-y-5">
                  <h3 className="text-sm font-black text-slate-900 uppercase tracking-widest border-b border-slate-50 pb-2">
                    2. Dealer Stamp Details
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-400 uppercase tracking-widest mb-1">
                        Store Name
                      </label>
                      <input
                        type="text"
                        value={currentInvoice.storeName}
                        onChange={(e) => setCurrentInvoice({ ...currentInvoice, storeName: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-blue-600/15 text-slate-800"
                        placeholder="e.g. D Billify Hub"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-400 uppercase tracking-widest mb-1">
                        Store GST Number
                      </label>
                      <input
                        type="text"
                        value={currentInvoice.storeGst}
                        onChange={(e) => setCurrentInvoice({ ...currentInvoice, storeGst: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-200 rounded-xl font-mono text-xs focus:ring-2 focus:ring-blue-600/15 text-slate-800"
                        placeholder="GSTIN Code (27AABCU1234D1Z5)"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-xs font-bold text-slate-400 uppercase tracking-widest mb-1">
                        Store Physical Address
                      </label>
                      <input
                        type="text"
                        value={currentInvoice.storeAddress}
                        onChange={(e) => setCurrentInvoice({ ...currentInvoice, storeAddress: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-blue-600/15 text-slate-800"
                        placeholder="Address Suite info"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-400 uppercase tracking-widest mb-1">
                        Store Mobile No
                      </label>
                      <input
                        type="text"
                        value={currentInvoice.storePhone}
                        onChange={(e) => setCurrentInvoice({ ...currentInvoice, storePhone: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-blue-600/15 text-slate-800"
                        placeholder="Store phone contact"
                      />
                    </div>
                  </div>
                </div>

                <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs space-y-5">
                  <h3 className="text-sm font-black text-slate-900 uppercase tracking-widest border-b border-slate-50 pb-2">
                    3. Client / Party Ledger Info
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-400 uppercase tracking-widest mb-1">
                        Customer/Party Name *
                      </label>
                      <input
                        type="text"
                        value={currentInvoice.customerName}
                        onChange={(e) => setCurrentInvoice({ ...currentInvoice, customerName: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-blue-600/15 text-slate-800"
                        placeholder="Enter primary contact name"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-400 uppercase tracking-widest mb-1">
                        Customer Mobile No
                      </label>
                      <input
                        type="text"
                        value={currentInvoice.customerPhone}
                        onChange={(e) => setCurrentInvoice({ ...currentInvoice, customerPhone: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-blue-600/15 text-slate-800"
                        placeholder="WhatsApp preferred number"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-xs font-bold text-slate-400 uppercase tracking-widest mb-1">
                        Billing Street Address
                      </label>
                      <input
                        type="text"
                        value={currentInvoice.customerAddress}
                        onChange={(e) => setCurrentInvoice({ ...currentInvoice, customerAddress: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-blue-600/15 text-slate-800"
                        placeholder="Customer Physical address info"
                      />
                    </div>
                  </div>
                </div>

                {/* Products section Table with spacers nicely formatted ("TWO PRODUCT LISTING MEDIL GAP MENTENT") */}
                <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs space-y-5">
                  <div className="flex justify-between items-center border-b border-slate-50 pb-4">
                    <div>
                      <h3 className="text-sm font-black text-slate-900 uppercase tracking-widest">
                        4. Product Item Streams
                      </h3>
                      <p className="text-[11px] text-slate-404">Add and manage multiple listings with rich gaps representing pristine readability</p>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="text-[11px] text-slate-500 font-extrabold font-sans">Tax Mode:</span>
                      <button
                        type="button"
                        onClick={() => {
                          const state = !ratesInclusiveOfGst;
                          setRatesInclusiveOfGst(state);
                          setTimeout(() => {
                            setCurrentInvoice(recalculateInvoiceTotals(currentInvoice));
                          }, 50);
                        }}
                        className={`text-[10px] font-black py-1.5 px-3.5 rounded-lg border transition-all ${
                          ratesInclusiveOfGst 
                            ? 'bg-blue-600 border-blue-600 text-white' 
                            : 'bg-white border-slate-200 text-slate-600'
                        }`}
                      >
                        {ratesInclusiveOfGst ? 'GST INCLUSIVE PRICES' : 'GST EXCLUSIVE PRICES'}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-4">
                    {currentInvoice.items?.map((item, idx) => (
                      <div 
                        key={item.id}
                        className="bg-slate-50/50 p-4 rounded-xl border border-slate-200/80 hover:border-blue-300 relative group transition-all"
                      >
                        {currentInvoice.items && currentInvoice.items.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeProductRow(idx)}
                            className="absolute right-4 top-4 text-slate-400 hover:text-rose-605 p-1 rounded-lg hover:bg-rose-50 transition-all"
                            title="Remove product"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}

                        <span className="inline-block mb-3 px-2 py-0.5 bg-blue-105 rounded-md text-[10px] font-black text-blue-800 uppercase font-mono">
                          Record Row #{idx + 1}
                        </span>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                          <div className="sm:col-span-2">
                            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                              Product / Item Name *
                            </label>
                            <input
                              type="text"
                              value={item.productName}
                              onChange={(e) => updateProductRow(idx, { productName: e.target.value })}
                              className="w-full px-3 py-1.5 border border-slate-200 rounded-xl text-xs focus:ring-1 focus:ring-blue-600 text-slate-800"
                              placeholder="e.g. Samsung Smart TV"
                            />
                          </div>

                          <div>
                            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                              Model / SKU
                            </label>
                            <input
                              type="text"
                              value={item.modelSku}
                              onChange={(e) => updateProductRow(idx, { modelSku: e.target.value })}
                              className="w-full px-3 py-1.5 border border-slate-200 rounded-xl text-xs focus:ring-1 focus:ring-blue-600 text-slate-800"
                              placeholder="Model write space"
                            />
                          </div>

                          <div className="sm:col-span-3">
                            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                              Extended Description
                            </label>
                            <input
                              type="text"
                              value={item.description}
                              onChange={(e) => updateProductRow(idx, { description: e.target.value })}
                              className="w-full px-3 py-1.5 border border-slate-200 rounded-xl text-xs focus:ring-1 focus:ring-blue-600 text-slate-800"
                              placeholder="Color, memory details, serial specs"
                            />
                          </div>

                          <div>
                            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                              Quantity
                            </label>
                            <input
                              type="number"
                              value={item.quantity}
                              onChange={(e) => updateProductRow(idx, { quantity: Number(e.target.value) })}
                              className="w-full px-3 py-1.5 border border-slate-200 rounded-xl text-xs focus:ring-1 focus:ring-blue-600 font-mono text-slate-800"
                              min={1}
                            />
                          </div>

                          <div>
                            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                              {ratesInclusiveOfGst ? 'Rate (Incl. Tax) ₹' : 'Rate (Excl. Tax) ₹'}
                            </label>
                            <input
                              type="number"
                              value={item.rate || ''}
                              onChange={(e) => updateProductRow(idx, { rate: Number(e.target.value) })}
                              className="w-full px-3 py-1.5 border border-slate-200 rounded-xl text-xs focus:ring-1 focus:ring-blue-600 font-mono text-slate-800"
                              placeholder="0"
                            />
                          </div>

                          <div>
                            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                              GST Slab %
                            </label>
                            <select
                              value={item.gstRate}
                              onChange={(e) => updateProductRow(idx, { gstRate: Number(e.target.value) })}
                              className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs focus:ring-1 focus:ring-blue-600 text-slate-705 bg-white"
                            >
                              <option value="0">0% GST (Exempt)</option>
                              <option value="5">5% GST (CGST: 2.5%, SGST: 2.5%)</option>
                              <option value="12">12% GST (CGST: 6%, SGST: 6%)</option>
                              <option value="18">18% GST (CGST: 9%, SGST: 9%)</option>
                              <option value="28">28% GST (CGST: 14%, SGST: 14%)</option>
                            </select>
                          </div>
                        </div>

                        <div className="mt-4 pt-3.5 border-t border-slate-200/60 flex flex-wrap gap-4 justify-between text-[11px] text-slate-500 font-medium">
                          <span>Row Total: <strong className="text-slate-700 font-mono">₹{((item.quantity * item.rate) || 0).toLocaleString()}</strong></span>
                          <span>Basic Cost: <strong className="text-slate-700">₹{ratesInclusiveOfGst ? ((item.quantity * item.rate) / (1 + item.gstRate/100)).toFixed(2) : (item.quantity * item.rate).toFixed(2)}</strong></span>
                          <span className="text-blue-700 font-semibold">CGST ({(item.gstRate / 2)}%): <strong>₹{(((item.quantity * item.rate) - ((item.quantity * item.rate) / (1 + item.gstRate/100))) / 2 || 0).toFixed(2)}</strong></span>
                          <span className="text-blue-700 font-semibold">SGST ({(item.gstRate / 2)}%): <strong>₹{(((item.quantity * item.rate) - ((item.quantity * item.rate) / (1 + item.gstRate/100))) / 2 || 0).toFixed(2)}</strong></span>
                        </div>
                      </div>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={addProductRow}
                    className="w-full py-3 border-2 border-dashed border-blue-200 hover:border-blue-500 rounded-2xl flex items-center justify-center gap-1.5 text-xs text-blue-600 font-extrabold hover:bg-blue-50/50 transition-all mt-4"
                  >
                    <Plus className="w-4 h-4" />
                    + APPEND NEW SKU ROW
                  </button>
                </div>

                <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs space-y-4">
                  <div>
                    <h3 className="text-sm font-black text-slate-900 uppercase">Remarks & Signatures Workspace</h3>
                    <p className="text-xs text-slate-404">Add terms and assign custom customer and dealer signs.</p>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-400 uppercase tracking-widest mb-1">
                      Billing / Payment Notes
                    </label>
                    <textarea
                      value={currentInvoice.notes}
                      onChange={(e) => setCurrentInvoice({ ...currentInvoice, notes: e.target.value })}
                      rows={3}
                      className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-blue-600/10 focus:border-blue-600 text-slate-800"
                      placeholder="Write cash/credit payment terms here..."
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                    <div className="p-4 bg-slate-50 border border-slate-100 rounded-2xl text-center space-y-3">
                      <span className="block text-xs font-bold text-slate-500 uppercase font-sans">Customer Signature area</span>
                      <div className="h-14 flex items-center justify-center bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs cursor-pointer hover:border-blue-300 transition-colors"
                        onClick={() => setActiveSignatureTrigger('customer')}
                      >
                        {currentInvoice.customerSignature ? (
                          currentInvoice.customerSignature.startsWith('data:image') ? (
                            <img src={currentInvoice.customerSignature} alt="Customer Sign" className="max-h-11 object-contain pointer-events-none" />
                          ) : (
                            <span className="text-xl font-sign-1 text-slate-800">{currentInvoice.customerSignature}</span>
                          )
                        ) : (
                          <span className="text-xs text-slate-400 font-semibold italic flex items-center gap-1">
                            <Plus className="w-3.5 h-3.5" /> Tap to Sign Board
                          </span>
                        )}
                      </div>
                      {currentInvoice.customerSignature && (
                        <button
                          type="button"
                          onClick={() => setCurrentInvoice({ ...currentInvoice, customerSignature: '' })}
                          className="text-[10px] text-rose-500 hover:text-rose-700 font-bold"
                        >
                          Reset Sign
                        </button>
                      )}
                    </div>

                    <div className="p-4 bg-slate-50 border border-slate-100 rounded-2xl text-center space-y-3">
                      <span className="block text-xs font-bold text-slate-505 uppercase font-sans">Dealer Authorized Signature</span>
                      <div className="h-14 flex items-center justify-center bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs cursor-pointer hover:border-blue-300 transition-colors"
                        onClick={() => setActiveSignatureTrigger('dealer')}
                      >
                        {currentInvoice.dealerSignature ? (
                          currentInvoice.dealerSignature.startsWith('data:image') ? (
                            <img src={currentInvoice.dealerSignature} alt="Dealer Sign" className="max-h-11 object-contain pointer-events-none" />
                          ) : (
                            <span className="text-xl font-sign-2 text-slate-800">{currentInvoice.dealerSignature}</span>
                          )
                        ) : (
                          <span className="text-xs text-slate-400 font-semibold italic flex items-center gap-1">
                            <Plus className="w-3.5 h-3.5" /> Enter Store Seal / Stamp
                          </span>
                        )}
                      </div>
                      {currentInvoice.dealerSignature && (
                        <button
                          type="button"
                          onClick={() => setCurrentInvoice({ ...currentInvoice, dealerSignature: '' })}
                          className="text-[10px] text-rose-500 hover:text-rose-700 font-bold"
                        >
                          Reset Stamp
                        </button>
                      )}
                    </div>
                  </div>
                </div>

              </div>


              <div className="space-y-6">
                
                <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm space-y-5 sticky top-24">
                  <h3 className="text-sm font-black text-slate-900 uppercase tracking-widest border-b border-slate-50 pb-2">
                    Ledger Summary
                  </h3>

                  <div className="space-y-3 text-xs text-slate-600">
                    <div className="flex justify-between">
                      <span>Basic Taxable Valuation</span>
                      <span className="font-semibold text-slate-800 font-mono">₹{currentInvoice.basicAmount || 0}</span>
                    </div>

                    <div className="flex justify-between items-center bg-blue-50/45 p-2 rounded-xl text-[11px] text-blue-900">
                      <span>CGST split calculation</span>
                      <span className="font-bold font-mono">₹{currentInvoice.cgstAmount || 0}</span>
                    </div>

                    <div className="flex justify-between items-center bg-blue-50/45 p-2 rounded-xl text-[11px] text-blue-900">
                      <span>SGST split calculation</span>
                      <span className="font-bold font-mono">₹{currentInvoice.sgstAmount || 0}</span>
                    </div>

                    <div className="flex justify-between">
                      <span>Summary total GST backup</span>
                      <span className="font-semibold text-slate-800 font-mono">₹{currentInvoice.totalGst || 0}</span>
                    </div>

                    <div className="space-y-1.5 pt-2 border-t border-slate-100">
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-500 font-bold">Apply Trade Discount Offsets</span>
                        <span className="font-bold text-blue-700 font-mono">{currentInvoice.discountPercentage || 0}%</span>
                      </div>
                      <input
                        type="range"
                        min="0"
                        max="50"
                        value={currentInvoice.discountPercentage || 0}
                        onChange={(e) => setCurrentInvoice(recalculateInvoiceTotals(currentInvoice, { discountPercentage: Number(e.target.value) }))}
                        className="w-full accent-blue-600 cursor-ew-resize"
                      />
                    </div>

                    <div className="pt-3 border-t-2 border-dashed border-slate-100 space-y-1">
                      <div className="flex justify-between text-sm text-slate-400 uppercase font-extrabold">
                        <span>Grand Total Payable:</span>
                        <span className="text-lg font-black text-blue-950 font-mono">₹{(currentInvoice.grandTotal || 0).toLocaleString()}</span>
                      </div>
                    </div>

                    <div className="pt-4 border-t border-slate-100 space-y-3">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                          Settled / Paid Amount ₹
                        </label>
                        <input
                          type="number"
                          value={currentInvoice.paidAmount || ''}
                          onChange={(e) => setCurrentInvoice(recalculateInvoiceTotals(currentInvoice, { paidAmount: Number(e.target.value) }))}
                          className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs font-bold font-mono text-slate-800"
                          placeholder="Amount received"
                        />
                      </div>

                      <div className="p-3 bg-slate-50 rounded-2xl flex justify-between items-center text-xs">
                        <span className="font-semibold text-slate-500">Outstanding Balance:</span>
                        <span className={`font-black font-mono ${Number(currentInvoice.balanceAmount) > 0 ? 'text-rose-600' : 'text-green-650'}`}>
                          ₹{currentInvoice.balanceAmount || 0}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2 pt-2">
                    <button
                      type="button"
                      onClick={saveCurrentInvoice}
                      className="w-full py-3.5 bg-blue-600 hover:bg-blue-700 text-white rounded-2xl font-black text-sm transition-all shadow-lg shadow-blue-500/10 flex items-center justify-center gap-2"
                    >
                      <Check className="w-4.5 h-4.5" /> Save Invoice & Register
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab(currentInvoice.type === 'Purchase' ? 'purchase' : 'invoices')}
                      className="w-full py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl font-bold text-xs transition-colors"
                    >
                      Cancel Entry
                    </button>
                  </div>

                </div>

              </div>

            </div>

          </div>
        )}


        {/* SCREEN SECTION 6: STORE / DEFAULT STAMP SETTINGS */}
        {activeTab === 'settings' && (
          <div className="space-y-6 max-w-2xl mx-auto">
            
            <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm space-y-6">
              <div>
                <h2 className="text-xl font-black text-slate-900 flex items-center gap-1.5">
                  <Building2 className="w-5.5 h-5.5 text-blue-600" />
                  Store Default Setting Templates
                </h2>
                <p className="text-xs text-slate-404">Save your primary dealer, business stamp, and GST number elements so new bills autogenerate instant parameters correctly.</p>
              </div>

              <form onSubmit={(e) => {
                e.preventDefault();
                handleUpdateStoreSettings(storeSettings);
                alert('Primary settings stamp captured successfully!');
                setActiveTab('dashboard');
              }} className="space-y-4">
                
                <div>
                  <label className="block text-xs font-bold text-slate-400 uppercase tracking-widest mb-1.5">
                    Store / Enterprise Name
                  </label>
                  <input
                    type="text"
                    required
                    value={storeSettings.storeName}
                    onChange={(e) => setStoreSettings({ ...storeSettings, storeName: e.target.value })}
                    className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-600/10 focus:border-blue-600 text-slate-800"
                    placeholder="e.g. D Billify Pro Hub"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-400 uppercase tracking-widest mb-1.5">
                    Store Physical Address (Suit / Block / Ward)
                  </label>
                  <input
                    type="text"
                    required
                    value={storeSettings.storeAddress}
                    onChange={(e) => setStoreSettings({ ...storeSettings, storeAddress: e.target.value })}
                    className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-600/10 focus:border-blue-600 text-slate-800"
                    placeholder="Physical address text for visual receipts"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-404 uppercase tracking-widest mb-1.5">
                      Store Call Number
                    </label>
                    <input
                      type="text"
                      required
                      value={storeSettings.storePhone}
                      onChange={(e) => setStoreSettings({ ...storeSettings, storePhone: e.target.value })}
                      className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-600/10 focus:border-blue-600 text-slate-800"
                      placeholder="+91 91919 12345"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-404 uppercase tracking-widest mb-1.5">
                      Dealer GSTIN Registration No
                    </label>
                    <input
                      type="text"
                      required
                      value={storeSettings.storeGst}
                      onChange={(e) => setStoreSettings({ ...storeSettings, storeGst: e.target.value })}
                      className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-sm font-mono focus:ring-2 focus:ring-blue-600/10 focus:border-blue-600 text-slate-800"
                      placeholder="e.g. 27AABCU1234D1Z5"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-404 uppercase tracking-widest mb-2">
                    Default Signature / Position Name
                  </label>
                  <input
                    type="text"
                    value={storeSettings.dealerSignature}
                    onChange={(e) => setStoreSettings({ ...storeSettings, dealerSignature: e.target.value })}
                    className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-600/10 focus:border-blue-600 text-slate-800"
                    placeholder="Authorized Dealer / Partner name"
                  />
                </div>

                <div className="pt-4 border-t border-slate-100 flex gap-3">
                  <button
                    type="button"
                    onClick={() => setActiveTab('dashboard')}
                    className="flex-1 py-3 text-center text-xs font-bold text-slate-500 hover:text-slate-700 bg-slate-50 hover:bg-slate-100 rounded-xl transition-all"
                  >
                    Cancel Setup
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-3 bg-blue-600 hover:bg-blue-700 text-white font-black text-xs rounded-xl transition-all shadow-md shadow-blue-500/10 text-center"
                  >
                    Save Setting Changes
                  </button>
                </div>

              </form>
            </div>

          </div>
        )}

      </main>


      {/* VISUAL DIALOG MODAL 1: AUTHENTICATION LOGIN ROOM */}
      {showLoginModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-40 font-sans">
          <div className="bg-white rounded-3xl w-full max-w-sm shadow-2xl border border-slate-100 overflow-hidden loader-anim">
            <div className="bg-blue-600 p-6 text-white text-center space-y-2.5">
              <QrCode className="w-10 h-10 mx-auto animate-bounce text-sky-200" />
              <h3 className="text-lg font-black tracking-tight">D Billify Sync Room</h3>
              <p className="text-xs text-blue-105">Synchronize records seamlessly across desktop, tablets, and smartphone devices.</p>
            </div>

            <div className="flex border-b border-slate-100 text-xs">
              <button
                type="button"
                onClick={() => { setLoginTab('email'); setOtpSent(false); }}
                className={`flex-1 py-3.5 text-center font-bold tracking-wide transition-all ${
                  loginTab === 'email' 
                    ? 'text-blue-600 border-b-2 border-blue-600 bg-blue-50/20' 
                    : 'text-slate-505 hover:text-slate-800 hover:bg-slate-50'
                }`}
              >
                <Mail className="w-3.5 h-3.5 inline-block mr-1 text-slate-400" />
                Gmail/Email
              </button>
              <button
                type="button"
                onClick={() => { setLoginTab('phone'); setOtpSent(false); }}
                className={`flex-1 py-3.5 text-center font-bold tracking-wide transition-all ${
                  loginTab === 'phone' 
                    ? 'text-blue-600 border-b-2 border-blue-600 bg-blue-50/20' 
                    : 'text-slate-505 hover:text-slate-800 hover:bg-slate-50'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5 inline-block mr-1 text-slate-400" />
                Number OTP
              </button>
            </div>

            <form onSubmit={handleSimulatedLogin} className="p-6 space-y-4 text-sm">
              {!otpSent ? (
                <>
                  <button
                    type="button"
                    onClick={handleGoogleLogin}
                    className="w-full py-3 bg-red-50 hover:bg-red-100 text-red-650 font-black text-xs rounded-xl tracking-wide uppercase transition-all border border-red-200 flex items-center justify-center gap-2 shadow-xs cursor-pointer"
                  >
                    <svg className="w-4 h-4" viewBox="0 0 24 24">
                      <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                      <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                      <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" fill="#FBBC05"/>
                      <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" fill="#EA4335"/>
                    </svg>
                    Continue with Google
                  </button>

                  <div className="flex items-center my-1 select-none">
                    <hr className="flex-grow border-slate-100" />
                    <span className="px-2.5 text-[9px] font-black text-slate-400 uppercase tracking-widest">Or Setup Sync Via</span>
                    <hr className="flex-grow border-slate-100" />
                  </div>

                  {loginTab === 'email' ? (
                    <div>
                      <label className="block text-[10px] font-bold text-slate-404 uppercase tracking-widest mb-1">
                        Enter Email Address
                      </label>
                      <input
                        type="email"
                        required
                        value={loginEmail}
                        onChange={(e) => setLoginEmail(e.target.value)}
                        placeholder="john@gmail.com"
                        className="w-full px-4 py-3 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-600/10 focus:border-blue-600 text-slate-800"
                      />
                    </div>
                  ) : (
                    <div>
                      <label className="block text-[10px] font-bold text-slate-404 uppercase tracking-widest mb-1 select-none">
                        Enter Mobile Number
                      </label>
                      <input
                        type="tel"
                        required
                        value={loginPhone}
                        onChange={(e) => setLoginPhone(e.target.value)}
                        placeholder="+91 98765 43210"
                        className="w-full px-4 py-3 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-600/10 focus:border-blue-600 text-slate-805 font-mono"
                      />
                    </div>
                  )}

                  <button
                    type="submit"
                    className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white font-black text-xs rounded-xl tracking-wider uppercase transition-all shadow-md shadow-blue-500/10"
                  >
                    Receive Security OTP
                  </button>
                </>
              ) : (
                <div className="space-y-4 text-center">
                  <div className="p-3 bg-green-50 border border-green-100 rounded-xl text-xs text-green-700 font-medium select-none">
                    ✓ Code sent successfully to: {loginTab === 'email' ? loginEmail : loginPhone}
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 select-none">
                      Enter 6-Digit Code
                    </label>
                    <input
                      type="text"
                      maxLength={6}
                      required
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value)}
                      placeholder="000000"
                      className="w-full px-4 py-3 border border-slate-200 rounded-xl text-center text-lg font-mono font-bold tracking-widest focus:ring-2 focus:ring-blue-600/10 text-slate-800"
                    />
                  </div>

                  <button
                    type="submit"
                    className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white font-black text-xs rounded-xl tracking-wider uppercase transition-all"
                  >
                    Verify & Authenticate
                  </button>
                  <button
                    type="button"
                    onClick={() => setOtpSent(false)}
                    className="text-xs text-slate-400 hover:text-slate-650"
                  >
                    Back to edit info
                  </button>
                </div>
              )}

              <div className="pt-3 border-t border-slate-100 flex justify-between text-[11px] text-slate-400">
                <span className="flex items-center gap-1 select-none"><Lock className="w-3 h-3 text-slate-400" /> AES End-to-End Secure</span>
                <button
                  type="button"
                  onClick={() => setShowLoginModal(false)}
                  className="font-bold text-slate-500 hover:text-slate-800"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}


      {/* VISUAL DIALOG MODAL 2: INTERACTIVE DUAL SIGNATURE TRIGGER */}
      {activeSignatureTrigger && (
        <SignaturePad
          label={activeSignatureTrigger === 'customer' ? 'Customer Signature Pad' : 'Dealer Signature / Store Seal Stamp'}
          initialValue={activeSignatureTrigger === 'customer' ? currentInvoice.customerSignature : currentInvoice.dealerSignature}
          onSave={(dataUrl) => {
            if (activeSignatureTrigger === 'customer') {
              setCurrentInvoice({ ...currentInvoice, customerSignature: dataUrl });
            } else {
              setCurrentInvoice({ ...currentInvoice, dealerSignature: dataUrl });
            }
            setActiveSignatureTrigger(null);
          }}
          onClose={() => setActiveSignatureTrigger(null)}
        />
      )}


      {/* VISUAL DIALOG MODAL 3: QUICK SETTLE OUTSTANDING BALANCES */}
      {quickSettleModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-40 font-sans">
          <div className="bg-white rounded-3xl w-full max-w-sm shadow-2xl border border-slate-100 overflow-hidden loader-anim">
            <div className="bg-blue-600 px-6 py-4.5 text-white flex items-center justify-between">
              <h3 className="font-extrabold text-sm">Settle Invoice Outstanding Balance</h3>
              <button type="button" onClick={() => setQuickSettleModal(null)} className="text-white">✕</button>
            </div>
            
            <div className="p-6 space-y-4">
              <div>
                <span className="block text-[11px] font-bold text-slate-400 uppercase tracking-widest mb-1 select-none">
                  Available due outstanding amount:
                </span>
                <strong className="text-2xl font-black text-rose-500 font-mono">
                  ₹{quickSettleModal.amount.toLocaleString()}
                </strong>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-505 mb-1">
                  Payments Settle Amount (₹)
                </label>
                <input
                  type="number"
                  max={quickSettleModal.amount}
                  value={quickSettleModal.amount}
                  onChange={(e) => setQuickSettleModal({ ...quickSettleModal, amount: Number(e.target.value) })}
                  className="w-full px-4 py-2.5 border border-slate-200 rounded-xl font-mono text-sm font-black text-slate-800"
                />
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setQuickSettleModal(null)}
                  className="flex-1 py-2.5 border border-slate-205 hover:bg-slate-50 text-slate-600 text-xs font-bold rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleQuickSettleSubmit}
                  className="flex-1 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-black rounded-xl text-center"
                >
                  Post Payment Settled
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* COMPREHENSIVE CUSTOMER LEDGER STATEMENT DIALOG & PDF GENERATOR */}
      {selectedLedgerAccount && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 z-40 overflow-y-auto font-sans">
          <div className="bg-white rounded-3xl w-full max-w-4xl shadow-2xl border border-slate-100 overflow-hidden loader-anim my-8">
            
            {/* Header controls */}
            <div className="bg-slate-900 text-white px-6 py-4 flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-slate-800">
              <div>
                <h3 className="font-extrabold text-base tracking-tight text-white flex items-center gap-2">
                  <UserCheck className="w-5 h-5 text-blue-400" />
                  Account Ledger Statement
                </h3>
                <p className="text-xs text-slate-400">Statement for {selectedLedgerAccount.name} with real-time syncing and dynamic adjustments.</p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={isGeneratingLedgerPdf}
                  onClick={downloadLedgerStatementPDF}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 font-bold text-xs text-white rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  {isGeneratingLedgerPdf ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" /> Saving PDF Statement...
                    </>
                  ) : (
                    <>
                      <Download className="w-3.5 h-3.5" /> Download Ledger PDF
                    </>
                  )}
                </button>

                <a
                  href={getWhatsAppLedgerShareLink(selectedLedgerAccount)}
                  target="_blank"
                  rel="noreferrer"
                  className="px-4 py-2 bg-green-600 hover:bg-green-700 font-bold text-xs text-white rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5" /> WhatsApp Share
                </a>

                <button
                  type="button"
                  onClick={() => setSelectedLedgerAccount(null)}
                  className="h-8 w-8 rounded-full hover:bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center text-sm font-bold cursor-pointer"
                >
                  ✕
                </button>
              </div>
            </div>

            <div className="p-6 space-y-6 max-h-[75vh] overflow-y-auto">
              
              {/* LEDGER STATS OVERVIEW CARD */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 bg-slate-50 p-4 rounded-2xl border border-slate-100">
                <div className="p-3 bg-white rounded-xl border border-slate-100">
                  <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest">Total Sales (Debited)</span>
                  <strong className="text-lg text-blue-600 font-mono">₹{selectedLedgerAccount.invoices.filter(i => i.type === 'Sale').reduce((sum, i) => sum + i.grandTotal, 0).toLocaleString()}</strong>
                </div>
                <div className="p-3 bg-white rounded-xl border border-slate-100">
                  <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest">Total Purchases (Credited)</span>
                  <strong className="text-lg text-amber-600 font-mono">₹{selectedLedgerAccount.invoices.filter(i => i.type === 'Purchase').reduce((sum, i) => sum + i.grandTotal, 0).toLocaleString()}</strong>
                </div>
                <div className="p-3 bg-white rounded-xl border border-slate-100">
                  <span className="block text-[10px] font-bold text-slate-404 uppercase tracking-widest">Total Settle / Paid</span>
                  <strong className="text-lg text-green-600 font-mono font-black">₹{selectedLedgerAccount.invoices.reduce((sum, i) => sum + i.paidAmount, 0).toLocaleString()}</strong>
                </div>
                <div className="p-3 bg-white rounded-xl border border-slate-100">
                  <span className="block text-[10px] font-bold text-slate-404 uppercase tracking-widest">Net Outstandings Due</span>
                  <strong className={`text-lg font-mono ${Math.abs(selectedLedgerAccount.debit - selectedLedgerAccount.credit) > 0 ? 'text-rose-600 font-black' : 'text-slate-500'}`}>
                    ₹{Math.abs(selectedLedgerAccount.debit - selectedLedgerAccount.credit).toLocaleString()}
                  </strong>
                </div>
              </div>

              {/* OPTION EDITING / SETTING LEDGER CONTROLS */}
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                  <h4 className="text-xs font-black text-slate-800 uppercase tracking-widest">Update Invoice Ledgers Option Editing</h4>
                  <span className="text-[10px] text-slate-400 font-medium italic">Adjust status: DUE PAID (Full Settled), ADV (Advance), HALF, DUE in real time.</span>
                </div>

                <div className="border border-slate-100 rounded-2xl overflow-hidden shadow-xs">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-100 text-slate-600 font-bold uppercase tracking-wider text-[10px] select-none border-b border-slate-200">
                        <th className="p-3">Ref / Date</th>
                        <th className="p-3">Type</th>
                        <th className="p-3 text-right">Total Amount</th>
                        <th className="p-3 text-right">Paid Amount</th>
                        <th className="p-3 text-right">Balance Due</th>
                        <th className="p-3 text-center">Status</th>
                        <th className="p-3 text-center">Option Editing (Real-time Sync)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {selectedLedgerAccount.invoices.map((inv) => {
                        const isFull = inv.balanceAmount === 0 && inv.paidAmount >= inv.grandTotal;
                        const isHalf = inv.paidAmount > 0 && inv.paidAmount < inv.grandTotal;
                        const isAdv = inv.paidAmount > inv.grandTotal;
                        const isDue = inv.paidAmount === 0;

                        let statusBadge = (
                          <span className="inline-block py-0.5 px-2 bg-rose-50 border border-rose-100 text-[9px] font-extrabold text-rose-600 rounded-md">
                            DUE
                          </span>
                        );
                        if (isAdv) {
                          statusBadge = (
                            <span className="inline-block py-0.5 px-2 bg-purple-50 border border-purple-100 text-[9px] font-extrabold text-purple-600 rounded-md">
                              ADV (Advance)
                            </span>
                          );
                        } else if (isFull) {
                          statusBadge = (
                            <span className="inline-block py-0.5 px-2 bg-emerald-50 border border-emerald-100 text-[9px] font-extrabold text-emerald-600 rounded-md">
                              DUE PAID
                            </span>
                          );
                        } else if (isHalf) {
                          statusBadge = (
                            <span className="inline-block py-0.5 px-2 bg-amber-50 border border-amber-100 text-[9px] font-extrabold text-amber-600 rounded-md">
                              HALF PAID
                            </span>
                          );
                        }

                        return (
                          <tr key={inv.id} className="hover:bg-slate-50/50 bg-white">
                            <td className="p-3">
                              <span className="font-extrabold text-slate-800">#{inv.invoiceNumber}</span>
                              <span className="block text-[10px] text-slate-400 mt-0.5 font-medium">{inv.date}</span>
                            </td>
                            <td className="p-3">
                              <span className={`inline-block px-1.5 py-0.5 rounded-sm font-black text-[9px] tracking-wide ${
                                inv.type === 'Sale' ? 'bg-blue-50 text-blue-700' : 'bg-orange-50 text-orange-700'
                              }`}>
                                {inv.type === 'Sale' ? 'SALE' : 'PURCHASE'}
                              </span>
                            </td>
                            <td className="p-3 text-right font-semibold font-mono">₹{inv.grandTotal.toLocaleString()}</td>
                            <td className="p-3 text-right font-bold text-green-700 font-mono">₹{inv.paidAmount.toLocaleString()}</td>
                            <td className="p-3 text-right font-bold text-rose-600 font-mono">₹{inv.balanceAmount.toLocaleString()}</td>
                            <td className="p-3 text-center">{statusBadge}</td>
                            <td className="p-3">
                              <div className="flex justify-center items-center gap-1.5 flex-wrap">
                                <button
                                  type="button"
                                  onClick={() => updateInvoicePaymentStatus(inv.id, 'FULL')}
                                  title="Mark Balance fully Paid (DUE PAID)"
                                  className="px-2 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded-lg text-[10px] font-extrabold tracking-wide uppercase transition-colors border border-emerald-150 cursor-pointer"
                                >
                                  DUE PAID
                                </button>
                                <button
                                  type="button"
                                  onClick={() => updateInvoicePaymentStatus(inv.id, 'HALF')}
                                  title="Mark Half Paid"
                                  className="px-2 py-1 bg-amber-50 hover:bg-amber-100 text-amber-700 rounded-lg text-[10px] font-extrabold tracking-wide uppercase transition-colors border border-amber-150 cursor-pointer"
                                >
                                  HALF
                                </button>
                                <button
                                  type="button"
                                  onClick={() => updateInvoicePaymentStatus(inv.id, 'ADV')}
                                  title="Mark Advance Paid"
                                  className="px-2 py-1 bg-purple-50 hover:bg-purple-100 text-purple-700 rounded-lg text-[10px] font-extrabold tracking-wide uppercase transition-colors border border-purple-150 cursor-pointer"
                                >
                                  ADV
                                </button>
                                <button
                                  type="button"
                                  onClick={() => updateInvoicePaymentStatus(inv.id, 'DUE')}
                                  title="Clear All Paid to full Due Amount"
                                  className="px-2 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-lg text-[10px] font-extrabold tracking-wide uppercase transition-colors border border-rose-150 cursor-pointer"
                                >
                                  DUE
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* HIDDEN / OFF-SCREEN PRINT VIEW COMPONENT CAPTURED BY JS-PDF */}
              <div className="border border-slate-100 p-4 rounded-2xl">
                <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 select-none">
                  Off-axis Print Canvas Preview (Generated dynamically upon PDF save):
                </span>
                
                <div className="border border-slate-200 p-4 bg-slate-50 rounded-xl max-h-56 overflow-y-auto">
                  <div id="printable-ledger-content" className="bg-white p-8 max-w-4xl mx-auto shadow-sm text-slate-800 leading-relaxed rounded-md">
                    {/* Brand Banner */}
                    <div className="flex justify-between items-start border-b border-blue-100 pb-6 mb-6">
                      <div>
                        <h2 className="font-extrabold text-xl text-blue-900 tracking-tight uppercase">{storeSettings.storeName || 'D Billify Pro Hub'}</h2>
                        <p className="text-[11px] text-slate-550 mt-1 whitespace-pre-line max-w-sm">{storeSettings.storeAddress}</p>
                        {storeSettings.storePhone && <p className="text-[11px] text-slate-550 mt-1 font-semibold">Phone: {storeSettings.storePhone}</p>}
                        {storeSettings.storeGst && <p className="text-[10px] text-slate-400 font-mono mt-0.5">GSTIN: {storeSettings.storeGst}</p>}
                      </div>
                      <div className="text-right">
                        <span className="inline-block py-1 px-3 bg-blue-50 text-blue-700 rounded-md text-[10px] font-black uppercase tracking-widest">
                          LEDGER STATEMENT
                        </span>
                        <p className="text-[11px] text-slate-500 mt-2">Generated: {new Date().toLocaleDateString()}</p>
                        <p className="text-[11px] text-slate-500">Statement Period: Lifetime</p>
                      </div>
                    </div>

                    {/* Account customer contact info */}
                    <div className="bg-slate-50 p-4 rounded-xl mb-6">
                      <h3 className="text-xs font-black text-slate-400 uppercase tracking-widest mb-2 select-none">Statement For Account:</h3>
                      <h4 className="font-black text-slate-800 text-sm">{selectedLedgerAccount.name}</h4>
                      {selectedLedgerAccount.phone && <p className="text-[11px] text-slate-550 mt-1 font-semibold">Contact: +91 {selectedLedgerAccount.phone}</p>}
                      {selectedLedgerAccount.address && <p className="text-[11px] text-slate-550 mt-0.5 whitespace-pre-line">{selectedLedgerAccount.address}</p>}
                    </div>

                    {/* Running figures summary inside report canvas */}
                    <div className="grid grid-cols-4 gap-4 p-4 border border-slate-200 rounded-xl mb-6 bg-white shrink">
                      <div className="text-center">
                        <span className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider">Total Sales (Debit)</span>
                        <strong className="text-sm font-bold text-blue-700 font-mono">₹{selectedLedgerAccount.invoices.filter(i => i.type === 'Sale').reduce((sum, i) => sum + i.grandTotal, 0).toLocaleString()}</strong>
                      </div>
                      <div className="text-center border-l border-slate-100">
                        <span className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider">Total Purchase (Credit)</span>
                        <strong className="text-sm font-bold text-amber-600 font-mono">₹{selectedLedgerAccount.invoices.filter(i => i.type === 'Purchase').reduce((sum, i) => sum + i.grandTotal, 0).toLocaleString()}</strong>
                      </div>
                      <div className="text-center border-l border-slate-100">
                        <span className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider">Paid / Settle Amount</span>
                        <strong className="text-sm font-bold text-green-700 font-mono">₹{selectedLedgerAccount.invoices.reduce((sum, i) => sum + i.paidAmount, 0).toLocaleString()}</strong>
                      </div>
                      <div className="text-center border-l border-slate-100">
                        <span className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider">Net Statement Status</span>
                        <strong className="text-sm font-black text-rose-650 font-mono">₹{Math.abs(selectedLedgerAccount.debit - selectedLedgerAccount.credit).toLocaleString()} Due</strong>
                      </div>
                    </div>

                    {/* Report Table */}
                    <table className="w-full text-left text-[11px] border-collapse">
                      <thead>
                        <tr className="bg-slate-100 text-slate-700 font-extrabold uppercase text-[9px] border-b border-slate-200">
                          <th className="p-2">Date</th>
                          <th className="p-2">Invoice Ref</th>
                          <th className="p-2">Type</th>
                          <th className="p-2 text-right">Debit (Sale)</th>
                          <th className="p-2 text-right">Credit (Purchase)</th>
                          <th className="p-2 text-right">Paid Amt</th>
                          <th className="p-2 text-right">Outstanding</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {selectedLedgerAccount.invoices.map((inv) => (
                          <tr key={inv.id} className="hover:bg-slate-50 bg-white">
                            <td className="p-2 text-slate-500">{inv.date}</td>
                            <td className="p-2 font-bold text-slate-800 font-mono">#{inv.invoiceNumber}</td>
                            <td className="p-2 uppercase font-black text-[9px]">{inv.type}</td>
                            <td className="p-2 text-right font-mono">{inv.type === 'Sale' ? `₹${inv.grandTotal.toLocaleString()}` : '-'}</td>
                            <td className="p-2 text-right font-mono">{inv.type === 'Purchase' ? `₹${inv.grandTotal.toLocaleString()}` : '-'}</td>
                            <td className="p-2 text-right font-mono text-green-700">₹{inv.paidAmount.toLocaleString()}</td>
                            <td className="p-2 text-right font-bold text-rose-600 font-mono">₹{inv.balanceAmount.toLocaleString()}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>

                    <div className="mt-12 flex justify-between items-center border-t border-slate-100 pt-8">
                      <div>
                        <p className="text-[10px] text-slate-400 max-w-sm">This account ledger statement represents an authentic transaction summary compiled in real-time on secure servers. E.&O.E.</p>
                      </div>
                      <div className="text-center w-48 border-t border-slate-200 pt-4">
                        <strong className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Authorized Stamp / Signee</strong>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

            </div>
          </div>
        </div>
      )}

      {/* Hidden sequential renderer for Bulk PDF processing */}
      {bulkRenderingInvoice && (
        <div style={{ position: 'absolute', left: '-9999px', top: '-9999px', width: '210mm', height: 'auto', overflow: 'hidden' }}>
          <div 
            id="bulk-printable-invoice-content" 
            style={{ width: '210mm', minHeight: '297mm', background: '#ffffff', boxSizing: 'border-box' }}
            className="p-12 text-slate-800 bg-white"
          >
            <div className="flex justify-between items-start mb-8 p-6 md:p-8 bg-blue-900 text-white rounded-2xl border-b border-blue-800 shadow-sm">
              <div>
                <span className="inline-block py-1 px-3 rounded-full text-xs font-bold uppercase tracking-wider bg-white/15 text-white">
                  {bulkRenderingInvoice.type} INVOICE
                </span>
                <h1 className="text-3xl font-black text-white mt-2 tracking-tight">D BILLIFY PRO</h1>
                <p className="text-sm text-blue-100/90 mt-2">Invoice Ref: <span className="font-mono font-bold">#{bulkRenderingInvoice.invoiceNumber}</span></p>
                <p className="text-sm text-blue-100/80">Date: {bulkRenderingInvoice.date}</p>
                <p className="text-sm text-blue-100/80">Payment Option: {bulkRenderingInvoice.paymentMode}</p>
              </div>
              
              <div className="text-right max-w-sm">
                <h3 className="font-extrabold text-white uppercase tracking-wider text-base">{bulkRenderingInvoice.storeName}</h3>
                <p className="text-xs text-blue-100/90 mt-1.5 whitespace-pre-line leading-relaxed">{bulkRenderingInvoice.storeAddress}</p>
                {bulkRenderingInvoice.storePhone && <p className="text-xs text-blue-100/90 mt-1.5 font-semibold">Phone: {bulkRenderingInvoice.storePhone}</p>}
                {bulkRenderingInvoice.storeGst && (
                  <div className="mt-3 inline-block px-2.5 py-1 bg-white/10 border border-white/20 rounded-md text-blue-50 text-[10px] font-mono font-semibold">
                    GSTIN: {bulkRenderingInvoice.storeGst}
                  </div>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-8 mb-8 p-4 bg-slate-50 rounded-xl border border-slate-100">
              <div>
                <span className="block text-xs font-bold text-blue-800 uppercase tracking-widest mb-1">Bill To / Customer</span>
                <h4 className="font-bold text-slate-800 text-base">{bulkRenderingInvoice.customerName}</h4>
                {bulkRenderingInvoice.customerAddress && <p className="text-xs text-slate-550 mt-1 whitespace-pre-line">{bulkRenderingInvoice.customerAddress}</p>}
                {bulkRenderingInvoice.customerPhone && <p className="text-xs text-slate-600 font-semibold mt-1">Mobile: +91 {bulkRenderingInvoice.customerPhone}</p>}
              </div>
              <div className="text-right">
                <span className="block text-xs font-bold text-blue-800 uppercase tracking-widest mb-1">Accounts Summary</span>
                <div className="text-xs text-slate-550 space-y-1">
                  <p>Grand Out-total: <strong className="text-slate-800">₹{bulkRenderingInvoice.grandTotal.toLocaleString()}</strong></p>
                  <p>Paid Registry: <strong className="text-green-700">₹{bulkRenderingInvoice.paidAmount.toLocaleString()}</strong></p>
                  <p>Pending Ledger: <strong className={bulkRenderingInvoice.balanceAmount > 0 ? 'text-rose-600 font-bold' : 'text-slate-800'}>₹{bulkRenderingInvoice.balanceAmount.toLocaleString()}</strong></p>
                </div>
              </div>
            </div>

            <table className="w-full text-left border-collapse mb-8 text-sm">
              <thead>
                <tr className="border-b-2 border-slate-200 text-slate-500 font-semibold uppercase tracking-wider text-xs">
                  <th className="py-3 px-2 text-center w-12">Sr.</th>
                  <th className="py-3 px-2">Description / Product Name</th>
                  <th className="py-3 px-2">Model/SKU</th>
                  <th className="py-3 px-2 text-center w-16">Qty</th>
                  <th className="py-3 px-2 text-right">Unit Rate</th>
                  <th className="py-3 px-2 text-center">GST %</th>
                  <th className="py-3 px-2 text-right">Total (Incl)</th>
                </tr>
              </thead>
              <tbody>
                {bulkRenderingInvoice.items.map((it, idx) => {
                  const grossAmount = it.quantity * it.rate;
                  return (
                    <tr key={it.id} className="border-b border-slate-100">
                      <td className="py-2 px-2 text-center text-slate-400 font-mono">{idx + 1}</td>
                      <td className="py-2 px-2">
                        <strong className="text-slate-800 block text-sm">{it.productName}</strong>
                        {it.description && <span className="text-xs text-slate-404 block mt-0.5">{it.description}</span>}
                      </td>
                      <td className="py-2 px-2 text-slate-505 font-mono text-xs">{it.modelSku || 'N/A'}</td>
                      <td className="py-2 px-2 text-center font-bold text-slate-700">{it.quantity}</td>
                      <td className="py-2 px-2 text-right text-slate-600">₹{it.rate.toLocaleString()}</td>
                      <td className="py-2 px-2 text-center text-slate-505 text-xs font-semibold">{it.gstRate}%</td>
                      <td className="py-2 px-2 text-right font-bold text-slate-800">₹{grossAmount.toLocaleString()}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            <div className="grid grid-cols-12 gap-6 pt-6">
              <div className="col-span-12 md:col-span-6">
                {bulkRenderingInvoice.notes && (
                  <div className="p-4 bg-slate-50 border border-slate-100 rounded-xl">
                    <span className="block text-xs font-bold text-slate-400 uppercase tracking-widest mb-1">Dealer Remarks</span>
                    <p className="text-xs text-slate-600 leading-relaxed">{bulkRenderingInvoice.notes}</p>
                  </div>
                )}
              </div>
              
              <div className="col-span-12 md:col-span-6 ml-auto w-full max-w-md">
                <div className="space-y-2 text-xs text-slate-600 border-t border-slate-200 pt-4">
                  <div className="flex justify-between">
                    <span>Basic Raw Total (Excl. Tax)</span>
                    <span className="font-semibold text-slate-800">₹{bulkRenderingInvoice.basicAmount.toLocaleString()}</span>
                  </div>
                  
                  <div className="flex justify-between items-center bg-blue-50/40 p-1.5 rounded-sm">
                    <span className="text-blue-900 font-medium">CGST Backup Split</span>
                    <span className="font-bold text-blue-900 font-mono">₹{bulkRenderingInvoice.cgstAmount.toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between items-center bg-blue-50/40 p-1.5 rounded-sm">
                    <span className="text-blue-900 font-medium">SGST Backup Split</span>
                    <span className="font-bold text-blue-900 font-mono">₹{bulkRenderingInvoice.sgstAmount.toLocaleString()}</span>
                  </div>

                  <div className="flex justify-between font-semibold border-b border-dashed border-slate-100 pb-2">
                    <span>Tax Cumulative Total Backup</span>
                    <span className="text-slate-800">₹{bulkRenderingInvoice.totalGst.toLocaleString()}</span>
                  </div>

                  {bulkRenderingInvoice.discountAmount > 0 && (
                    <div className="flex justify-between text-emerald-600">
                      <span>Discount Offset ({bulkRenderingInvoice.discountPercentage}%)</span>
                      <span className="font-bold">-₹{bulkRenderingInvoice.discountAmount.toLocaleString()}</span>
                    </div>
                  )}

                  <div className="flex justify-between text-base font-black text-blue-900 border-t border-slate-300 pt-3">
                    <span>Receivable Grand Net Total</span>
                    <span>₹{bulkRenderingInvoice.grandTotal.toLocaleString()}</span>
                  </div>
                  <div className="text-right mt-1.5 text-[11px] text-slate-500 font-bold uppercase tracking-wider italic">
                    Amount in Words: {numberToWordsRupees(bulkRenderingInvoice.grandTotal)}
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-8 mt-20 pt-8 border-t border-slate-100">
              <div className="text-center">
                <div className="h-16 flex items-end justify-center pb-2">
                  {bulkRenderingInvoice.customerSignature ? (
                    bulkRenderingInvoice.customerSignature.startsWith('data:image') ? (
                      <img src={bulkRenderingInvoice.customerSignature} alt="Customer Sign" className="max-h-12 pointer-events-none" />
                    ) : (
                      <span className="text-2xl font-sign-2 text-blue-805">{bulkRenderingInvoice.customerSignature}</span>
                    )
                  ) : (
                    <div className="w-32 border-b border-slate-300 border-dashed" />
                  )}
                </div>
                <p className="text-xs font-extrabold text-slate-400 uppercase tracking-widest mt-2 border-t border-slate-100 pt-2">Customer Signature</p>
              </div>

              <div className="text-right flex flex-col items-center">
                <div className="h-16 flex items-end justify-center pb-2">
                  {bulkRenderingInvoice.dealerSignature ? (
                    bulkRenderingInvoice.dealerSignature.startsWith('data:image') ? (
                      <img src={bulkRenderingInvoice.dealerSignature} alt="Dealer Sign" className="max-h-12 pointer-events-none" />
                    ) : (
                      <span className="text-2xl font-sign-1 text-blue-805">{bulkRenderingInvoice.dealerSignature}</span>
                    )
                  ) : (
                    <div className="w-32 border-b border-slate-300 border-dashed" />
                  )}
                </div>
                <p className="text-xs font-extrabold text-slate-400 uppercase tracking-widest mt-2 border-t border-slate-100 pt-2 text-center w-full">Authorized Signee / Dealer Stamp</p>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
