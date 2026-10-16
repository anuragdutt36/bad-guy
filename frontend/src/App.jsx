import React, { useState, useEffect, useMemo } from 'react';
import { GoogleOAuthProvider } from '@react-oauth/google';
import { Zap } from 'lucide-react';
import Header from './components/Header.jsx';
import LedgerTab from './components/LedgerTab.jsx';
import NewBillTab from './components/NewBillTab.jsx';
import FriendPaymentModal from './components/FriendPaymentModal.jsx';
import PublicPaymentPage from './components/PublicPaymentPage.jsx';
import LoginScreen from './components/LoginScreen.jsx';
import PhoneVerificationModal from './components/PhoneVerificationModal.jsx';
import {
  fetchBills,
  fetchMyLedgerApi,
  claimPaidApi,
  createBillApi,
  updateDebtorApi,
  nudgeDebtorApi,
  runCronNowApi,
  addContactApi,
  loginWithGoogleApi,
  fetchCurrentUserApi,
  setAuthToken,
  getAuthToken,
  markPaidPublicApi,
  updateProfileApi,
  deleteBillApi,
  deleteDebtorApi
} from './api.js';

// Fallback Google Client ID from environment
const GOOGLE_CLIENT_ID =
  import.meta.env.VITE_GOOGLE_CLIENT_ID || 'your-google-client-id.apps.googleusercontent.com';

// Initial Roommates Directory (starts empty, user adds their friends)
const INITIAL_CONTACTS = [];

export default function App() {
  // --- DETECT PUBLIC PAYMENT RECEIPT ROUTE: /pay/:billId/:debtorId ---
  const publicRouteMatch = useMemo(() => {
    const pathname = window.location.pathname;
    if (pathname.startsWith('/pay/')) {
      const parts = pathname.split('/').filter(Boolean);
      if (parts.length >= 3) {
        return { billId: parts[1], debtorId: parts[2] };
      }
    }
    return null;
  }, []);

  // If public friend payment link, render standalone thermal receipt without authentication requirement
  if (publicRouteMatch) {
    return (
      <PublicPaymentPage
        billId={publicRouteMatch.billId}
        debtorId={publicRouteMatch.debtorId}
      />
    );
  }

  return <AuthenticatedApp />;
}

