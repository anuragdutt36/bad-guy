import React, { useState } from 'react';
import {
  Flame,
  Check,
  X,
  Smartphone,
  ArrowUpRight,
  Zap,
  Send,
  CheckCircle2,
  Clock,
  ShieldCheck,
  Receipt,
  Trash2
} from 'lucide-react';

export default function LedgerTab({
  bills,
  billsIOwe = [],
  previewTarget,
  setPreviewTarget,
  payerProfile,
  onNudge,
  onVerifyPayment,
  onRejectPaymentClaim,
  onClaimPaid,
  onOpenPortalModal,
  onDeleteBill,
  onDeleteDebtor,
  isNudging
}) {
  const [ledgerSubTab, setLedgerSubTab] = useState(
    billsIOwe.length > 0 && (!bills || bills.length === 0) ? 'BILLS_I_OWE' : 'BILLS_OWED_TO_ME'
  );

  const activeBill = bills.find((b) => b.id === previewTarget.billId);
  const activeDebtor = activeBill?.debtors.find((d) => d.id === previewTarget.debtorId);
  const activePreviewData = activeBill && activeDebtor ? { bill: activeBill, debtor: activeDebtor } : null;

  const handleSelectPreview = (billId, debtorId) => {
    setPreviewTarget({ billId, debtorId });
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      setTimeout(() => {
        const panel = document.getElementById("message-preview-panel");
        if (panel) {
          panel.scrollIntoView({ behavior: "smooth", block: "nearest" });
        }
      }, 60);
    }
  };

  const getEscalationMeta = (days) => {
    if (days >= 7) {
      return {
        badge: `D+${days} // URGENT`,
        color: 'bg-[#FF4D00] text-white',
        border: 'border-[#FF4D00]'
      };
    }
    if (days >= 4) {
      return {
        badge: `D+${days} // OVERDUE`,
        color: 'bg-[#FFF8D6] text-[#111111]',
        border: 'border-[#2D2D2D]'
      };
    }
    return {
      badge: `D+${days} // PENDING`,
      color: 'bg-white text-[#111111]',
      border: 'border-[#2D2D2D]'
    };
  };

  const generateMessagePreview = (debtor, bill) => {
    const days = debtor.daysPending || 1;
    const actualPayer = bill?.payerName || payerProfile?.name || 'Payer';
    const actualUpi = bill?.upiId || payerProfile?.upiId || '';
    const billTitle = bill?.title || 'Expense';
    const totalAmount = bill?.totalAmount || debtor.amount;
    const upiLink = `upi://pay?pa=${encodeURIComponent(actualUpi)}&pn=${encodeURIComponent(actualPayer)}&am=${debtor.amount}&cu=INR&tn=${encodeURIComponent(billTitle)}`;
    const baseUrl = typeof window !== "undefined" && window.location.origin ? window.location.origin : (import.meta.env.VITE_FRONTEND_URL || "http://localhost:3000");
    const payPageUrl = `${baseUrl}/pay/${bill?.id || 'demo'}/${debtor.id || 'demo'}`;
    const isWebsiteMode = bill?.settlementMode === 'website_login';

    const actionBlock = isWebsiteMode
      ? `🌐 *LOGIN TO WEB DASHBOARD TO PAY & CONFIRM:*\n👉 ${payPageUrl}\n_(Log in with your number ${debtor.phone} to view the bill receipt, pay via UPI, and click "I Have Paid" on the portal)_`
      : `💸 *PAY VIA UPI:*\n👉 ${upiLink}\n\n✅ *TO COMPLETE:* Simply reply *PAID* directly to this WhatsApp chat once transferred!`;

    return (
      `🧾 *BADGUY. // EXPENSE NOTICE*\n\n` +
      `*${actualPayer}* advanced ₹${totalAmount} for *${billTitle}*.\n` +
      `👉 *Your Share:* ₹${debtor.amount}\n` +
      `⏳ *Aging:* Day ${days}\n\n` +
      `${actionBlock}`
    );
  };

  return (
    <div className="space-y-5">
      {/* SUB-VIEW TOGGLE */}
      <div className="bg-[#111111] p-2 border-2 border-[#2D2D2D] flex flex-wrap items-center justify-between gap-2 shadow-[4px_4px_0px_#111111]">
        <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2 w-full sm:w-auto">
          {billsIOwe.length > 0 && (
            <button
              type="button"
              onClick={() => setLedgerSubTab("BILLS_I_OWE")}
              className={`brutal-btn px-2.5 sm:px-3.5 py-2 sm:py-1.5 border-2 border-[#2D2D2D] font-mono-tech text-[11px] sm:text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition ${
                ledgerSubTab === "BILLS_I_OWE"
                  ? "bg-[#FF4D00] text-white"
                  : "bg-white text-[#111111] hover:bg-[#F4F1EA]"
              }`}
            >
              <Zap className="w-3.5 h-3.5 fill-current shrink-0" />
              <span>PAYABLES ({billsIOwe.length})</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setLedgerSubTab("BILLS_OWED_TO_ME")}
            className={`brutal-btn px-2.5 sm:px-3.5 py-2 sm:py-1.5 border-2 border-[#2D2D2D] font-mono-tech text-[11px] sm:text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition ${billsIOwe.length === 0 ? "col-span-2 sm:col-span-1" : ""} ${
              ledgerSubTab === "BILLS_OWED_TO_ME"
                ? "bg-[#D4FF00] text-[#111111]"
                : "bg-white text-[#111111] hover:bg-[#F4F1EA]"
            }`}
          >
            <Receipt className="w-3.5 h-3.5 shrink-0" />
            <span>RECEIVABLES ({bills.length})</span>
          </button>
        </div>

        <div className="font-mono-tech text-[10px] text-[#D4FF00] font-bold px-2 flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-[#D4FF00] animate-ping" />
          <span>AUTODISPATCH: ARMED</span>
        </div>
      </div>

      {/* VIEW 1: BILLS YOU OWE */}
      {ledgerSubTab === 'BILLS_I_OWE' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between bg-[#111111] text-white px-3.5 py-2 border-2 border-[#2D2D2D] font-mono-tech text-xs font-bold">
            <span className="flex items-center gap-2">
              <Zap className="w-3.5 h-3.5 text-[#FF4D00] fill-[#FF4D00]" />
              OUTSTANDING PAYABLES ({billsIOwe.length})
            </span>
            <span className="text-[#D4FF00] text-[10px]">1-TAP UPI PROTOCOL</span>
          </div>

          {billsIOwe.length === 0 ? (
            <div className="bg-white border-2 border-[#2D2D2D] shadow-[4px_4px_0px_#111111] p-8 text-center space-y-2">
              <div className="w-10 h-10 bg-[#00E599] border-2 border-[#2D2D2D] mx-auto flex items-center justify-center font-display font-extrabold text-lg">
                ✓
              </div>
              <h3 className="font-display text-xl font-extrabold uppercase">ZERO PAYABLES DUE</h3>
              <p className="font-mono-tech text-xs text-[#111111]/70">No pending debts linked to +91 {payerProfile?.phone || 'your number'}.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
              {billsIOwe.map((bill) => {
                const days = bill.myDebt?.daysPending || 1;
                const esc = getEscalationMeta(days);
                const isPaid = bill.myDebt?.status === 'paid';
                const isClaimed = bill.myDebt?.status === 'claimed_paid';
                const isUnpaid = !isPaid && !isClaimed;
                const upiPayLink = `upi://pay?pa=${encodeURIComponent(bill.upiId)}&pn=${encodeURIComponent(bill.payerName)}&am=${bill.myDebt.amount}&cu=INR&tn=${encodeURIComponent(bill.title)}`;

                return (
                  <div key={bill.id} className="bg-white border-2 border-[#2D2D2D] shadow-[4px_4px_0px_#111111] relative overflow-hidden">
                    <div className="h-2 receipt-jagged-top bg-[#111111] border-b-2 border-[#2D2D2D]" />

                    {/* RECEIPT HEADER */}
                    <div className="bg-[#111111] text-[#F4F1EA] p-3.5 border-b-2 border-[#2D2D2D]">
                      <div className="flex items-center justify-between text-[10px] font-mono-tech text-[#D4FF00] mb-0.5">
                        <span>#{bill.id.slice(-6).toUpperCase()}</span>
                        <span className={`px-1 py-0.2 border border-[#2D2D2D] font-extrabold ${bill.settlementMode === 'website_login' ? 'bg-[#FF4D00] text-white' : 'bg-[#D4FF00] text-[#111111]'}`}>
                          {bill.settlementMode === 'website_login' ? 'PORTAL' : 'DIRECT UPI'}
                        </span>
                      </div>
                      <h3 className="font-display text-lg font-extrabold uppercase text-white leading-tight">
                        {bill.title}
                      </h3>
                      <div className="font-mono-tech text-xs text-[#F4F1EA]/80 mt-1 flex items-center gap-1.5">
                        <span>PAID BY:</span>
                        <span className="font-extrabold text-[#D4FF00] bg-black px-1.5 py-0.2 border border-[#D4FF00]/40">
                          {bill.payerName.toUpperCase()}
                        </span>
                      </div>
                    </div>

                    {/* RECEIPT BODY */}
                    <div className="p-4 space-y-3 bg-[#F4F1EA]">
                      <div className="bg-white border-2 border-[#2D2D2D] p-3 shadow-[2px_2px_0px_#111111] space-y-2">
                        <div className="flex items-center justify-between border-b border-dashed border-[#2D2D2D]/30 pb-1 text-[10px] font-mono-tech font-extrabold uppercase text-[#111111]/70">
                          <span>SHARE DUE:</span>
                          <span>TOTAL: ₹{bill.totalAmount}</span>
                        </div>

                        <div className="flex items-baseline justify-between">
                          <div className="font-display text-3xl font-extrabold text-[#111111]">
                            ₹{bill.myDebt.amount}
                          </div>
                          <div>
                            {isUnpaid && <span className={`font-mono-tech text-[10px] font-extrabold px-1.5 py-0.5 border border-[#2D2D2D] ${esc.color}`}>{esc.badge}</span>}
                            {isClaimed && <span className="font-mono-tech text-[10px] font-extrabold px-1.5 py-0.5 border border-[#2D2D2D] bg-[#FFF8D6] text-[#111111] flex items-center gap-1"><Clock className="w-3 h-3 text-[#FF4D00] animate-spin" />AWAITING CHECK</span>}
                            {isPaid && <span className="font-mono-tech text-[10px] font-extrabold px-1.5 py-0.5 border border-[#2D2D2D] bg-[#00E599] text-[#111111] flex items-center gap-1"><Check className="w-3 h-3 stroke-[3]" />SETTLED</span>}
                          </div>
                        </div>

                        <div className="pt-1 border-t border-[#2D2D2D]/10 flex items-center justify-between text-xs font-mono-tech">
                          <span className="text-[#111111]/60 text-[10px]">UPI VPA:</span>
                          <code className="bg-[#FFF8D6] px-1.5 py-0.2 border border-[#2D2D2D] font-bold text-[#111111] text-[11px] select-all">{bill.upiId}</code>
                        </div>
                      </div>

                      {/* ACTION BUTTONS */}
                      {isUnpaid ? (
                        <div className="space-y-2 pt-1 font-mono-tech text-xs font-extrabold uppercase">
                          <a href={upiPayLink} className="w-full brutal-btn bg-[#D4FF00] hover:bg-[#cbf500] text-[#111111] border-2 border-[#2D2D2D] py-2.5 px-3 flex items-center justify-center gap-1.5 cursor-pointer text-center">
                            <Zap className="w-4 h-4 fill-[#111111]" />
                            ⚡ PAY ₹{bill.myDebt.amount} VIA UPI
                          </a>
                          <button type="button" onClick={() => onClaimPaid && onClaimPaid(bill.id, bill.myDebt.id)} className="w-full brutal-btn bg-[#111111] hover:bg-black text-[#D4FF00] border-2 border-[#2D2D2D] py-2 px-3 flex items-center justify-center gap-1.5 cursor-pointer text-center">
                            <CheckCircle2 className="w-3.5 h-3.5 stroke-[2.5]" />
                            ✅ MARK PAID [NOTIFY PAYER]
                          </button>
                        </div>
                      ) : isClaimed ? (
                        <div className="bg-[#FFF8D6] border-2 border-[#2D2D2D] p-2.5 text-xs font-mono-tech font-bold text-[#111111] flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-[#FF4D00] animate-spin shrink-0" />
                          <span>PAUSED // PENDING PAYER AUDIT</span>
                        </div>
                      ) : (
                        <div className="bg-[#00E599] border-2 border-[#2D2D2D] p-2.5 text-xs font-mono-tech font-bold text-[#111111] flex items-center gap-1.5">
                          <Check className="w-3.5 h-3.5 text-[#111111] shrink-0" />
                          <span>✓ RECONCILED &amp; CLEARED</span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* VIEW 2: RECEIVABLES */}
      {ledgerSubTab === 'BILLS_OWED_TO_ME' && (
        <>
          {(!bills || bills.length === 0) ? (
            <div className="bg-white border-2 border-[#2D2D2D] shadow-[4px_4px_0px_#111111] p-8 text-center max-w-xl mx-auto space-y-3 my-6">
              <div className="w-12 h-12 bg-[#D4FF00] border-2 border-[#2D2D2D] mx-auto flex items-center justify-center font-display font-extrabold text-xl">
                🧾
              </div>
              <h2 className="font-display text-xl font-extrabold uppercase">NO RECEIVABLES LOGGED</h2>
              <p className="font-mono-tech text-xs text-[#111111]/75">Click "+ SPLIT BILL" to record an expense and initiate WhatsApp recovery.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* LEFT 7 COLS: DEBT CARDS */}
              <div className="lg:col-span-7 space-y-4">
                <div className="flex items-center justify-between bg-[#111111] text-white px-3.5 py-2 border-2 border-[#2D2D2D] font-mono-tech text-xs font-bold">
                  <span className="flex items-center gap-1.5">
                    <Flame className="w-3.5 h-3.5 text-[#D4FF00]" />
                    RECEIVABLES LEDGER ({bills.length})
                  </span>
                  <span className="text-[#D4FF00] text-[10px]">AUTODISPATCH ON</span>
                </div>

                {bills.map((bill) => {
                  const unpaidCount = (bill.debtors || []).filter((d) => d.status !== 'paid').length;
                  return (
                    <div key={bill.id} className="bg-white border-2 border-[#2D2D2D] shadow-[4px_4px_0px_#111111] relative overflow-hidden">
                      {/* HEADER */}
                      <div className="bg-[#111111] text-[#F4F1EA] p-3 flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#2D2D2D]">
                        <div>
                          <div className="flex items-center gap-1.5 font-mono-tech text-[10px] text-[#D4FF00]">
                            <span>#{bill.id.slice(-6).toUpperCase()}</span>
                            <span>•</span>
                            <span className={`px-1 py-0.2 border border-[#2D2D2D] font-extrabold ${bill.settlementMode === 'website_login' ? 'bg-[#FF4D00] text-white' : 'bg-[#D4FF00] text-[#111111]'}`}>
                              {bill.settlementMode === 'website_login' ? 'PORTAL' : 'DIRECT'}
                            </span>
                          </div>
                          <h2 className="font-display text-lg font-extrabold uppercase text-white mt-0.5">
                            {bill.title}
                          </h2>
                        </div>
                        <div className="flex items-center gap-2 sm:gap-3">
                          <div className="text-right font-mono-tech">
                            <div className="text-[9px] uppercase text-[#F4F1EA]/70">TOTAL</div>
                            <div className="text-xl font-extrabold text-[#D4FF00]">₹{bill.totalAmount}</div>
                          </div>
                          {onDeleteBill && (
                            <button
                              type="button"
                              onClick={() => onDeleteBill(bill.id)}
                              title="Delete Bill Receipt"
                              aria-label="Delete Bill Receipt"
                              className="p-1.5 bg-[#FF4D00] hover:bg-[#e04400] text-white border border-[#2D2D2D] cursor-pointer transition flex items-center justify-center shadow-[2px_2px_0px_#111111]"
                            >
                              <Trash2 className="w-3.5 h-3.5 stroke-[2.2]" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* DEBTOR ROWS */}
                      <div className="p-3 divide-y-2 divide-dashed divide-[#111111]/25">
                        {(bill.debtors || []).map((debtor) => {
                          const days = debtor.daysPending || 1;
                          const esc = getEscalationMeta(days);
                          const isSelected = previewTarget.billId === bill.id && previewTarget.debtorId === debtor.id;

                          return (
                            <div key={debtor.id} className={`py-3 first:pt-1 last:pb-1 transition-colors ${isSelected ? 'bg-[#D4FF00]/15 -mx-2 px-2' : ''}`}>
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                <div className="space-y-0.5">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className={`font-display text-base font-extrabold uppercase ${debtor.status === 'paid' ? 'line-through text-[#111111]/40' : ''}`}>
                                      {debtor.name}
                                    </span>
                                    <span className="font-mono-tech text-[11px] bg-[#F4F1EA] border border-[#2D2D2D] px-1.5 py-0.2 font-semibold">
                                      {debtor.phone}
                                    </span>

                                    {debtor.status === 'unpaid' && <span className={`font-mono-tech text-[10px] font-extrabold px-1.5 py-0.2 border border-[#2D2D2D] ${esc.color}`}>{esc.badge}</span>}
                                    {debtor.status === 'claimed_paid' && <span className="font-mono-tech text-[10px] font-extrabold px-1.5 py-0.2 bg-[#FFB800] text-[#111111] border border-[#2D2D2D] animate-pulse">⏸ CLAIMED PAID</span>}
                                    {debtor.status === 'paid' && <span className="font-mono-tech text-[10px] font-extrabold px-1.5 py-0.2 bg-[#00E599] text-[#111111] border border-[#2D2D2D]">✓ SETTLED</span>}
                                  </div>
                                  {debtor.utrNote && (
                                    <div className="font-mono-tech text-[11px] text-[#111111] font-bold bg-[#FFF8D6] px-1 border border-[#2D2D2D] inline-block">
                                      REF: "{debtor.utrNote}"
                                    </div>
                                  )}
                                </div>

                                <div className="flex sm:flex-col items-center sm:items-end justify-between shrink-0">
                                  <span className={`font-mono-tech text-xl font-extrabold ${debtor.status === 'paid' ? 'line-through text-[#111111]/40' : days >= 7 ? 'text-[#FF4D00]' : 'text-[#111111]'}`}>
                                    ₹{debtor.amount}
                                  </span>
                                </div>
                              </div>

                              {/* ACTIONS */}
                              <div className="mt-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-dotted border-[#2D2D2D]/20 font-mono-tech text-xs">
                                {debtor.status === 'unpaid' && (
                                  <div className="grid grid-cols-2 sm:flex sm:items-center gap-1.5 w-full sm:w-auto">
                                    <button onClick={() => onNudge(bill.id, debtor.id)} disabled={isNudging} className="brutal-btn bg-[#D4FF00] hover:bg-[#c5ed00] text-[#111111] border border-[#2D2D2D] py-1.5 px-2 font-extrabold flex items-center justify-center gap-1 cursor-pointer text-[10px] sm:text-[11px] shadow-[1px_1px_0px_#111111]">
                                      <Send className="w-3 h-3 stroke-[2.5]" />
                                      DISPATCH NUDGE
                                    </button>
                                    <button onClick={() => onVerifyPayment(bill.id, debtor.id)} className="brutal-btn bg-white hover:bg-[#00E599] text-[#111111] border border-[#2D2D2D] py-1.5 px-2 font-extrabold flex items-center justify-center gap-1 cursor-pointer text-[10px] sm:text-[11px] shadow-[1px_1px_0px_#111111]">
                                      <Check className="w-3 h-3 stroke-[3]" />
                                      MARK SETTLED
                                    </button>
                                  </div>
                                )}

                                {debtor.status === 'claimed_paid' && (
                                  <div className="grid grid-cols-2 sm:flex sm:items-center gap-1.5 w-full sm:w-auto">
                                    <button onClick={() => onVerifyPayment(bill.id, debtor.id)} className="brutal-btn bg-[#00E599] text-[#111111] border border-[#2D2D2D] py-1.5 px-2 font-extrabold flex items-center justify-center gap-1 cursor-pointer text-xs shadow-[1px_1px_0px_#111111]">
                                      <Check className="w-3.5 h-3.5 stroke-[3]" />
                                      CONFIRM ₹{debtor.amount}
                                    </button>
                                    <button onClick={() => onRejectPaymentClaim(bill.id, debtor.id)} className="brutal-btn bg-[#FF4D00] text-white border border-[#2D2D2D] py-1.5 px-2 font-extrabold flex items-center justify-center gap-1 cursor-pointer text-xs shadow-[1px_1px_0px_#111111]">
                                      <X className="w-3.5 h-3.5 stroke-[3]" />
                                      REJECT
                                    </button>
                                  </div>
                                )}

                                <div className="flex items-center justify-end gap-1.5 w-full sm:w-auto sm:ml-auto">
                                  <button onClick={() => handleSelectPreview(bill.id, debtor.id)} className={`flex-1 sm:flex-initial justify-center py-1.5 px-2.5 border border-[#2D2D2D] text-[10px] font-bold flex items-center gap-1 cursor-pointer ${isSelected ? 'bg-[#111111] text-[#D4FF00]' : 'bg-white hover:bg-[#F4F1EA]'}`}>
                                    <Smartphone className="w-3 h-3" />
                                    PREVIEW
                                  </button>
                                  <button onClick={() => onOpenPortalModal({ billId: bill.id, debtorId: debtor.id })} className="flex-1 sm:flex-initial justify-center py-1.5 px-2.5 bg-[#D4FF00] border border-[#2D2D2D] text-[10px] font-extrabold flex items-center gap-1 cursor-pointer hover:bg-[#c5ed00]">
                                    <ArrowUpRight className="w-3 h-3" />
                                    PAY LINK
                                  </button>
                                  {onDeleteDebtor && (
                                    <button
                                      type="button"
                                      onClick={() => onDeleteDebtor(bill.id, debtor.id)}
                                      title="Remove Debtor"
                                      className="p-1.5 text-[#FF4D00] hover:bg-[#FF4D00] hover:text-white border border-[#2D2D2D] text-[10px] font-bold flex items-center justify-center cursor-pointer transition shrink-0"
                                    >
                                      <Trash2 className="w-3 h-3 stroke-[2.5]" />
                                    </button>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      <div className="bg-[#F4F1EA] border-t border-[#2D2D2D] px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 font-mono-tech text-[10px]">
                        <div className="flex flex-wrap items-center gap-1.5 text-[#111111]/80">
                          <span>OUTSTANDING: {unpaidCount} DEBTORS</span>
                          <span>•</span>
                          <span className="font-bold">UPI: {bill.upiId}</span>
                        </div>
                        {onDeleteBill && (
                          <button
                            type="button"
                            onClick={() => onDeleteBill(bill.id)}
                            className="text-[#FF4D00] hover:text-[#d93e00] font-mono-tech text-[10px] font-extrabold uppercase flex items-center gap-1 cursor-pointer transition hover:underline self-end sm:self-auto pt-1 sm:pt-0"
                          >
                            <Trash2 className="w-3 h-3 stroke-[2.5]" />
                            <span>DELETE RECEIPT</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* RIGHT 5 COLS: NOTIFICATION PREVIEW + 3-TIER MATRIX */}
              <div id="message-preview-panel" className="lg:col-span-5 space-y-4 lg:sticky lg:top-4 scroll-mt-6">
                {activePreviewData && (
                  <div className="bg-white border-2 border-[#2D2D2D] shadow-[4px_4px_0px_#111111] overflow-hidden">
                    <div className="bg-[#111111] text-white px-3 py-2 flex items-center justify-between border-b-2 border-[#2D2D2D] font-mono-tech text-xs font-extrabold">
                      <div className="flex items-center gap-1.5">
                        <Smartphone className="w-3.5 h-3.5 text-[#D4FF00]" />
                        <span>PREVIEW // {activePreviewData.debtor.name}</span>
                      </div>
                      <span className="text-[10px] bg-[#00E599] text-[#111111] px-1.5 py-0.2">DISPATCH_ARMED</span>
                    </div>

                    <div className="bg-[#075E54] text-white px-3 py-2 flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <div className="w-6 h-6 bg-[#D4FF00] text-[#111111] border border-[#2D2D2D] flex items-center justify-center font-mono-tech font-extrabold text-xs">
                          ⚡
                        </div>
                        <span className="font-bold">BADGUY. // WHATSAPP</span>
                      </div>
                      <span className="font-mono-tech text-[10px] bg-black/30 px-1.5 py-0.5 rounded">D+{activePreviewData.debtor.daysPending || 1}</span>
                    </div>

                    <div className="bg-[#ECE5DD] p-3 min-h-[220px] flex flex-col justify-end">
                      <div className="bg-white p-3 rounded border border-[#2D2D2D]/20 shadow-sm space-y-1 font-sans text-xs text-[#111111] whitespace-pre-wrap leading-relaxed">
                        {generateMessagePreview(activePreviewData.debtor, activePreviewData.bill)}
                        <div className="text-right text-[9px] font-mono-tech text-[#111111]/50">10:00 IST ✓✓</div>
                      </div>
                    </div>

                    <div className="p-2.5 bg-[#F4F1EA] border-t-2 border-[#2D2D2D]">
                      <button onClick={() => onNudge(activePreviewData.bill.id, activePreviewData.debtor.id)} disabled={isNudging || activePreviewData.debtor.status === 'paid'} className="w-full brutal-btn bg-[#D4FF00] hover:bg-[#c5ed00] text-[#111111] border-2 border-[#2D2D2D] py-2 font-mono-tech text-xs font-extrabold uppercase flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50">
                        <Send className="w-3.5 h-3.5" />
                        SEND NUDGE NOW
                      </button>
                    </div>
                  </div>
                )}

                {/* COMPACT MATRIX */}
                <div className="bg-white border-2 border-[#2D2D2D] shadow-[3px_3px_0px_#111111] p-3 space-y-2 font-mono-tech text-[11px]">
                  <div className="font-extrabold uppercase flex items-center justify-between border-b border-[#2D2D2D] pb-1">
                    <span>ESCALATION MATRIX</span>
                    <span className="text-[9px] bg-[#111111] text-[#D4FF00] px-1">AUTO_10:00</span>
                  </div>
                  <div className="space-y-1.5">
                    <div className="p-1.5 border border-[#2D2D2D] bg-white flex items-center justify-between">
                      <span className="font-bold">TIER 1 (D1-3)</span>
                      <span className="text-[10px] text-[#00E599] font-extrabold">COURTEOUS RECEIPT</span>
                    </div>
                    <div className="p-1.5 border border-[#2D2D2D] bg-[#FFF8D6] flex items-center justify-between">
                      <span className="font-bold">TIER 2 (D4-6)</span>
                      <span className="text-[10px] text-[#FFB800] font-extrabold">FORMAL FOLLOW-UP</span>
                    </div>
                    <div className="p-1.5 border border-[#2D2D2D] bg-[#FF4D00] text-white flex items-center justify-between">
                      <span className="font-bold">TIER 3 (D7+)</span>
                      <span className="text-[10px] text-[#D4FF00] font-extrabold">PRIORITY NOTICE</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
