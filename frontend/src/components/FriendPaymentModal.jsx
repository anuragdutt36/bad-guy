import React from 'react';
import {
  Smartphone,
  X,
  Zap,
  Check
} from 'lucide-react';

export default function FriendPaymentModal({
  portalModal,
  bills,
  payerProfile,
  portalUtrInput,
  setPortalUtrInput,
  onClose,
  onDebtorMarkPaid
}) {
  if (!portalModal) return null;

  const modalBill = bills.find((b) => b.id === portalModal.billId);
  const modalDebtor = modalBill?.debtors.find((d) => d.id === portalModal.debtorId);
  if (!modalBill || !modalDebtor) return null;

  const upiDeepLink = `upi://pay?pa=${encodeURIComponent(payerProfile.upiId)}&pn=${encodeURIComponent(payerProfile.name)}&am=${modalDebtor.amount}&cu=INR&tn=${encodeURIComponent(modalBill.title)}`;

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-[#F4F1EA] border-4 border-[#2D2D2D] shadow-[6px_6px_0px_#111111] max-w-sm w-full overflow-hidden my-4">
        {/* TOP BAR */}
        <div className="bg-[#111111] text-white px-3.5 py-2.5 flex items-center justify-between">
          <div className="font-mono-tech text-xs font-bold text-[#D4FF00] flex items-center gap-1.5">
            <Smartphone className="w-3.5 h-3.5" />
            <span>PAYMENT PORTAL</span>
          </div>
          <button onClick={onClose} className="bg-[#FF4D00] text-white p-0.5 border border-white cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* BODY */}
        <div className="p-4 space-y-3 font-mono-tech text-xs">
          <div className="bg-white border-2 border-[#2D2D2D] p-3 shadow-[2px_2px_0px_#111111] space-y-2">
            <div className="flex items-center justify-between border-b border-dashed border-[#2D2D2D] pb-1 text-[10px]">
              <span className="font-bold">REF: #{modalBill.id.slice(-6).toUpperCase()}</span>
              <span className="font-extrabold bg-[#FF4D00] text-white px-1 py-0.2">D+{modalDebtor.daysPending || 1}</span>
            </div>

            <div>
              <div className="text-[10px] text-[#111111]/60 uppercase">PAYABLE TO {payerProfile.name.toUpperCase()}:</div>
              <h3 className="font-display text-xl font-extrabold uppercase mt-0.5">{modalBill.title}</h3>
            </div>

            <div className="bg-[#F4F1EA] border border-[#2D2D2D] p-2 flex items-center justify-between">
              <div>
                <div className="text-[9px] uppercase text-[#111111]/70">DEBTOR: {modalDebtor.name}</div>
                <div className="text-[10px] font-bold">UPI: {payerProfile.upiId}</div>
              </div>
              <div className="font-mono-tech text-2xl font-extrabold text-[#111111]">
                ₹{modalDebtor.amount}
              </div>
            </div>

            {/* ACTION 1: PAY */}
            <a href={upiDeepLink} className="w-full brutal-btn bg-[#D4FF00] text-[#111111] border-2 border-[#2D2D2D] py-2 px-3 text-xs font-extrabold uppercase flex items-center justify-center gap-1.5">
              <Zap className="w-3.5 h-3.5 fill-[#111111]" />
              STEP 1: PAY ₹{modalDebtor.amount} VIA UPI
            </a>

            {/* ACTION 2: MARK PAID */}
            {(modalDebtor.status === 'UNPAID' || modalDebtor.status === 'unpaid') && (
              <div className="pt-2 border-t border-dashed border-[#2D2D2D] space-y-1.5">
                <input
                  type="text"
                  placeholder="Optional: UTR / note"
                  value={portalUtrInput}
                  onChange={(e) => setPortalUtrInput(e.target.value)}
                  className="w-full bg-[#F4F1EA] border border-[#2D2D2D] px-2 py-1 text-xs font-bold"
                />
                <button
                  onClick={() => { onDebtorMarkPaid(modalBill.id, modalDebtor.id, portalUtrInput); onClose(); }}
                  className="w-full brutal-btn bg-[#00E599] text-[#111111] border-2 border-[#2D2D2D] py-2 px-3 text-xs font-extrabold uppercase flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5 stroke-[3]" />
                  CONFIRM PAYMENT
                </button>
              </div>
            )}

            {(modalDebtor.status === 'WAITING_CONFIRMATION' || modalDebtor.status === 'claimed_paid') && (
              <div className="bg-[#FFF8D6] border border-[#2D2D2D] p-2 text-[10px] font-bold text-center">
                ⏸ PAYMENT CLAIMED // PENDING PAYER AUDIT
              </div>
            )}

            {(modalDebtor.status === 'SETTLED' || modalDebtor.status === 'paid') && (
              <div className="bg-[#00E599] border border-[#2D2D2D] p-2 text-[10px] font-extrabold text-center">
                ✓ SETTLED &amp; RECONCILED
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