function AuthenticatedApp() {
  // --- AUTHENTICATION STATE ---
  const [currentUser, setCurrentUser] = useState(() => {
    try {
      const savedUser = localStorage.getItem('settle_os_user');
      if (savedUser) {
        const parsed = JSON.parse(savedUser);
        // Clear old demo account if present
        if (parsed?.sub?.includes('aryan') || parsed?.name?.includes('Aryan')) {
          localStorage.removeItem('settle_os_user');
          localStorage.removeItem('settle_os_token');
          return null;
        }
        return parsed;
      }
      return null;
    } catch {
      return null;
    }
  });
  const [isAuthChecking, setIsAuthChecking] = useState(true);

  // --- USER PROFILE & SETTINGS ---
  const [payerProfile, setPayerProfile] = useState({
    name: currentUser?.name || '',
    phone: currentUser?.phone || '',
    upiId: currentUser?.defaultUpiId || '',
    cronTime: '10:00 AM IST',
    channel: 'CENTRAL_WHATSAPP_BOT',
    botVirtualNumber: 'BADGUY. CENTRAL DISPATCHER'
  });

  const [bills, setBills] = useState([]);
  const [billsIOwe, setBillsIOwe] = useState([]);
  const [contacts, setContacts] = useState(INITIAL_CONTACTS);
  const [activeTab, setActiveTab] = useState('LEDGER');

  // Selected Debtor for WhatsApp Preview
  const [previewTarget, setPreviewTarget] = useState({
    billId: '',
    debtorId: ''
  });

  // Debtor Web Portal Preview Modal
  const [portalModal, setPortalModal] = useState(null);
  const [portalUtrInput, setPortalUtrInput] = useState('');
  const [showVerificationModal, setShowVerificationModal] = useState(false);

  // Cron Dispatch & Nudge State
  const [cronLogs, setCronLogs] = useState([]);
  const [isRunningCron, setIsRunningCron] = useState(false);
  const [isNudging, setIsNudging] = useState(false);
  const [toastMessage, setToastMessage] = useState(null);

  // New Bill Form State
  const [newBillTitle, setNewBillTitle] = useState('');
  const [newBillTotal, setNewBillTotal] = useState('');
  const [splitMode, setSplitMode] = useState('EQUAL');
  const [settlementMode, setSettlementMode] = useState('whatsapp_reply');
  const [includeSelfInSplit, setIncludeSelfInSplit] = useState(true);
  const [selectedContactIds, setSelectedContactIds] = useState([]);
  const [customAmounts, setCustomAmounts] = useState({});
  const [newContactName, setNewContactName] = useState('');
  const [newContactPhone, setNewContactPhone] = useState('+91 ');

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3800);
  };

  // --- REUSABLE LOADER FOR USER DATA & PLATFORM BILLS ---
  const loadUserData = async () => {
    try {
      const data = await fetchMyLedgerApi();
      if (data) {
        if (data.owedToMe) {
          setBills(data.owedToMe);
          if (data.owedToMe.length > 0 && data.owedToMe[0].debtors?.length > 0) {
            setPreviewTarget({
              billId: data.owedToMe[0].id,
              debtorId: data.owedToMe[0].debtors[0].id
            });
          }
        } else if (data.bills) {
          setBills(data.bills);
          if (data.bills.length > 0 && data.bills[0].debtors?.length > 0) {
            setPreviewTarget({
              billId: data.bills[0].id,
              debtorId: data.bills[0].debtors[0].id
            });
          }
        }

        if (data.iOwe) {
          setBillsIOwe(data.iOwe);
        }

        if (data.contacts && data.contacts.length > 0) {
          setContacts(data.contacts);
        }
        if (data.payerProfile) {
          setPayerProfile((prev) => ({
            ...prev,
            name: currentUser?.name || data.payerProfile.name || prev.name,
            phone: currentUser?.phone || data.payerProfile.phone || prev.phone,
            upiId: data.payerProfile.upiId || currentUser?.defaultUpiId || prev.upiId
          }));
        }
        if (data.logs && data.logs.length > 0) {
          setCronLogs(data.logs);
        }
      }
    } catch (err) {
      console.warn('[LOAD USER DATA ERROR]', err.message);
    }
  };

  // --- CHECK SESSION ON MOUNT ---
  useEffect(() => {
    async function verifySession() {
      const token = getAuthToken();
      if (token) {
        const me = await fetchCurrentUserApi();
        console.log("[VERIFY_SESSION]", JSON.stringify(me));
        if (me && me.user) {
          setCurrentUser(me.user);
          localStorage.setItem('settle_os_user', JSON.stringify(me.user));
          setPayerProfile((prev) => ({
            ...prev,
            name: me.user.name || prev.name,
            phone: me.user.phone || prev.phone,
            upiId: me.user.defaultUpiId || prev.upiId
          }));
          // If phone is not verified yet, prompt to verify via WhatsApp OTP
          if (!me.user.isPhoneVerified || !me.user.phone || !me.user.phone.trim()) {
            setShowVerificationModal(true);
          }
        } else {
          setCurrentUser(null);
          localStorage.removeItem('settle_os_user');
          setAuthToken(null);
        }
      }
      setIsAuthChecking(false);
    }
    verifySession();
  }, []);

  // --- FETCH USER-SCOPED DATA ONCE LOGGED IN ---
  useEffect(() => {
    if (!currentUser) return;
    loadUserData();
  }, [currentUser]);

  // --- AUTHENTICATION HANDLERS ---
  const handleLoginSuccess = async ({ credential, isDemo, demoUser }) => {
    try {
      const res = await loginWithGoogleApi(credential, isDemo, demoUser);
      if (res && res.user) {
        setCurrentUser(res.user);
        localStorage.setItem('settle_os_user', JSON.stringify(res.user));
        setPayerProfile((prev) => ({
          ...prev,
          name: res.user.name || prev.name,
          phone: res.user.phone || prev.phone,
          upiId: res.user.defaultUpiId || prev.upiId
        }));
        showToast(`Welcome, ${res.user.name.split(' ')[0]}!`);
        // If phone is not verified yet, prompt immediately
        if (!res.user.isPhoneVerified || !res.user.phone || !res.user.phone.trim()) {
          setShowVerificationModal(true);
        }
      }
    } catch (err) {
      showToast('Login failed: ' + err.message);
      throw err;
    }
  };

  const handleVerificationSuccess = async (verifiedUser) => {
    setCurrentUser((prev) => ({
      ...prev,
      ...verifiedUser
    }));
    localStorage.setItem(
      'settle_os_user',
      JSON.stringify({ ...(currentUser || {}), ...verifiedUser })
    );
    setPayerProfile((prev) => ({
      ...prev,
      name: verifiedUser.name || prev.name,
      phone: verifiedUser.phone || prev.phone,
      upiId: verifiedUser.defaultUpiId || prev.upiId
    }));
    setShowVerificationModal(false);
    showToast('Mobile verified! Synchronized all shared expenses & receivables.');
    await loadUserData();
  };

  const handleLogout = () => {
    setAuthToken(null);
    setCurrentUser(null);
    localStorage.removeItem('settle_os_user');
    setBills([]);
    setBillsIOwe([]);
    showToast('Signed out of BADGUY.');
  };

  // --- DEBTOR CLAIMS PAYMENT ON BILL THEY OWE ---
  const handleDebtorClaimPaid = async (billId, debtorId) => {
    // Optimistic UI update
    setBillsIOwe((prev) =>
      prev.map((b) => {
        if (b.id !== billId) return b;
        return {
          ...b,
          myDebt: {
            ...b.myDebt,
            status: 'claimed_paid',
            utrNote: 'Claimed paid via web dashboard'
          }
        };
      })
    );
    showToast('Payment claimed! Counterparty alerted via WhatsApp to audit bank funds.');

    try {
      const res = await claimPaidApi(billId, debtorId);
      if (res && res.debtor) {
        setBillsIOwe((prev) =>
          prev.map((b) => {
            if (b.id !== billId) return b;
            return {
              ...b,
              myDebt: {
                ...b.myDebt,
                status: res.debtor.status,
                utrNote: res.debtor.utrNote
              }
            };
          })
        );
      }
    } catch (err) {
      showToast('Error claiming payment: ' + err.message);
    }
  };

  // --- COMPUTED METRICS ---
  const metrics = useMemo(() => {
    let totalOwedToYou = 0;
    let waitingVerification = 0;
    let totalSettled = 0;
    let activeBotsCount = 0;
    let totalYouOwe = 0;

    bills.forEach((bill) => {
      (bill.debtors || []).forEach((d) => {
        const isUnpaid = d.status === 'unpaid' || d.status === 'UNPAID';
        const isClaimed = d.status === 'claimed_paid' || d.status === 'WAITING_CONFIRMATION';
        const isPaid = d.status === 'paid' || d.status === 'SETTLED';

        if (isUnpaid) {
          totalOwedToYou += d.amount;
          activeBotsCount += 1;
        } else if (isClaimed) {
          waitingVerification += d.amount;
        } else if (isPaid) {
          totalSettled += d.amount;
        }
      });
    });

    billsIOwe.forEach((b) => {
      if (b.myDebt && (b.myDebt.status === 'unpaid' || b.myDebt.status === 'UNPAID')) {
        totalYouOwe += b.myDebt.amount;
      }
    });

    return { totalOwedToYou, waitingVerification, totalSettled, activeBotsCount, totalYouOwe };
  }, [bills, billsIOwe]);

  // --- CENTRAL WHATSAPP NUDGE DISPATCHER ---
  const handleNudgeDebtor = async (billId, debtorId) => {
    setIsNudging(true);
    try {
      const res = await nudgeDebtorApi(billId, debtorId);
      if (res && res.success) {
        showToast(res.message || 'WhatsApp reminder dispatched successfully!');
        if (res.bill) {
          setBills((prev) => prev.map((b) => (b.id === res.bill.id ? res.bill : b)));
        }
      }
    } catch (err) {
      showToast('Could not send WhatsApp nudge: ' + err.message);
    } finally {
      setIsNudging(false);
    }
  };

  // --- VERIFY BANK PAYMENT ---
  const handleVerifyPayment = async (billId, debtorId) => {
    setBills((prev) =>
      prev.map((b) => {
        if (b.id !== billId) return b;
        return {
          ...b,
          debtors: b.debtors.map((d) =>
            d.id === debtorId ? { ...d, status: 'paid' } : d
          )
        };
      })
    );
    showToast('Payment Verified! Balance reconciled and dispatch permanently deactivated.');

    try {
      await updateDebtorApi(billId, debtorId, { status: 'paid' });
    } catch (err) {
      console.warn('[API] Verify payment sync error:', err.message);
    }
  };

  // --- REJECT PAYMENT CLAIM ---
  const handleRejectPaymentClaim = async (billId, debtorId) => {
    setBills((prev) =>
      prev.map((b) => {
        if (b.id !== billId) return b;
        return {
          ...b,
          debtors: b.debtors.map((d) =>
            d.id === debtorId
              ? { ...d, status: 'unpaid', daysPending: (d.daysPending || 1) + 1, utrNote: 'Claim Rejected — Dispatch Resumed' }
              : d
          )
        };
      })
    );
    showToast('Claim rejected. Automated reconciliation reminders resumed.');

    try {
      await updateDebtorApi(billId, debtorId, {
        status: 'unpaid',
        utrNote: 'Claim Rejected — Dispatch Resumed'
      });
    } catch (err) {
      console.warn('[API] Reject claim sync error:', err.message);
    }
  };

  // --- DEBTOR MARK PAID VIA PORTAL MODAL PREVIEW ---
  const handleDebtorMarkPaidFromPortal = async (billId, debtorId, note) => {
    const finalNote = note || 'Participant marked paid via digital receipt';
    setBills((prev) =>
      prev.map((b) => {
        if (b.id !== billId) return b;
        return {
          ...b,
          debtors: b.debtors.map((d) =>
            d.id === debtorId
              ? {
                  ...d,
                  status: 'claimed_paid',
                  utrNote: finalNote
                }
              : d
          )
        };
      })
    );
    setPortalUtrInput('');
    showToast('Payment claimed! Audit in your ledger to reconcile.');

    try {
      await markPaidPublicApi(billId, debtorId, finalNote);
    } catch (err) {
      console.warn('[API] Mark paid sync error:', err.message);
    }
  };

  // --- FORCE SCHEDULED 10 AM CRON DISPATCH ---
  const handleRunCronSimulator = async () => {
    setIsRunningCron(true);
    try {
      const result = await runCronNowApi();
      if (result && result.logs) {
        setCronLogs(result.logs);
      }
      showToast(`Cron Executed: Sent ${result?.dispatchedCount || 0} automated WhatsApp reminders!`);
      // Reload fresh bills
      const fresh = await fetchBills();
      if (fresh?.bills) setBills(fresh.bills);
    } catch (err) {
      showToast('Cron dispatch failed: ' + err.message);
    } finally {
      setIsRunningCron(false);
    }
  };

  // --- ADD CONTACT ---
  const handleAddContact = async (e) => {
    e.preventDefault();
    if (!newContactName.trim() || !newContactPhone.trim()) return;
    const newC = {
      id: `c-${Date.now()}`,
      name: newContactName.trim(),
      phone: newContactPhone.trim(),
      tag: 'CONTACT'
    };
    setContacts((prev) => [...prev, newC]);
    setSelectedContactIds((prev) => [...prev, newC.id]);
    setNewContactName('');
    setNewContactPhone('+91 ');
    showToast(`Added ${newC.name} to directory.`);

    try {
      await addContactApi(newC);
    } catch (err) {
      console.warn('[API] Contact save error:', err.message);
    }
  };

  // --- DELETE BILL RECEIPT ---
  const handleDeleteBill = async (billId) => {
    if (!window.confirm("DELETE THIS BILL RECEIPT? This will permanently delete this expense and stop all automated reminders.")) {
      return;
    }
    try {
      await deleteBillApi(billId);
      setBills((prev) => {
        const updated = prev.filter((b) => b.id !== billId);
        if (previewTarget.billId === billId) {
          if (updated.length > 0 && updated[0].debtors?.length > 0) {
            setPreviewTarget({ billId: updated[0].id, debtorId: updated[0].debtors[0].id });
          } else {
            setPreviewTarget({ billId: null, debtorId: null });
          }
        }
        return updated;
      });
      showToast("Bill receipt deleted.");
    } catch (err) {
      showToast("Error deleting bill: " + err.message);
    }
  };

  // --- DELETE DEBTOR FROM RECEIPT ---
  const handleDeleteDebtor = async (billId, debtorId) => {
    if (!window.confirm("Remove this debtor from receipt?")) return;
    try {
      await deleteDebtorApi(billId, debtorId);
      setBills((prev) =>
        prev.map((b) => {
          if (b.id !== billId) return b;
          return {
            ...b,
            debtors: b.debtors.filter((d) => d.id !== debtorId)
          };
        })
      );
      showToast("Debtor removed from receipt.");
    } catch (err) {
      showToast("Error removing debtor: " + err.message);
    }
  };

  // --- CREATE NEW BILL ---
  const handleCreateBill = async (e) => {
    e.preventDefault();
    const totalNum = parseFloat(newBillTotal);
    if (!newBillTitle.trim() || isNaN(totalNum) || totalNum <= 0 || selectedContactIds.length === 0) {
      showToast('Please enter a valid expense title, total amount, and select at least 1 participant.');
      return;
    }

    const chosenContacts = contacts.filter((c) => selectedContactIds.includes(c.id));
    const divisor = includeSelfInSplit ? chosenContacts.length + 1 : chosenContacts.length;
    const equalShare = Math.round(totalNum / divisor);

    const newDebtors = chosenContacts.map((c) => {
      const share =
        splitMode === 'CUSTOM' && customAmounts[c.id]
          ? parseFloat(customAmounts[c.id])
          : equalShare;
      return {
        name: c.name.replace(/\s*\(.*?\)\s*/g, ''),
        phone: c.phone,
        amount: share,
        status: 'unpaid',
        daysPending: 1
      };
    });

    try {
      // Save default UPI ID and phone if provided
      if (payerProfile.upiId || payerProfile.phone) {
        updateProfileApi({
          name: payerProfile.name,
          phone: payerProfile.phone,
          defaultUpiId: payerProfile.upiId
        }).catch(() => {});
      }

      const res = await createBillApi({
        title: newBillTitle.trim().toUpperCase(),
        totalAmount: totalNum,
        payerName: payerProfile.name,
        payerPhone: payerProfile.phone,
        upiId: payerProfile.upiId,
        settlementMode: settlementMode || 'whatsapp_reply',
        debtors: newDebtors
      });

      if (res && res.bill) {
        setBills((prev) => [res.bill, ...prev]);
        if (res.bill.debtors?.length > 0) {
          setPreviewTarget({ billId: res.bill.id, debtorId: res.bill.debtors[0].id });
        }
      }

      setNewBillTitle('');
      setNewBillTotal('');
      setSettlementMode('whatsapp_reply');
      setActiveTab('LEDGER');
      showToast(`Bill Logged! Central WhatsApp bot armed for ${newDebtors.length} friends.`);
    } catch (err) {
      showToast('Error creating bill: ' + err.message);
    }
  };

  return (
    <GoogleOAuthProvider clientId={GOOGLE_CLIENT_ID}>
      {/* FLOATING TOAST NOTIFICATION */}
      {toastMessage && (
        <div className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-6 sm:bottom-6 sm:max-w-md z-50 bg-[#111111] text-[#D4FF00] border-2 border-[#2D2D2D] brutal-shadow-lg px-4 py-3 flex items-center gap-3 animate-bounce">
          <Zap className="w-5 h-5 shrink-0 fill-[#D4FF00]" />
          <span className="font-mono-tech text-xs sm:text-sm font-bold tracking-tight">
            {toastMessage}
          </span>
        </div>
      )}

      {/* CHECKING AUTH LOADING SKELETON */}
      {isAuthChecking ? (
        <div className="min-h-screen bg-[#F4F1EA] flex items-center justify-center font-mono-tech text-sm font-extrabold uppercase">
          <div className="p-4 bg-white border-2 border-[#2D2D2D] brutal-shadow flex items-center gap-3">
            <span className="w-3 h-3 bg-[#111111] animate-ping" />
            INITIALIZING BADGUY. AUTHENTICATION GATEWAY...
          </div>
        </div>
      ) : !currentUser ? (
        /* LOCKED BEHIND LOGIN SCREEN IF UNAUTHENTICATED */
        <LoginScreen onLoginSuccess={handleLoginSuccess} onToast={showToast} />
      ) : (
        /* AUTHENTICATED USER DASHBOARD */
        <div className="min-h-screen bg-[#F4F1EA] text-[#111111] font-sans selection:bg-[#D4FF00] selection:text-[#111111] pb-20 bg-[linear-gradient(to_right,#2D2D2D10_1px,transparent_1px),linear-gradient(to_bottom,#2D2D2D10_1px,transparent_1px)] bg-[size:32px_32px]">
          {/* HEADER WITH ONLY 2 CONSUMER TABS, METRICS, PROFILE & LOGOUT */}
          <Header
            currentUser={currentUser}
            onLogout={handleLogout}
            payerProfile={payerProfile}
            setPayerProfile={setPayerProfile}
            metrics={metrics}
            activeTab={activeTab}
            setActiveTab={setActiveTab}
            onRunCron={handleRunCronSimulator}
            isRunningCron={isRunningCron}
            onOpenProfileModal={() => setShowVerificationModal(true)}
          />

          {/* MAIN CONSUMER CONTENT AREA */}
          <main className="max-w-7xl mx-auto px-3 sm:px-4 mt-2">
            {activeTab === 'LEDGER' && (
              <LedgerTab
                bills={bills}
                billsIOwe={billsIOwe}
                previewTarget={previewTarget}
                setPreviewTarget={setPreviewTarget}
                payerProfile={payerProfile}
                onNudge={handleNudgeDebtor}
                onVerifyPayment={handleVerifyPayment}
                onRejectPaymentClaim={handleRejectPaymentClaim}
                onClaimPaid={handleDebtorClaimPaid}
                onOpenPortalModal={setPortalModal}
                onDeleteBill={handleDeleteBill}
                onDeleteDebtor={handleDeleteDebtor}
                isNudging={isNudging}
              />
            )}

            {activeTab === 'NEW_BILL' && (
              <NewBillTab
                payerProfile={payerProfile}
                setPayerProfile={setPayerProfile}
                contacts={contacts}
                selectedContactIds={selectedContactIds}
                setSelectedContactIds={setSelectedContactIds}
                newBillTitle={newBillTitle}
                setNewBillTitle={setNewBillTitle}
                newBillTotal={newBillTotal}
                setNewBillTotal={setNewBillTotal}
                splitMode={splitMode}
                setSplitMode={setSplitMode}
                settlementMode={settlementMode}
                setSettlementMode={setSettlementMode}
                includeSelfInSplit={includeSelfInSplit}
                setIncludeSelfInSplit={setIncludeSelfInSplit}
                customAmounts={customAmounts}
                setCustomAmounts={setCustomAmounts}
                newContactName={newContactName}
                setNewContactName={setNewContactName}
                newContactPhone={newContactPhone}
                setNewContactPhone={setNewContactPhone}
                onCreateBill={handleCreateBill}
                onAddContact={handleAddContact}
              />
            )}
          </main>

          {/* MODAL: FRIEND PAYMENT LINK PREVIEW */}
          <FriendPaymentModal
            portalModal={portalModal}
            bills={bills}
            payerProfile={payerProfile}
            portalUtrInput={portalUtrInput}
            setPortalUtrInput={setPortalUtrInput}
            onClose={() => setPortalModal(null)}
            onDebtorMarkPaid={handleDebtorMarkPaidFromPortal}
          />

          {/* MODAL: PHONE WHATSAPP OTP VERIFICATION */}
          {showVerificationModal && (
            <PhoneVerificationModal
            isOpen={showVerificationModal}
            currentUser={currentUser}
            payerProfile={payerProfile}
            onVerificationSuccess={handleVerificationSuccess}
            onClose={() => setShowVerificationModal(false)}
            onLogout={handleLogout}
            canClose={Boolean(currentUser?.isPhoneVerified && currentUser?.phone)}
            />
          )}
        </div>
      )}
    </GoogleOAuthProvider>
  );
}
